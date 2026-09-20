import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { generateAgreementPdf } from "@/lib/agreement";
import { canTransition } from "@/lib/requestStateMachine";

// Records an in-app "click to sign" for one party on a rental agreement:
// typed full name + server timestamp. This is a lightweight e-signature —
// good enough to document the agreed terms, not a certified/legal digital
// signature. See src/lib/agreement.ts for the caveat.
export async function POST(req: Request, { params }: { params: { requestId: string } }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { name } = await req.json();
  if (!name || typeof name !== "string" || !name.trim()) {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }

  const { data: request } = await supabase
    .from("rental_requests")
    .select("*, listing:listings(*), renter:profiles!rental_requests_renter_id_fkey(*), owner:profiles!rental_requests_owner_id_fkey(*)")
    .eq("id", params.requestId)
    .single();

  if (!request) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (request.renter_id !== user.id && request.owner_id !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!["accepted", "agreement_signed"].includes(request.status)) {
    return NextResponse.json(
      { error: "This request isn't ready for signing yet." },
      { status: 400 }
    );
  }

  const isOwner = request.owner_id === user.id;

  // agreements no longer has a client-writable INSERT/UPDATE policy -- this
  // route (which has already verified who "name" belongs to) is the only
  // writer, via the service-role client. This is what actually prevents one
  // party from forging the other's signature: even a direct API call from
  // devtools can only ever patch the caller's own fields below.
  const service = createServiceClient();

  const { data: existing } = await service
    .from("agreements")
    .select("*")
    .eq("request_id", params.requestId)
    .maybeSingle();

  const now = new Date().toISOString();
  const patch = isOwner
    ? { owner_signed_at: now, owner_signed_name: name.trim() }
    : { renter_signed_at: now, renter_signed_name: name.trim() };

  const { data: agreement, error: upsertError } = await service
    .from("agreements")
    .upsert(
      { request_id: params.requestId, ...(existing ?? {}), ...patch },
      { onConflict: "request_id" }
    )
    .select()
    .single();

  if (upsertError || !agreement) {
    return NextResponse.json({ error: upsertError?.message ?? "Could not save signature" }, { status: 500 });
  }

  const bothSigned = !!(agreement.owner_signed_at && agreement.renter_signed_at);

  // Regenerate the PDF with the latest signature state and store it.
  const pdfBytes = await generateAgreementPdf({
    request,
    listing: request.listing,
    owner: request.owner,
    renter: request.renter,
    agreement,
  });
  const path = `${params.requestId}.pdf`;
  await service.storage.from("agreements").upload(path, Buffer.from(pdfBytes), {
    contentType: "application/pdf",
    upsert: true,
  });
  const { data: pub } = service.storage.from("agreements").getPublicUrl(path);
  await service.from("agreements").update({ pdf_url: pub.publicUrl }).eq("request_id", params.requestId);

  if (bothSigned) {
    const check = canTransition(request.status, "agreement_signed", "system");
    if (check.ok) {
      await service
        .from("rental_requests")
        .update({ status: "agreement_signed" })
        .eq("id", params.requestId)
        .eq("status", request.status);
    }
  }

  return NextResponse.json({ agreement, bothSigned });
}

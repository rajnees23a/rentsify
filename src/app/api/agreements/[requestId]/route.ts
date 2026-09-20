import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateAgreementPdf } from "@/lib/agreement";

// Streams the current agreement PDF for a request. Regenerated on the fly
// from the latest data so it always reflects the current signature state.
export async function GET(_req: Request, { params }: { params: { requestId: string } }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { data: request } = await supabase
    .from("rental_requests")
    .select("*, listing:listings(*), renter:profiles!rental_requests_renter_id_fkey(*), owner:profiles!rental_requests_owner_id_fkey(*)")
    .eq("id", params.requestId)
    .single();

  if (!request) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (request.renter_id !== user.id && request.owner_id !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: agreement } = await supabase
    .from("agreements")
    .select("*")
    .eq("request_id", params.requestId)
    .maybeSingle();

  const pdfBytes = await generateAgreementPdf({
    request,
    listing: request.listing,
    owner: request.owner,
    renter: request.renter,
    agreement: agreement ?? undefined,
  });

  return new NextResponse(Buffer.from(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="agreement-${params.requestId}.pdf"`,
    },
  });
}

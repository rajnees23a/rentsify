import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { canTransition } from "@/lib/requestStateMachine";

// Owner confirms the item has actually been handed over to the renter,
// moving a paid request into "active". This step exists because the state
// machine treats "paid" and "active" as distinct (a rental can be paid for
// before pickup day, or a payment could complete but the handover fall
// through) -- without this route there was no way for a request to ever
// leave "paid", which meant /complete (paid -> completed is not a legal
// transition) always failed with a 400 for every paid rental. Same
// re-read-from-DB + canTransition + service-role-write pattern as
// respond/route.ts and complete/route.ts.
export async function POST(_req: Request, { params }: { params: { requestId: string } }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { data: request } = await supabase
    .from("rental_requests")
    .select("id, owner_id, renter_id, status")
    .eq("id", params.requestId)
    .maybeSingle();

  if (!request) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (request.owner_id !== user.id) {
    return NextResponse.json({ error: "Only the owner can confirm handover." }, { status: 403 });
  }

  const check = canTransition(request.status, "active", "owner");
  if (!check.ok) {
    return NextResponse.json({ error: check.reason }, { status: 400 });
  }

  const service = createServiceClient();
  const { data: updated, error } = await service
    .from("rental_requests")
    .update({ status: "active" })
    .eq("id", params.requestId)
    .eq("status", request.status) // optimistic guard against a concurrent change
    .select()
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "This request was already updated by someone else." },
      { status: 409 }
    );
  }

  return NextResponse.json({ request: updated });
}

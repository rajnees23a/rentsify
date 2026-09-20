import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { canTransition } from "@/lib/requestStateMachine";

// Either party can call off a request before it's completed. The state
// machine already allows "cancelled" from pending/accepted/agreement_signed
// for both the renter and the owner (see requestStateMachine.ts) -- this
// route is what actually exercises that transition, since nothing did
// before. Same re-read-from-DB + canTransition + service-role-write pattern
// as respond/activate/complete, so it inherits the same guarantees:
//
// - identity and current status are re-read from the database, never
//   trusted from the client, so a caller can't cancel someone else's
//   request or fake the current status
// - canTransition() is the single source of truth for which transitions are
//   legal; "cancelled" is a dead end in TRANSITIONS (cancelled: []), so a
//   cancelled request can never later be accepted, activated, or completed
// - the write goes through the service-role client with an optimistic
//   concurrency guard (.eq("status", request.status)), the same as every
//   other status-changing route, since rental_requests has no
//   client-writable UPDATE policy
// - cancelling doesn't need to touch the overlapping-bookings exclusion
//   constraint: that constraint only locks dates for
//   accepted/agreement_signed/active rows, so moving a row to "cancelled"
//   removes it from that set automatically and frees the dates
// - no row is deleted, so the request stays in place for audit purposes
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

  const actor =
    request.owner_id === user.id ? "owner" : request.renter_id === user.id ? "renter" : null;
  if (!actor) {
    return NextResponse.json(
      { error: "You don't have permission to cancel this request." },
      { status: 403 }
    );
  }

  const check = canTransition(request.status, "cancelled", actor);
  if (!check.ok) {
    return NextResponse.json({ error: check.reason }, { status: 400 });
  }

  const service = createServiceClient();
  const { data: updated, error } = await service
    .from("rental_requests")
    .update({ status: "cancelled" })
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

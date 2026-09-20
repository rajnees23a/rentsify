import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { canTransition } from "@/lib/requestStateMachine";

// Owner accepts or declines a pending request. Identity and current status
// are re-read from the database (never trusted from the client), the
// transition is checked against the shared state machine, and the actual
// write uses the service-role client since rental_requests no longer has a
// client-writable UPDATE policy.
export async function POST(req: Request, { params }: { params: { requestId: string } }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { action } = await req.json();
  if (!["accept", "decline"].includes(action)) {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }
  const nextStatus = action === "accept" ? "accepted" : "declined";

  const { data: request } = await supabase
    .from("rental_requests")
    .select("id, owner_id, renter_id, status")
    .eq("id", params.requestId)
    .maybeSingle();

  if (!request) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (request.owner_id !== user.id) {
    return NextResponse.json({ error: "Only the owner can respond to this request." }, { status: 403 });
  }

  const check = canTransition(request.status, nextStatus, "owner");
  if (!check.ok) {
    return NextResponse.json({ error: check.reason }, { status: 400 });
  }

  const service = createServiceClient();
  const { data: updated, error } = await service
    .from("rental_requests")
    .update({ status: nextStatus })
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

import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { canTransition } from "@/lib/requestStateMachine";

// Either party can mark a rental as completed once it's active. Same
// pattern as respond/route.ts: re-read identity + status from the DB,
// check the transition, write with the service-role client.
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
  const isOwner = request.owner_id === user.id;
  const isRenter = request.renter_id === user.id;
  if (!isOwner && !isRenter) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const check = canTransition(request.status, "completed", isOwner ? "owner" : "renter");
  if (!check.ok) {
    return NextResponse.json({ error: check.reason }, { status: 400 });
  }

  const service = createServiceClient();
  const { data: updated, error } = await service
    .from("rental_requests")
    .update({ status: "completed" })
    .eq("id", params.requestId)
    .eq("status", request.status)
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

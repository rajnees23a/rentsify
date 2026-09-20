import { NextResponse } from "next/server";
import crypto from "crypto";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { canTransition } from "@/lib/requestStateMachine";
import { requireEnv, timingSafeEqualHex } from "@/lib/env";

// Called client-side right after Razorpay Checkout succeeds, to reflect the
// payment immediately. The webhook (below) is the source of truth in case
// this call never happens (tab closed, network drop, etc) -- both paths are
// idempotent, so it's safe for both to fire for the same payment.
//
// Previously this used the anon/session client, but the `payments` table
// has no client UPDATE policy (by design -- payment status must never be
// client-writable), so that update was a silent no-op. It now uses the
// service-role client, same as the webhook, gated behind the same HMAC
// signature check plus a re-read of the request's own auth/ownership.
export async function POST(req: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { requestId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = await req.json();

  const expected = crypto
    .createHmac("sha256", requireEnv("RAZORPAY_KEY_SECRET"))
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest("hex");

  if (!razorpay_signature || !timingSafeEqualHex(expected, razorpay_signature)) {
    return NextResponse.json({ error: "Signature mismatch" }, { status: 400 });
  }

  const { data: request } = await supabase
    .from("rental_requests")
    .select("id, renter_id, status")
    .eq("id", requestId)
    .maybeSingle();

  if (!request || request.renter_id !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const service = createServiceClient();

  await service
    .from("payments")
    .update({ razorpay_payment_id, status: "paid" })
    .eq("razorpay_order_id", razorpay_order_id);

  // Only actually move the request forward if that's still a legal
  // transition -- the webhook may have already done this (or the request
  // may have been cancelled in the meantime).
  const check = canTransition(request.status, "paid", "system");
  if (check.ok) {
    await service
      .from("rental_requests")
      .update({ status: "paid" })
      .eq("id", requestId)
      .eq("status", request.status);
  }

  return NextResponse.json({ ok: true });
}

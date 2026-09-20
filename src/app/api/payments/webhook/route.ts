import { NextResponse } from "next/server";
import crypto from "crypto";
import { createServiceClient } from "@/lib/supabase/server";
import { requireEnv, timingSafeEqualHex } from "@/lib/env";
import { canTransition } from "@/lib/requestStateMachine";

// Razorpay webhook — source of truth for payment status, independent of
// whether the client's browser stayed open. Configure this URL
// (https://yourdomain.com/api/payments/webhook) in the Razorpay dashboard
// under Settings -> Webhooks, subscribed to "payment.captured".
//
// SECURITY / CORRECTNESS: Razorpay delivers webhooks at-least-once, and can
// deliver one late -- after the request has already moved on (cancelled,
// completed, or already paid via the client-side verify callback in
// payments/verify/route.ts). This handler must never blindly force
// `status: "paid"`: it goes through the same canTransition() state machine
// and optimistic-concurrency guard (`.eq("status", currentStatus)`) that
// every other status-changing route in the app uses, so a duplicate or late
// delivery is a harmless no-op instead of resurrecting a cancelled/completed
// rental. See requestStateMachine.ts for the authoritative transition table.
export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature");

  const expected = crypto
    .createHmac("sha256", requireEnv("RAZORPAY_WEBHOOK_SECRET"))
    .update(rawBody)
    .digest("hex");

  if (!signature || !timingSafeEqualHex(signature, expected)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  let event: { event?: string; payload?: { payment?: { entity?: { id: string; order_id: string } } } };
  try {
    event = JSON.parse(rawBody);
  } catch {
    // Signature already verified above, so a body that doesn't parse as
    // JSON is a malformed request, not an attack -- return 400 rather than
    // letting an unhandled exception surface as a 500.
    return NextResponse.json({ error: "Malformed payload" }, { status: 400 });
  }

  if (event.event === "payment.captured") {
    const payment = event.payload?.payment?.entity;
    if (!payment?.order_id) {
      return NextResponse.json({ error: "Malformed payload" }, { status: 400 });
    }

    const supabase = createServiceClient();

    // Mark the payment row paid. This part is naturally idempotent -- a
    // duplicate delivery just re-sets the same value on the same row.
    const { data: paymentRow } = await supabase
      .from("payments")
      .update({ razorpay_payment_id: payment.id, status: "paid" })
      .eq("razorpay_order_id", payment.order_id)
      .select()
      .single();

    if (paymentRow) {
      // Re-read the request's CURRENT status rather than assuming it's
      // still "agreement_signed" -- it may have been cancelled, or already
      // moved to "paid" by the client-side verify callback, since this
      // webhook was queued.
      const { data: request } = await supabase
        .from("rental_requests")
        .select("id, status")
        .eq("id", paymentRow.request_id)
        .maybeSingle();

      if (request) {
        const check = canTransition(request.status, "paid", "system");
        if (check.ok) {
          // Optimistic-concurrency guard: only write if the status hasn't
          // changed since we read it, matching the pattern used by every
          // other status-changing route (respond, activate, complete,
          // verify). If it's not a legal transition (e.g. the request is
          // already "cancelled" or "completed"), this is a silent, correct
          // no-op -- never resurrect it back to "paid".
          await supabase
            .from("rental_requests")
            .update({ status: "paid" })
            .eq("id", request.id)
            .eq("status", request.status);
        }
      }
    }
  }

  return NextResponse.json({ received: true });
}

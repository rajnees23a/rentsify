import { NextResponse } from "next/server";
import crypto from "crypto";
import { createServiceClient } from "@/lib/supabase/server";
import { requireEnv, timingSafeEqualHex } from "@/lib/env";

// Razorpay webhook — source of truth for payment status, independent of
// whether the client's browser stayed open. Configure this URL
// (https://yourdomain.com/api/payments/webhook) in the Razorpay dashboard
// under Settings -> Webhooks, subscribed to "payment.captured".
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

  const event = JSON.parse(rawBody);

  if (event.event === "payment.captured") {
    const payment = event.payload.payment.entity;
    const supabase = createServiceClient();

    const { data: paymentRow } = await supabase
      .from("payments")
      .update({ razorpay_payment_id: payment.id, status: "paid" })
      .eq("razorpay_order_id", payment.order_id)
      .select()
      .single();

    if (paymentRow) {
      await supabase
        .from("rental_requests")
        .update({ status: "paid" })
        .eq("id", paymentRow.request_id);
    }
  }

  return NextResponse.json({ received: true });
}

import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getRazorpayClient, toPaise } from "@/lib/razorpay";

export async function POST(req: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { requestId } = await req.json();

  const { data: request } = await supabase
    .from("rental_requests")
    .select("*")
    .eq("id", requestId)
    .single();

  if (!request) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (request.renter_id !== user.id) {
    return NextResponse.json({ error: "Only the renter can pay for this request" }, { status: 403 });
  }
  if (!["agreement_signed"].includes(request.status)) {
    return NextResponse.json(
      { error: "Both parties need to sign the agreement before payment." },
      { status: 400 }
    );
  }

  const amount = Number(request.total_amount) + Number(request.deposit_amount);

  const razorpay = getRazorpayClient();
  const order = await razorpay.orders.create({
    amount: toPaise(amount),
    currency: "INR",
    receipt: `req_${requestId}`.slice(0, 40),
    notes: { request_id: requestId, renter_id: user.id },
  });

  // payments has no client INSERT policy (payment records must never be
  // client-writable), so this uses the service-role client. Without this,
  // the insert was silently blocked by RLS -- no error was ever surfaced --
  // which meant the later /api/payments/verify update had no row to match.
  const service = createServiceClient();
  await service.from("payments").insert({
    request_id: requestId,
    razorpay_order_id: order.id,
    amount,
    status: "created",
  });

  return NextResponse.json({
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
  });
}

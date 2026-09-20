"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Script from "next/script";

declare global {
  interface Window {
    Razorpay: any;
  }
}

interface Props {
  requestId: string;
  amount: number;
  alreadyPaid: boolean;
  prefillName?: string;
  prefillEmail?: string;
  prefillContact?: string;
}

export default function PaymentPanel({
  requestId,
  amount,
  alreadyPaid,
  prefillName,
  prefillEmail,
  prefillContact,
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scriptReady, setScriptReady] = useState(false);

  const pay = async () => {
    setError(null);
    setLoading(true);

    const res = await fetch("/api/payments/create-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestId }),
    });
    const order = await res.json();
    if (!res.ok) {
      setError(order.error ?? "Could not start payment.");
      setLoading(false);
      return;
    }

    const rzp = new window.Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      order_id: order.orderId,
      name: "Rentsify",
      description: "Rental payment",
      // Prefilling contact/email/name avoids Razorpay's "enter mobile number
      // to continue" interstitial when we already have this from the
      // renter's profile -- otherwise every renter is forced to retype their
      // own phone number before every single payment.
      prefill: {
        name: prefillName,
        email: prefillEmail,
        contact: prefillContact,
      },
      handler: async (response: any) => {
        const verifyRes = await fetch("/api/payments/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            requestId,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
          }),
        });
        if (verifyRes.ok) {
          router.refresh();
        } else {
          setError("Payment succeeded but verification failed — contact support.");
        }
        setLoading(false);
      },
      modal: {
        ondismiss: () => setLoading(false),
      },
      theme: { color: "#16a34e" },
    });
    rzp.on("payment.failed", () => {
      setError("Payment failed. Please try again.");
      setLoading(false);
    });
    rzp.open();
  };

  if (alreadyPaid) {
    return (
      <div className="card p-4">
        <p className="text-sm text-brand-700 font-medium">✓ Payment received</p>
      </div>
    );
  }

  return (
    <div className="card p-4">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" onLoad={() => setScriptReady(true)} />
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-medium">Payment</h3>
          <p className="text-xs text-neutral-500 mt-0.5">₹{amount.toLocaleString("en-IN")} total</p>
        </div>
        <button className="btn-primary" onClick={pay} disabled={loading || !scriptReady}>
          {loading ? "Processing…" : "Pay now"}
        </button>
      </div>
      {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
    </div>
  );
}

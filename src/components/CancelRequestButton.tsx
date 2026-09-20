"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Lets either party call off a request before it's completed. Shown by the
// request-detail page for "pending" (renter only -- the owner already has
// Accept/Decline for that stage) and for "accepted"/"agreement_signed"
// (both parties). A native `confirm()` is enough to guard against an
// accidental click without adding a new dialog component.
export default function CancelRequestButton({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cancel = async () => {
    if (!confirm("Cancel this request? This can't be undone.")) return;
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/requests/${requestId}/cancel`, { method: "POST" });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(data.error ?? "Something went wrong.");
      return;
    }
    router.refresh();
  };

  return (
    <div>
      <button
        className="text-sm text-red-600 hover:text-red-700 font-medium"
        onClick={cancel}
        disabled={loading}
      >
        {loading ? "Cancelling…" : "Cancel request"}
      </button>
      {error && <p className="text-sm text-red-600 mt-1">{error}</p>}
    </div>
  );
}

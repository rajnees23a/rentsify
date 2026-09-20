"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Shown to the owner once both parties have signed the agreement. Moves the
// request to "active", which is what unlocks the "Mark as completed" step
// for both parties. Rentsify does not process rental payments at launch --
// this is a pure handover confirmation, not tied to any payment state.
export default function ConfirmHandoverButton({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activate = async () => {
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/requests/${requestId}/activate`, { method: "POST" });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(data.error ?? "Something went wrong.");
      return;
    }
    router.refresh();
  };

  return (
    <div className="card p-4 flex items-center justify-between">
      <div>
        <p className="text-sm font-medium">Handed the item over to the renter?</p>
        {error && <p className="text-sm text-red-600 mt-1">{error}</p>}
      </div>
      <button className="btn-primary" onClick={activate} disabled={loading}>
        {loading ? "Confirming…" : "Confirm handover"}
      </button>
    </div>
  );
}

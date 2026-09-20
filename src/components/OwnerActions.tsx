"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function OwnerActions({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState<"accept" | "decline" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const act = async (action: "accept" | "decline") => {
    setLoading(action);
    setError(null);
    const res = await fetch(`/api/requests/${requestId}/respond`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = await res.json();
    setLoading(null);
    if (!res.ok) {
      setError(data.error ?? "Something went wrong.");
      return;
    }
    router.refresh();
  };

  return (
    <div className="card p-4 flex items-center justify-between">
      <div>
        <p className="text-sm font-medium">This renter is waiting on your response.</p>
        {error && <p className="text-sm text-red-600 mt-1">{error}</p>}
      </div>
      <div className="flex gap-2">
        <button className="btn-secondary" disabled={!!loading} onClick={() => act("decline")}>
          {loading === "decline" ? "Declining…" : "Decline"}
        </button>
        <button className="btn-primary" disabled={!!loading} onClick={() => act("accept")}>
          {loading === "accept" ? "Accepting…" : "Accept"}
        </button>
      </div>
    </div>
  );
}

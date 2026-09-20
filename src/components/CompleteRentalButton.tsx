"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function CompleteRentalButton({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const complete = async () => {
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/requests/${requestId}/complete`, { method: "POST" });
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
        <p className="text-sm font-medium">Item returned and rental finished?</p>
        {error && <p className="text-sm text-red-600 mt-1">{error}</p>}
      </div>
      <button className="btn-primary" onClick={complete} disabled={loading}>
        {loading ? "Marking…" : "Mark as completed"}
      </button>
    </div>
  );
}

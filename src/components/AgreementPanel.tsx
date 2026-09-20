"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Agreement } from "@/types/database";

interface Props {
  requestId: string;
  agreement: Agreement | null;
  isOwner: boolean;
  currentUserName: string;
  bothSigned: boolean;
}

export default function AgreementPanel({ requestId, agreement, isOwner, currentUserName, bothSigned }: Props) {
  const router = useRouter();
  const [name, setName] = useState(currentUserName ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mySignedAt = isOwner ? agreement?.owner_signed_at : agreement?.renter_signed_at;

  const sign = async () => {
    setError(null);
    if (!name.trim()) {
      setError("Type your full name to sign.");
      return;
    }
    setLoading(true);
    const res = await fetch(`/api/agreements/${requestId}/sign`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(data.error ?? "Could not sign.");
      return;
    }
    router.refresh();
  };

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-medium">Rental agreement</h3>
        <a
          href={`/api/agreements/${requestId}`}
          target="_blank"
          rel="noreferrer"
          className="text-xs text-brand-700 font-medium"
        >
          View / download PDF
        </a>
      </div>

      <div className="text-xs text-neutral-500 space-y-1 mb-3">
        <p>Owner: {agreement?.owner_signed_at ? "Signed ✓" : "Not signed yet"}</p>
        <p>Renter: {agreement?.renter_signed_at ? "Signed ✓" : "Not signed yet"}</p>
      </div>

      {mySignedAt ? (
        <p className="text-sm text-brand-700">
          You signed this on {new Date(mySignedAt).toLocaleString("en-IN")}.
        </p>
      ) : (
        <div className="flex gap-2">
          <input
            className="input flex-1"
            placeholder="Type your full legal name to sign"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button className="btn-primary whitespace-nowrap" onClick={sign} disabled={loading}>
            {loading ? "Signing…" : "Sign agreement"}
          </button>
        </div>
      )}
      {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
      {bothSigned && (
        <p className="text-xs text-neutral-500 mt-2">
          Both parties have signed. Once you&apos;ve arranged payment and pickup directly with each
          other, the owner can confirm handover below.
        </p>
      )}
    </div>
  );
}

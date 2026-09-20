"use client";

import { useMemo, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { PriceUnit } from "@/types/database";

interface Props {
  listingId: string;
  ownerId: string;
  priceAmount: number;
  priceUnit: PriceUnit;
  depositAmount: number;
  isLoggedIn: boolean;
}

// Mirrors the server-side pricing trigger EXACTLY (compute_request_pricing()
// in supabase/migrations/20260919_harden_security.sql):
//   days := greatest(1, (end_date - start_date) + 1)
// i.e. inclusive of both the start and end day. This is only an estimate for
// display -- the server always recomputes total_amount authoritatively -- but
// it must match the server's math or renters see one price and get charged
// another.
function unitsBetween(start: string, end: string, unit: PriceUnit) {
  const ms = new Date(end).getTime() - new Date(start).getTime();
  const days = Math.max(1, Math.round(ms / (1000 * 60 * 60 * 24)) + 1 || 1);
  switch (unit) {
    case "hour":
      return days * 24; // date-only picker, so treat each day as 24 billable hours
    case "day":
      return days;
    case "week":
      return Math.max(1, Math.ceil(days / 7));
    case "month":
      return Math.max(1, Math.ceil(days / 30));
  }
}

// NOTE: the price shown below is an ESTIMATE for the renter's convenience
// only. The actual total_amount charged is computed authoritatively on the
// server (via a DB trigger, from the listing's real price) when the request
// is created through /api/requests -- this component's math is never
// trusted for the real charge.
export default function RequestToRentForm({
  listingId,
  priceAmount,
  priceUnit,
  isLoggedIn,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const supabase = createClient();
  const today = new Date().toISOString().slice(0, 10);
  // Booking is the protected action, not browsing/viewing this listing --
  // so a logged-out user who clicks it is sent to log in and then brought
  // straight back HERE (this exact listing) instead of the homepage.
  const loginWithReturn = () => router.push(`/login?next=${encodeURIComponent(pathname)}`);

  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const units = useMemo(
    () => unitsBetween(startDate, endDate, priceUnit),
    [startDate, endDate, priceUnit]
  );
  const total = useMemo(() => Math.round(units * priceAmount * 100) / 100, [units, priceAmount]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isLoggedIn) {
      loginWithReturn();
      return;
    }
    if (new Date(endDate) < new Date(startDate)) {
      setError("End date must be after start date.");
      return;
    }

    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      loginWithReturn();
      return;
    }

    const res = await fetch("/api/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ listingId, startDate, endDate, message }),
    });
    const data = await res.json();

    if (!res.ok) {
      setError(data.error ?? "Could not send request.");
      setLoading(false);
      return;
    }

    router.push(`/requests/${data.request.id}`);
  };

  return (
    <form onSubmit={onSubmit} className="mt-5 space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-xs font-medium mb-1 block">Start date</label>
          <input
            type="date"
            className="input"
            min={today}
            required
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </div>
        <div>
          <label className="text-xs font-medium mb-1 block">End date</label>
          <input
            type="date"
            className="input"
            min={startDate}
            required
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>
      </div>
      <textarea
        className="input min-h-[70px]"
        placeholder="Say a bit about how you'll use it (optional)"
        value={message}
        onChange={(e) => setMessage(e.target.value)}
      />
      <div className="flex justify-between text-sm pt-1">
        <span className="text-neutral-500">
          {units} {priceUnit}
          {units > 1 ? "s" : ""} × ₹{priceAmount} (estimate)
        </span>
        <span className="font-medium">₹{total.toLocaleString("en-IN")}</span>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button className="btn-primary w-full" disabled={loading}>
        {loading ? "Sending…" : isLoggedIn ? "Request to rent" : "Log in to request"}
      </button>
    </form>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import StarRating from "./StarRating";

interface Props {
  requestId: string;
  revieweeId: string;
  revieweeName: string;
  alreadyReviewed: boolean;
}

export default function ReviewPanel({ requestId, revieweeId, revieweeName, alreadyReviewed }: Props) {
  const router = useRouter();
  const supabase = createClient();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(alreadyReviewed);

  const submit = async () => {
    setError(null);
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { error: insertError } = await supabase.from("reviews").insert({
      request_id: requestId,
      reviewer_id: user.id,
      reviewee_id: revieweeId,
      rating,
      comment,
    });
    setLoading(false);
    if (insertError) {
      setError(insertError.message);
      return;
    }
    setDone(true);
    router.refresh();
  };

  if (done) {
    return (
      <div className="card p-4">
        <p className="text-sm text-brand-700">✓ Thanks for leaving a review.</p>
      </div>
    );
  }

  return (
    <div className="card p-4 space-y-3">
      <h3 className="text-sm font-medium">Rate {revieweeName}</h3>
      <StarRating value={rating} onChange={setRating} />
      <textarea
        className="input min-h-[70px]"
        placeholder="How did it go? (optional)"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button className="btn-primary" onClick={submit} disabled={loading}>
        {loading ? "Submitting…" : "Submit review"}
      </button>
    </div>
  );
}

import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import ListingCard from "@/components/ListingCard";
import StarRating from "@/components/StarRating";
import Image from "next/image";

export const dynamic = "force-dynamic";

export default async function PublicProfilePage({ params }: { params: { id: string } }) {
  const supabase = createClient();

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", params.id).single();
  if (!profile) notFound();

  const { data: listings } = await supabase
    .from("listings")
    .select("id, title, price_amount, price_unit, city, area, photos:listing_photos(url)")
    .eq("owner_id", params.id)
    .eq("status", "active")
    .order("created_at", { ascending: false });

  const { data: reviews } = await supabase
    .from("reviews")
    .select("*, reviewer:profiles!reviews_reviewer_id_fkey(full_name, avatar_url)")
    .eq("reviewee_id", params.id)
    .order("created_at", { ascending: false })
    .limit(20);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <div className="flex items-center gap-4">
        <div className="w-16 h-16 rounded-full bg-neutral-200 flex items-center justify-center text-xl font-medium overflow-hidden relative">
          {profile.avatar_url ? (
            <Image src={profile.avatar_url} alt="" fill className="object-cover" />
          ) : (
            profile.full_name?.[0] ?? "?"
          )}
        </div>
        <div>
          <h1 className="text-xl font-semibold">{profile.full_name}</h1>
          <p className="text-sm text-neutral-500">
            {profile.city ?? "Location not set"}
            {profile.trust_score > 0 ? ` · ★ ${profile.trust_score.toFixed(1)} trust score` : ""}
            {profile.is_id_verified ? " · ID verified" : ""}
          </p>
        </div>
      </div>

      {profile.bio && <p className="mt-6 text-sm text-neutral-700 max-w-xl">{profile.bio}</p>}

      {listings && listings.length > 0 && (
        <div className="mt-10">
          <h2 className="text-lg font-semibold mb-3">Listings</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {listings.map((l: any) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        </div>
      )}

      <div className="mt-10">
        <h2 className="text-lg font-semibold mb-3">Reviews</h2>
        {reviews && reviews.length > 0 ? (
          <div className="space-y-4">
            {reviews.map((r: any) => (
              <div key={r.id} className="card p-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">{r.reviewer?.full_name}</p>
                  <StarRating value={r.rating} readOnly />
                </div>
                {r.comment && <p className="text-sm text-neutral-600 mt-2">{r.comment}</p>}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-neutral-500">No reviews yet.</p>
        )}
      </div>
    </div>
  );
}

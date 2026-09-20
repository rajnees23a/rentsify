import { createClient } from "@/lib/supabase/server";
import { notFound } from "next/navigation";
import Image from "next/image";
import RequestToRentForm from "@/components/RequestToRentForm";
import { PhotoPlaceholderIcon, ShieldCheckIcon } from "@/components/icons";

export const dynamic = "force-dynamic";

export default async function ListingDetailPage({ params }: { params: { id: string } }) {
  const supabase = createClient();

  const { data: listing } = await supabase
    .from("listings")
    .select(
      `*, photos:listing_photos(url, sort_order), category:categories(*),
       owner:profiles!listings_owner_id_fkey(id, full_name, avatar_url, trust_score, is_id_verified, city)`
    )
    .eq("id", params.id)
    .single();

  if (!listing) notFound();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const photos = (listing.photos ?? []).sort((a: any, b: any) => a.sort_order - b.sort_order);
  const owner = listing.owner as any;
  const isOwner = user?.id === listing.owner_id;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 grid lg:grid-cols-3 gap-10">
      <div className="lg:col-span-2">
        <div className="aspect-[4/3] bg-neutral-100 rounded-2xl overflow-hidden relative mb-4">
          {photos[0] ? (
            <Image src={photos[0].url} alt={listing.title} fill className="object-cover" />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-neutral-400">
              <PhotoPlaceholderIcon className="w-10 h-10" />
              <span className="text-sm font-medium">Photos coming soon</span>
            </div>
          )}
        </div>
        {photos.length > 1 && (
          <div className="grid grid-cols-4 gap-2 mb-8">
            {photos.slice(1).map((p: any, i: number) => (
              <div key={i} className="aspect-square bg-neutral-100 rounded-lg overflow-hidden relative">
                <Image src={p.url} alt="" fill className="object-cover" />
              </div>
            ))}
          </div>
        )}

        <span className="text-xs font-medium text-brand-700 bg-brand-50 px-2.5 py-1 rounded-full">
          {listing.category?.name}
        </span>
        <h1 className="text-2xl font-semibold mt-3">{listing.title}</h1>
        <p className="text-neutral-500 mt-1">
          {listing.area ? `${listing.area}, ` : ""}
          {listing.city}
        </p>

        <div className="mt-6 whitespace-pre-wrap text-sm leading-relaxed text-neutral-700">
          {listing.description}
        </div>

        <div className="mt-8 card p-4 flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-neutral-200 flex items-center justify-center text-sm font-medium overflow-hidden relative">
            {owner?.avatar_url ? (
              <Image src={owner.avatar_url} alt="" fill className="object-cover" />
            ) : (
              owner?.full_name?.[0] ?? "?"
            )}
          </div>
          <div>
            <p className="text-sm font-medium">{owner?.full_name}</p>
            <p className="text-xs text-neutral-500 flex items-center gap-1 mt-0.5">
              <span>
                {owner?.trust_score > 0 ? `★ ${owner.trust_score.toFixed(1)} trust score` : "New host"}
              </span>
              {owner?.is_id_verified && (
                <span className="inline-flex items-center gap-0.5 text-emerald-600 font-medium">
                  · <ShieldCheckIcon className="w-3.5 h-3.5" /> ID verified
                </span>
              )}
            </p>
          </div>
        </div>
      </div>

      <div>
        <div className="card p-5 sticky top-20">
          <p className="text-2xl font-semibold">
            ₹{Number(listing.price_amount).toLocaleString("en-IN")}
            <span className="text-neutral-500 text-base font-normal">/{listing.price_unit}</span>
          </p>
          {listing.deposit_amount > 0 && (
            <p className="text-sm text-neutral-500 mt-1">
              + ₹{Number(listing.deposit_amount).toLocaleString("en-IN")} refundable deposit
            </p>
          )}

          {isOwner ? (
            <p className="text-sm text-neutral-500 mt-4">This is your listing.</p>
          ) : (
            <RequestToRentForm
              listingId={listing.id}
              ownerId={listing.owner_id}
              priceAmount={Number(listing.price_amount)}
              priceUnit={listing.price_unit}
              depositAmount={Number(listing.deposit_amount)}
              isLoggedIn={!!user}
            />
          )}
        </div>
      </div>
    </div>
  );
}

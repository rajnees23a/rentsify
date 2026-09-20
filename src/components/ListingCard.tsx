import Link from "next/link";
import Image from "next/image";
import type { Listing, ListingPhoto } from "@/types/database";
import { PhotoPlaceholderIcon, StarIcon, ShieldCheckIcon } from "./icons";

type CardListing = Pick<
  Listing,
  "id" | "title" | "price_amount" | "price_unit" | "city" | "area"
> & {
  photos: Pick<ListingPhoto, "url">[];
  categoryName?: string;
  ownerTrustScore?: number | null;
  ownerName?: string | null;
  ownerVerified?: boolean;
  /** Real Haversine km from the resolved reference point -- see src/lib/geo.ts. Omitted/undefined when no reference point or no listing coordinates exist, never guessed. */
  distanceKm?: number | null;
};

// `variant="dark"` (default) is the original card used on the browse/feed
// grid. `variant="light"` is used on the homepage's "Popular rentals"
// section to match the white-card marketing look -- same data, same link,
// different chrome. No favorite/save button here: there's no wishlist
// feature in the app yet, and a decorative heart icon that doesn't save
// anything would be exactly the "fake feature" this redesign was told to
// avoid. Owner name and verified badge are real profile fields; distance is
// only ever rendered when the caller actually computed a real one -- a card
// for a listing with no coordinates, or no active reference point, simply
// omits it rather than showing a made-up figure.
export default function ListingCard({
  listing,
  variant = "dark",
  imageAspect = "4/3",
}: {
  listing: CardListing;
  variant?: "dark" | "light";
  /** Image area aspect ratio. Defaults to the original 4:3 everywhere
   *  (homepage "Popular rentals", profile page) so this stays opt-in;
   *  the marketplace feed passes "3/2" so the photo/placeholder doesn't
   *  dominate the card at the expense of title/price/owner. */
  imageAspect?: "4/3" | "3/2";
}) {
  const photo = listing.photos?.[0]?.url;
  const isLight = variant === "light";

  return (
    <Link
      href={`/listings/${listing.id}`}
      className={
        isLight
          ? "group block rounded-3xl bg-white border border-ink-100 shadow-[0_2px_10px_rgba(16,17,23,0.05)] hover:shadow-[0_10px_28px_rgba(16,17,23,0.10)] transition-shadow overflow-hidden"
          : "card-dark group block"
      }
    >
      <div
        className={`relative overflow-hidden ${imageAspect === "3/2" ? "aspect-[3/2]" : "aspect-[4/3]"} ${
          isLight ? "bg-gradient-to-br from-cream-100 via-cream-50 to-brand-50" : "bg-ink-800"
        }`}
      >
        {photo ? (
          <Image
            src={photo}
            alt={listing.title}
            fill
            sizes="(max-width: 640px) 60vw, 280px"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : isLight ? (
          // No uploaded photo yet -- an honest, intentionally-designed
          // placeholder (warm gradient + a soft icon badge) rather than a
          // flat gray "broken image" block. The moment a real photo is
          // uploaded for this listing, the `photo` branch above takes over
          // automatically; nothing here is a stand-in for real inventory.
          <div className="w-full h-full flex flex-col items-center justify-center gap-2">
            <span className="w-12 h-12 rounded-2xl bg-white/70 backdrop-blur-sm shadow-sm flex items-center justify-center text-brand-400">
              <PhotoPlaceholderIcon className="w-6 h-6" />
            </span>
            <span className="text-[11px] font-semibold text-ink-400">Photos coming soon</span>
          </div>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-ink-500">
            <PhotoPlaceholderIcon className="w-7 h-7" />
            <span className="text-[11px] font-medium">Photo coming soon</span>
          </div>
        )}
        {listing.categoryName && (
          <span className="pill-badge absolute top-3 left-3">{listing.categoryName}</span>
        )}
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className={`font-semibold text-sm leading-snug line-clamp-2 min-h-[2.4em] ${isLight ? "text-ink-900" : ""}`}>{listing.title}</h3>
          {!!listing.ownerTrustScore && listing.ownerTrustScore > 0 && (
            <span className={`flex items-center gap-0.5 text-xs font-medium shrink-0 ${isLight ? "text-ink-600" : "text-ink-200"}`}>
              <StarIcon className="w-3.5 h-3.5 text-brand-500" />
              {listing.ownerTrustScore.toFixed(1)}
            </span>
          )}
        </div>
        <p className={`text-xs mt-1 ${isLight ? "text-ink-400" : "text-ink-300"}`}>
          {listing.area ? `${listing.area}, ` : ""}
          {listing.city}
          {typeof listing.distanceKm === "number" && (
            <span> · {listing.distanceKm < 1 ? "<1" : listing.distanceKm.toFixed(1)} km</span>
          )}
        </p>
        <div className="flex items-center justify-between mt-2.5">
          <p className={`text-sm font-bold ${isLight ? "text-ink-900" : "text-brand-400"}`}>
            ₹{listing.price_amount.toLocaleString("en-IN")}
            <span className={`font-normal ${isLight ? "text-ink-400" : "text-ink-300"}`}>/{listing.price_unit}</span>
          </p>
          {listing.ownerName && (
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                isLight ? "text-ink-500" : "text-ink-300"
              }`}
            >
              {listing.ownerVerified && <ShieldCheckIcon className="w-3 h-3 text-brand-500 shrink-0" />}
              <span className="truncate max-w-[80px]">{listing.ownerName}</span>
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

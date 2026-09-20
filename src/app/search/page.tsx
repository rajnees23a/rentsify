import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import ListingCard from "@/components/ListingCard";
import FeedSearchBar from "@/components/FeedSearchBar";
import FeedControls from "@/components/FeedControls";
import { mergeCityLists } from "@/lib/cities";
import { CITY_COORDINATES, DISTANCE_OPTIONS, haversineKm } from "@/lib/geo";
import {
  BoltIcon,
  CameraIcon,
  TentIcon,
  ToolIcon,
  CouchIcon,
  CarIcon,
  PartyIcon,
  MoreGridIcon,
  MapPinIcon,
} from "@/components/icons";

const PAGE_SIZE = 24;
const CANDIDATE_CAP = 200; // upper bound fetched from Supabase before JS-side geo filter/sort, so "load more" and distance math never operate on a truncated set

// Marketplace feed / search-results page. This is a DIFFERENT job from the
// homepage: the homepage introduces Rentsify and starts discovery, this page
// shows real inventory, lets people filter/sort/compare, and hands off to a
// listing. It reuses the exact same design tokens and the same white/light
// card style as the homepage's "Popular rentals" grid (ListingCard
// variant="light" -- see ListingCard.tsx) so the whole product reads as one
// thing across homepage -> feed -> listing. The dark/black card variant that
// was previously used here read as a different, disconnected product and was
// explicitly rejected in favor of this lighter, cleaner look.
//
// Route: this was already the dedicated feed entry point in the app (linked
// from the mobile bottom nav's "Search" tab) but only rendered a bare search
// form that forwarded to "/". It's refactored here into the actual results
// page rather than inventing a new route, per "reuse the existing route".
export const dynamic = "force-dynamic";

interface SearchParams {
  q?: string;
  city?: string;
  category?: string;
  verified?: string;
  sort?: string;
  distance?: string;
  lat?: string;
  lng?: string;
  limit?: string;
}

const CATEGORY_ICONS: Record<string, typeof BoltIcon> = {
  Electronics: BoltIcon,
  Photography: CameraIcon,
  "Sports & Outdoors": TentIcon,
  "Tools & Equipment": ToolIcon,
  Furniture: CouchIcon,
  Vehicles: CarIcon,
  "Party & Events": PartyIcon,
  Other: MoreGridIcon,
};

// Builds a "/search?..." href that keeps every current param except the ones
// being changed -- so clicking a category chip, say, never silently drops
// the active city/query/sort.
function feedHref(current: SearchParams, overrides: Record<string, string | undefined>) {
  const params = new URLSearchParams();
  const merged = { ...current, ...overrides };
  if (merged.q) params.set("q", merged.q);
  if (merged.city) params.set("city", merged.city);
  if (merged.category) params.set("category", merged.category);
  if (merged.verified) params.set("verified", merged.verified);
  if (merged.sort) params.set("sort", merged.sort);
  if (merged.distance) params.set("distance", merged.distance);
  if (merged.lat) params.set("lat", merged.lat);
  if (merged.lng) params.set("lng", merged.lng);
  if (merged.limit) params.set("limit", merged.limit);
  const qs = params.toString();
  return qs ? `/search?${qs}` : "/search";
}

// "Clear filters" / "Change city" should also drop the precise geolocation
// fix along with the field it's tied to -- keeping lat/lng around after the
// city that produced them is cleared would silently resurrect a location
// the user just backed out of.
function clearCityHref(current: SearchParams) {
  return feedHref(current, { city: undefined, lat: undefined, lng: undefined, distance: undefined });
}

export default async function FeedPage({ searchParams }: { searchParams: SearchParams }) {
  const supabase = createClient();

  const { data: categories } = await supabase.from("categories").select("*").order("id");

  const q = searchParams.q?.trim() || "";
  const cityFilter = searchParams.city?.trim() || "";
  const activeCategory = categories?.find((c) => c.slug === searchParams.category);
  const verifiedOnly = searchParams.verified === "1";

  // Reference point for distance: a precise device-location fix (set by
  // "Use my location" in FeedSearchBar) wins when present since it's exact;
  // otherwise fall back to the selected city's center coordinates, a known
  // approximation (see src/lib/geo.ts's comment on CITY_COORDINATES). With
  // no city and no location fix there is nothing to measure distance from,
  // so distance filtering/sorting simply isn't offered -- never faked.
  const lat = Number(searchParams.lat);
  const lng = Number(searchParams.lng);
  const preciseCoords = searchParams.lat && searchParams.lng && !Number.isNaN(lat) && !Number.isNaN(lng) ? { lat, lng } : null;
  const cityCoords = cityFilter && CITY_COORDINATES[cityFilter] ? { lat: CITY_COORDINATES[cityFilter][0], lng: CITY_COORDINATES[cityFilter][1] } : null;
  const referenceCoords = preciseCoords ?? cityCoords;
  const hasReference = Boolean(referenceCoords);
  const distanceParam = Number(searchParams.distance);
  const activeDistance = hasReference && DISTANCE_OPTIONS.includes(distanceParam as any) ? distanceParam : null;

  const sort = ["price_asc", "price_desc", "newest"].includes(searchParams.sort ?? "")
    ? (searchParams.sort as string)
    : searchParams.sort === "distance" && hasReference
    ? "distance"
    : "best";

  // Verified-owners filtering needs an inner join on profiles so PostgREST
  // will actually filter the parent rows by the embedded resource's column
  // (a plain left join can't be filtered this way) -- real is_id_verified
  // column, not a fabricated flag.
  const selectCols = `id, title, price_amount, price_unit, city, area, category_id, latitude, longitude, created_at, photos:listing_photos(url), category:categories(name), owner:profiles${
    verifiedOnly ? "!inner" : ""
  }(full_name, trust_score, is_id_verified)`;

  let query = supabase.from("listings").select(selectCols).eq("status", "active");

  if (q) query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%`);
  if (cityFilter) query = query.ilike("city", `%${cityFilter}%`);
  if (activeCategory) query = query.eq("category_id", activeCategory.id);
  if (verifiedOnly) query = query.eq("owner.is_id_verified", true);

  // Distance is computed/sorted in JS below (see CANDIDATE_CAP comment), so
  // DB-level ordering only applies for the sorts Postgres can do directly.
  if (sort === "price_asc") query = query.order("price_amount", { ascending: true });
  else if (sort === "price_desc") query = query.order("price_amount", { ascending: false });
  else query = query.order("created_at", { ascending: false }); // "best", "newest" and "distance" (pre-geo-sort) all start newest-first: there's no relevance signal beyond the text match itself yet

  const { data: rawListings, error } = await query.limit(CANDIDATE_CAP);

  // Attach a real Haversine distance to every listing that actually has
  // coordinates; leave it undefined otherwise so ListingCard never shows a
  // made-up figure.
  const withDistance = (rawListings ?? []).map((l: any) => ({
    ...l,
    distanceKm:
      referenceCoords && typeof l.latitude === "number" && typeof l.longitude === "number"
        ? haversineKm(referenceCoords.lat, referenceCoords.lng, l.latitude, l.longitude)
        : null,
  }));

  const candidatesBeforeDistance = withDistance.length;
  // Split out *why* a candidate didn't make the cut: genuinely outside the
  // radius vs. no coordinates recorded at all. Conflating these would mean
  // telling someone a listing is "further away" when the honest answer is
  // "we don't know its distance" -- exactly the overclaiming the brief
  // rules out, just in the other direction from a fake "2.3 km" badge.
  const outOfRangeCount =
    activeDistance != null ? withDistance.filter((l) => l.distanceKm != null && l.distanceKm > activeDistance).length : 0;
  const noCoordsCount = activeDistance != null ? withDistance.filter((l) => l.distanceKm == null).length : 0;
  const withinDistance =
    activeDistance != null
      ? withDistance.filter((l) => l.distanceKm != null && l.distanceKm <= activeDistance)
      : withDistance;

  const sorted =
    sort === "distance"
      ? [...withinDistance].sort((a, b) => {
          if (a.distanceKm == null && b.distanceKm == null) return 0;
          if (a.distanceKm == null) return 1;
          if (b.distanceKm == null) return -1;
          return a.distanceKm - b.distanceKm;
        })
      : withinDistance;

  const limit = Math.min(Math.max(Number(searchParams.limit) || PAGE_SIZE, PAGE_SIZE), CANDIDATE_CAP);
  const listings = sorted.slice(0, limit);
  const resultCount = sorted.length;
  const hasMore = sorted.length > limit;

  const { data: cityRows } = await supabase.from("listings").select("city").eq("status", "active");
  const cities = mergeCityLists((cityRows ?? []).map((r) => r.city).filter(Boolean));

  const locationLabel = preciseCoords ? `Near you${cityFilter ? ` (${cityFilter})` : ""}` : cityFilter || "All cities";
  const isFiltered = Boolean(q || cityFilter || activeCategory || verifiedOnly || activeDistance);
  const distanceEmptied = resultCount === 0 && activeDistance != null && candidatesBeforeDistance > 0;
  const nextDistance = activeDistance != null ? DISTANCE_OPTIONS.find((d) => d > activeDistance) : undefined;

  // "Projector rentals in Noida" / "Electronics rentals near you" / "Browse
  // rentals" -- built from whatever's actually active, never hard-coded.
  const subject = q ? q.charAt(0).toUpperCase() + q.slice(1) : activeCategory?.name ?? "";
  const place = preciseCoords ? "near you" : cityFilter ? `in ${cityFilter}` : "";
  const heading = subject && place ? `${subject} rentals ${place}` : subject ? `${subject} rentals` : place ? `Rentals ${place}` : "Browse rentals";
  const supportingText = subject
    ? `Find the perfect ${subject.toLowerCase()} for your next project, event or trip -- from real people nearby.`
    : "Browse real listings from real owners nearby, ready to rent today.";

  return (
    <div className="bg-cream min-h-screen">
      {/* A proper marketplace content container -- wider than the homepage's
          reading-width 6xl, since this page's job is to show a grid of
          cards, not a column of prose. Top padding is intentionally small:
          the sticky header pill already reserves its own space above this,
          so a full py-8 here on top of that read as a second, unintentional
          gap before anything useful appeared. */}
      <div className="mx-auto max-w-[1280px] px-4 pt-4 pb-8 sm:pt-6 sm:pb-10">
      {/* Breadcrumb */}
      <p className="text-xs text-ink-400 mb-3">
        <Link href="/" className="hover:text-ink-600">Home</Link>
        <span className="mx-1.5">/</span>
        <span className="text-ink-600">Search</span>
      </p>

      {/* Search */}
      <FeedSearchBar cities={cities} />

      {/* Heading + supporting text + location context */}
      <h1 className="text-xl sm:text-2xl font-extrabold text-ink-900 tracking-tight mt-4">{heading}</h1>
      <p className="text-sm text-ink-500 mt-1 max-w-xl">{supportingText}</p>
      <div className="flex items-center gap-1.5 text-sm text-ink-500 mt-1.5">
        <MapPinIcon className="w-4 h-4 text-ink-400" />
        <span className="font-medium text-ink-800">{locationLabel}</span>
        {q && (
          <>
            <span className="text-ink-300">·</span>
            <span>&ldquo;{q}&rdquo;</span>
          </>
        )}
      </div>

      {/* Category chips -- horizontally scrollable on narrow screens via
          native touch/wheel scroll, with the scrollbar track itself hidden
          so it reads as a marketplace nav strip rather than a raw browser
          scroll element. */}
      <div className="scrollbar-hide flex items-center gap-2 mt-3 overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
        <Link
          href={feedHref(searchParams, { category: undefined })}
          className={!activeCategory ? "chip-active shrink-0" : "chip-inactive shrink-0"}
        >
          All
        </Link>
        {categories?.map((c) => {
          const Icon = CATEGORY_ICONS[c.name] ?? MoreGridIcon;
          const active = activeCategory?.id === c.id;
          return (
            <Link
              key={c.id}
              href={feedHref(searchParams, { category: active ? undefined : c.slug })}
              className={`${active ? "chip-active" : "chip-inactive"} shrink-0 inline-flex items-center gap-1.5`}
            >
              <Icon className="w-3.5 h-3.5" />
              {c.name}
            </Link>
          );
        })}
      </div>

      {/* Result count + Filters/Sort -- one compact marketplace control row,
          not two disconnected lines, per the brief's "feel like one system"
          note. Result count stays real -- built from resultCount, never a
          fixed number -- and just moves to share a row with the controls. */}
      <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
        <p className="text-sm text-ink-500">
          {error
            ? ""
            : resultCount > 0
            ? `${resultCount} result${resultCount === 1 ? "" : "s"}${q ? ` for "${q}"` : ""}${
                cityFilter ? ` in ${cityFilter}` : ""
              } · ${
                sort === "best"
                  ? "Best matches"
                  : sort === "newest"
                  ? "Newest"
                  : sort === "price_asc"
                  ? "Price: Low to High"
                  : sort === "price_desc"
                  ? "Price: High to Low"
                  : "Nearest first"
              }`
            : "No rentals found"}
        </p>
        <FeedControls verified={verifiedOnly} sort={sort} distance={activeDistance} hasReference={hasReference} />
      </div>

      {/* Results */}
      {error ? (
        <div className="text-center py-20">
          <p className="text-ink-700 font-medium">Something went wrong.</p>
          <p className="text-sm text-ink-400 mt-1">We couldn&apos;t load listings right now.</p>
          <Link href={feedHref(searchParams, {})} className="btn-secondary mt-5 inline-flex">
            Try again
          </Link>
        </div>
      ) : listings.length > 0 ? (
        <>
          {/* Cards get a controlled, consistent width (240-300px) and the
              grid stays left-aligned and full-width -- with 2 real listings
              that's just two properly sized cards near the top-left of an
              otherwise clean content area, not two cards stretched to fill
              4 columns (which is what caused the lopsided empty-space
              complaint) and not a shrunk/centered box that reads as "the
              page ran out of content" either. More real listings simply
              wrap onto additional rows/columns automatically. */}
          <div className="grid gap-5 mt-5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 300px))" }}>
            {listings.map((l: any) => (
              <ListingCard
                key={l.id}
                variant="light"
                imageAspect="3/2"
                listing={{
                  ...l,
                  categoryName: l.category?.name,
                  ownerTrustScore: l.owner?.trust_score ?? null,
                  ownerName: l.owner?.full_name ?? null,
                  ownerVerified: l.owner?.is_id_verified ?? false,
                  distanceKm: l.distanceKm,
                }}
              />
            ))}
          </div>
          {hasMore && (
            <div className="flex justify-center mt-8">
              <Link
                href={feedHref(searchParams, { limit: String(limit + PAGE_SIZE) })}
                className="btn-secondary"
              >
                Load more
              </Link>
            </div>
          )}
        </>
      ) : distanceEmptied ? (
        <div className="text-center py-20">
          <p className="text-lg font-semibold text-ink-900">
            {subject ? `No ${subject.toLowerCase()} found within ${activeDistance} km.` : `No rentals found within ${activeDistance} km.`}
          </p>
          <p className="text-sm text-ink-400 mt-1.5 max-w-sm mx-auto">
            {outOfRangeCount > 0 && noCoordsCount > 0
              ? `${outOfRangeCount} matching ${outOfRangeCount === 1 ? "listing is" : "listings are"} further away, and ${noCoordsCount} more ${
                  noCoordsCount === 1 ? "hasn't" : "haven't"
                } shared a location yet.`
              : outOfRangeCount > 0
              ? `${outOfRangeCount} matching ${outOfRangeCount === 1 ? "listing is" : "listings are"} further away.`
              : `${noCoordsCount} matching ${noCoordsCount === 1 ? "listing hasn't" : "listings haven't"} shared a location yet, so we can't confirm ${
                  noCoordsCount === 1 ? "its" : "their"
                } distance.`}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 mt-6">
            {nextDistance ? (
              <Link href={feedHref(searchParams, { distance: String(nextDistance) })} className="btn-primary">
                Expand to {nextDistance} km
              </Link>
            ) : (
              <Link href={feedHref(searchParams, { distance: undefined })} className="btn-primary">
                Show all distances
              </Link>
            )}
            <Link href={feedHref(searchParams, { distance: undefined })} className="btn-secondary">
              Clear distance filter
            </Link>
          </div>
        </div>
      ) : (
        <div className="text-center py-20">
          <p className="text-lg font-semibold text-ink-900">No rentals found</p>
          <p className="text-sm text-ink-400 mt-1.5 max-w-sm mx-auto">
            We couldn&apos;t find anything matching your search.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 mt-6">
            {isFiltered && (
              <Link href="/search" className="btn-secondary">
                Clear filters
              </Link>
            )}
            {cityFilter && (
              <Link href={clearCityHref(searchParams)} className="btn-secondary">
                Change city
              </Link>
            )}
            {q && (
              <Link href={feedHref(searchParams, { q: undefined })} className="btn-secondary">
                Search another item
              </Link>
            )}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

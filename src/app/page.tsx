import { createClient } from "@/lib/supabase/server";
import ListingCard from "@/components/ListingCard";
import Reveal from "@/components/Reveal";
import JourneySteps from "@/components/JourneySteps";
import HomeHero from "@/components/HomeHero";
import { mergeCityLists } from "@/lib/cities";
import Link from "next/link";
import Image from "next/image";
import StarRating from "@/components/StarRating";
import {
  HandshakeIcon,
  ShieldCheckIcon,
  WalletIcon,
  StarIcon,
  ArrowRightIcon,
  BoltIcon,
  CameraIcon,
  TentIcon,
  ToolIcon,
  CouchIcon,
  CarIcon,
  PartyIcon,
  MoreGridIcon,
} from "@/components/icons";

export const dynamic = "force-dynamic";

interface SearchParams {
  q?: string;
  category?: string;
  city?: string;
}

// Real category names -> one of our own hand-drawn icons. Anything not in
// this map (a category added later, say) still renders -- it just falls
// back to the generic grid icon instead of breaking the section.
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

export default async function HomePage({ searchParams }: { searchParams: SearchParams }) {
  const supabase = createClient();

  const { data: categories } = await supabase.from("categories").select("*").order("id");

  // Trim once up front: whitespace-only q/city should behave like "not
  // provided" rather than running a search that can never match anything.
  const q = searchParams.q?.trim() || "";
  const cityFilter = searchParams.city?.trim() || "";

  let query = supabase
    .from("listings")
    .select(
      "id, title, price_amount, price_unit, city, area, category_id, photos:listing_photos(url), category:categories(name), owner:profiles(trust_score)"
    )
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(24);

  if (q) {
    // Match against both real, existing text columns -- title and
    // description -- rather than title alone.
    query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%`);
  }
  if (cityFilter) {
    query = query.ilike("city", `%${cityFilter}%`);
  }
  if (searchParams.category) {
    const cat = categories?.find((c) => c.slug === searchParams.category);
    if (cat) query = query.eq("category_id", cat.id);
  }

  const { data: listings, error } = await query;

  // City picker options: the curated Indian-cities list, plus any real
  // listing city not already on it (see src/lib/cities.ts for why).
  const { data: cityRows } = await supabase
    .from("listings")
    .select("city")
    .eq("status", "active");
  const cities = mergeCityLists((cityRows ?? []).map((r) => r.city).filter(Boolean));

  // Real reviews only, and only ones with an actual written comment -- a
  // starred-but-blank row makes a weak testimonial card, so it's left out
  // rather than padded with placeholder text.
  const { data: reviewRows } = await supabase
    .from("reviews")
    .select("id, rating, comment, reviewer:profiles!reviews_reviewer_id_fkey(full_name, city)")
    .not("comment", "is", null)
    .order("created_at", { ascending: false })
    .limit(6);
  const testimonials = (reviewRows ?? []).filter((r: any) => r.comment && r.comment.trim().length > 0);

  const isFiltered = Boolean(q || searchParams.category || cityFilter);

  return (
    <div>
      <HomeHero cities={cities} defaultCity={cityFilter} defaultQuery={q} />

      {/* Categories -- real DB categories, staggered icon-grid reveal */}
      <section className="mx-auto max-w-6xl px-4 py-14">
        <Reveal>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-ink-900">Browse by category</h2>
        </Reveal>
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-3 sm:gap-4 mt-6">
          <Reveal delay={0}>
            <Link
              href="/"
              className={`flex flex-col items-center gap-2 p-3 sm:p-4 rounded-2xl border transition-colors ${
                !searchParams.category
                  ? "border-brand-500 bg-brand-50 text-brand-600"
                  : "border-ink-100 bg-white text-ink-600 hover:border-ink-200"
              }`}
            >
              <MoreGridIcon className="w-6 h-6" />
              <span className="text-[11px] font-medium text-center leading-tight">All</span>
            </Link>
          </Reveal>
          {categories?.map((c, i) => {
            const Icon = CATEGORY_ICONS[c.name] ?? MoreGridIcon;
            const isActive = searchParams.category === c.slug;
            return (
              <Reveal key={c.id} delay={(i + 1) * 60}>
                <Link
                  href={`/?category=${c.slug}`}
                  className={`flex flex-col items-center gap-2 p-3 sm:p-4 rounded-2xl border transition-colors ${
                    isActive
                      ? "border-brand-500 bg-brand-50 text-brand-600"
                      : "border-ink-100 bg-white text-ink-600 hover:border-ink-200"
                  }`}
                >
                  <Icon className="w-6 h-6" />
                  <span className="text-[11px] font-medium text-center leading-tight">{c.name}</span>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* Popular rentals near you -- the ONE listings section on this page */}
      <section className="mx-auto max-w-6xl px-4 pb-6">
        <Reveal>
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-ink-900">
                {isFiltered ? "Results" : "Popular rentals near you"}
              </h2>
              {!isFiltered && (
                <p className="text-sm text-ink-400 mt-1">Fresh listings from owners in your community.</p>
              )}
            </div>
          </div>
        </Reveal>

        {error && <p className="text-red-600 text-sm mt-4">Couldn&apos;t load listings: {error.message}</p>}

        {listings && listings.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 mt-6">
            {listings.map((l: any, i: number) => (
              <Reveal key={l.id} delay={(i % 4) * 80}>
                <ListingCard
                  variant="light"
                  listing={{
                    ...l,
                    categoryName: l.category?.name,
                    ownerTrustScore: l.owner?.trust_score ?? null,
                  }}
                />
              </Reveal>
            ))}
          </div>
        ) : (
          <div className="text-center py-20 text-ink-400">
            <p>No listings yet{isFiltered ? " for that search" : ""}.</p>
            <Link href="/listings/new" className="btn-primary mt-4 inline-flex">
              Be the first to list an item
            </Link>
          </div>
        )}
      </section>

      {/* How it works -- sequential step activation + growing connecting line */}
      <section className="border-t border-ink-100 bg-ink-50/60 mt-10">
        <div className="mx-auto max-w-6xl px-4 py-16">
          <Reveal>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink-900">
              Renting shouldn&apos;t mean buying.
            </h2>
            <p className="text-ink-500 mt-2 max-w-xl">
              Three steps between you and the thing you need for a day, a week, or a weekend.
            </p>
          </Reveal>
          <JourneySteps
            steps={[
              {
                icon: <WalletIcon className="w-5 h-5" />,
                title: "Find it nearby",
                body: "Search by category or city and see real pricing up front — no back-and-forth to get a quote.",
              },
              {
                icon: <HandshakeIcon className="w-5 h-5" />,
                title: "Request & confirm",
                body: "Send a request, the owner accepts, and you both sign a lightweight rental agreement in the app.",
              },
              {
                icon: <ShieldCheckIcon className="w-5 h-5" />,
                title: "Coordinate & pick up",
                body: "Arrange payment and pickup directly with the owner, then handover is confirmed right in the app.",
              },
            ]}
          />
        </div>
      </section>

      {/* Renter promotion -- image entering from the left, copy from the right */}
      <section className="mx-auto max-w-6xl px-4 py-16 grid sm:grid-cols-2 gap-10 items-center">
        <Reveal variant="left">
          <div className="relative aspect-[4/3] rounded-3xl overflow-hidden bg-ink-100">
            <Image
              src="https://images.unsplash.com/photo-1523301343968-6a6ebf63c672?q=80&w=800&auto=format&fit=crop"
              alt="Someone picking up a rented item from a neighbor"
              fill
              sizes="(max-width: 640px) 100vw, 480px"
              className="object-cover"
            />
          </div>
        </Reveal>
        <Reveal variant="right" delay={100}>
          <span className="pill-badge inline-flex">FOR RENTERS</span>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink-900 mt-4">
            Why buy it if you&apos;ll use it once?
          </h2>
          <p className="text-ink-500 mt-3 max-w-md leading-relaxed">
            From a DSLR for one weekend shoot to a pressure washer for spring cleaning — rent it
            from someone nearby, at a fraction of the price, and hand it back when you&apos;re done.
          </p>
          <Link href="/" className="btn-primary mt-6 inline-flex items-center gap-2">
            Start browsing <ArrowRightIcon className="w-4 h-4" />
          </Link>
        </Reveal>
      </section>

      {/* Owner promotion -- mirrored, copy from the left, image from the right */}
      <section className="mx-auto max-w-6xl px-4 py-16 grid sm:grid-cols-2 gap-10 items-center">
        <Reveal variant="left" className="sm:order-2">
          <div className="relative aspect-[4/3] rounded-3xl overflow-hidden bg-ink-100">
            <Image
              src="https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=800&auto=format&fit=crop"
              alt="Equipment stored at home, ready to be listed for rent"
              fill
              sizes="(max-width: 640px) 100vw, 480px"
              className="object-cover"
            />
          </div>
        </Reveal>
        <Reveal variant="right" delay={100} className="sm:order-1">
          <span className="pill-badge inline-flex">FOR OWNERS</span>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink-900 mt-4">
            Turn what&apos;s sitting idle into income.
          </h2>
          <p className="text-ink-500 mt-3 max-w-md leading-relaxed">
            You set the price, the dates, and the deposit. Every rental is backed by a signed
            agreement before you hand anything over.
          </p>
          <Link href="/listings/new" className="btn-primary mt-6 inline-flex items-center gap-2">
            List your item <ArrowRightIcon className="w-4 h-4" />
          </Link>
        </Reveal>
      </section>

      {/* Trust & Safety -- calm, sequential icon activation */}
      <section className="border-t border-ink-100 bg-cream">
        <div className="mx-auto max-w-6xl px-4 py-16">
          <Reveal>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink-900">
              Built on trust, backed by security.
            </h2>
            <p className="text-ink-500 mt-2 max-w-xl">
              Every rental on Rentsify goes through the same protections, whether it&apos;s a ₹200 tool
              or a ₹20,000 camera.
            </p>
          </Reveal>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-8">
            {[
              { icon: ShieldCheckIcon, title: "Verified profiles", body: "ID verification badges let you see who you're renting with." },
              { icon: WalletIcon, title: "Direct, coordinated payment", body: "You arrange payment and any deposit directly with the other party — Rentsify never holds your money." },
              { icon: HandshakeIcon, title: "Signed agreements", body: "Every booking includes a lightweight rental agreement both sides accept." },
              { icon: StarIcon, title: "Real ratings", body: "Trust scores are built from real reviews after completed rentals." },
            ].map((item, i) => (
              <Reveal key={item.title} delay={i * 130}>
                <div className="bg-white rounded-2xl p-6 border border-ink-100 h-full">
                  <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
                    <item.icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-semibold text-ink-900 mt-4">{item.title}</h3>
                  <p className="text-sm text-ink-500 mt-1.5 leading-relaxed">{item.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials -- only real reviews with real written comments. If the
          data set is thin, the section stays honest rather than padded. */}
      {testimonials.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-16">
          <Reveal>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink-900">
              What the community is saying.
            </h2>
          </Reveal>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-8">
            {testimonials.map((r: any, i: number) => (
              <Reveal key={r.id} delay={i * 110}>
                <div className="card p-6 h-full flex flex-col">
                  <StarRating value={r.rating} readOnly />
                  <p className="text-sm text-ink-600 mt-3 leading-relaxed flex-1">&ldquo;{r.comment}&rdquo;</p>
                  <p className="text-xs font-semibold text-ink-900 mt-4">
                    {r.reviewer?.full_name ?? "Rentsify user"}
                    {r.reviewer?.city ? <span className="font-normal text-ink-400"> · {r.reviewer.city}</span> : null}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {/* Final CTA -- cinematic, mountain backdrop, sequential reveal */}
      <section className="relative mx-4 sm:mx-auto sm:max-w-6xl my-16 rounded-3xl overflow-hidden">
        <div className="absolute inset-0">
          <Image
            src="https://images.unsplash.com/photo-1454496522488-7a8e488e8606?q=80&w=1600&auto=format&fit=crop"
            alt=""
            fill
            sizes="100vw"
            className="object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-ink-950/90 via-ink-950/60 to-ink-950/20" />
        </div>
        <div className="relative px-6 sm:px-16 py-20 sm:py-28 text-center">
          <Reveal variant="none">
            <span className="pill-badge !bg-white/10 !text-white inline-flex">JOIN RENTSIFY</span>
          </Reveal>
          <Reveal delay={120}>
            <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-white mt-5 max-w-2xl mx-auto leading-tight">
              Your neighborhood already has what you need.
            </h2>
          </Reveal>
          <Reveal delay={240}>
            <p className="text-ink-200 mt-4 max-w-lg mx-auto">
              Join renters and owners building a more sharing-minded way to get things done.
            </p>
          </Reveal>
          <Reveal delay={360}>
            <div className="flex flex-wrap gap-3 justify-center mt-8">
              <Link href="/signup" className="btn-primary">
                Get started free
              </Link>
              <Link href="/listings/new" className="btn-primary !bg-white/10 !text-white hover:!bg-white/20">
                List an item
              </Link>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}

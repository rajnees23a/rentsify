"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { SearchIcon, ShieldCheckIcon, WalletIcon, HandshakeIcon } from "./icons";
import CitySelect from "./CitySelect";

// Hero for the marketing homepage. Handles its own subtle scroll parallax
// (transform/opacity only, rAF-throttled, disabled under
// prefers-reduced-motion) so the phone mockup and floating cards settle and
// then respond as the page scrolls, per the reference's "hero -> categories"
// continuity requirement.
//
// The search form is intentionally client-driven (router.push) rather than a
// plain GET form: that's what lets the city field be a real searchable
// combobox instead of a native <select>, and lets us trim whitespace and
// drop empty params before the URL is built. Submitting navigates to the
// marketplace feed (src/app/search/page.tsx), which is the single source of
// truth for search/results state -- it reads `q`/`city` from the URL on
// every render -- so refresh, back/forward and sharing the URL all work.
// `defaultCity`/`defaultQuery` below still let this same component hydrate
// from the URL when it's rendered on a page that already has search state
// (e.g. a direct link to the homepage with `?city=`), even though the
// homepage's own hero no longer receives results back on the same page.
export default function HomeHero({
  cities,
  defaultCity = "",
  defaultQuery = "",
}: {
  cities: string[];
  defaultCity?: string;
  defaultQuery?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [city, setCity] = useState(defaultCity);
  const [query, setQuery] = useState(defaultQuery);
  const visualRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    const q = query.trim();
    if (q) params.set("q", q);
    if (city) params.set("city", city);
    const qs = params.toString();
    // Search results live on the marketplace feed page, not the homepage
    // itself -- the homepage's job is discovery/trust, the feed's job is
    // browsing real inventory (see src/app/search/page.tsx).
    startTransition(() => router.push(qs ? `/search?${qs}` : "/search"));
  };

  useEffect(() => {
    // Trigger the initial entrance transition on the next tick.
    const t = requestAnimationFrame(() => setMounted(true));

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) return () => cancelAnimationFrame(t);

    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        const progress = Math.min(y / 500, 1); // 0 -> 1 over the first ~500px
        if (visualRef.current) {
          const scale = 1 - progress * 0.06;
          const translate = progress * 26;
          visualRef.current.style.transform = `translateY(${translate}px) scale(${scale})`;
          visualRef.current.style.opacity = `${1 - progress * 0.15}`;
        }
        ticking = false;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(t);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <section className="relative overflow-hidden bg-cream">
      <div className="mx-auto max-w-6xl px-4 pt-14 pb-24 grid lg:grid-cols-2 gap-12 items-center">
        {/* Copy + search */}
        <div>
          <div
            className={`transition-all duration-700 ease-out ${mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"}`}
          >
            <span className="pill-badge !bg-white !text-ink-600 border border-ink-100 inline-flex">
              <span className="w-1.5 h-1.5 rounded-full bg-brand-500 mr-2" />
              YOUR CITY · YOUR COMMUNITY
            </span>
          </div>

          <h1
            className={`text-4xl sm:text-5xl font-extrabold tracking-tight text-ink-900 leading-[1.08] mt-5 transition-all duration-700 ease-out delay-100 ${
              mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
            }`}
          >
            Rent what you need.
            <br />
            From people{" "}
            <span
              className={`text-brand-500 inline-block transition-all duration-700 ease-out delay-200 ${
                mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"
              }`}
            >
              nearby.
            </span>
          </h1>

          <p
            className={`text-ink-500 mt-5 max-w-md text-base sm:text-lg transition-all duration-700 ease-out delay-300 ${
              mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
            }`}
          >
            Everything from cameras and tools to camping gear and party equipment — available for
            rent in your city.
          </p>

          <form
            onSubmit={onSubmit}
            className={`relative z-20 mt-8 flex flex-col sm:flex-row gap-2 max-w-xl transition-all duration-700 ease-out delay-[400ms] ${
              mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
            }`}
          >
            <CitySelect
              id="hero-city"
              cities={cities}
              value={city}
              onChange={setCity}
              className="flex-1 min-w-[130px] sm:max-w-[160px]"
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search for anything…"
              aria-label="Search for anything"
              className="input flex-1 bg-white"
            />
            <button
              className="btn-primary !rounded-2xl sm:!rounded-full !px-5 shrink-0 disabled:opacity-70"
              aria-label="Search"
              disabled={isPending}
            >
              {isPending ? (
                <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
              ) : (
                <SearchIcon className="w-4 h-4" />
              )}
              <span className="sm:hidden">{isPending ? "Searching…" : "Search"}</span>
            </button>
          </form>

          <div
            className={`flex flex-wrap gap-x-6 gap-y-2 mt-7 transition-all duration-700 ease-out delay-500 ${
              mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
            }`}
          >
            {[
              { icon: ShieldCheckIcon, label: "Verified owners", sub: "Real people, real trust" },
              { icon: WalletIcon, label: "Safe & secure", sub: "Verified profiles, signed agreements" },
              { icon: HandshakeIcon, label: "Local & nearby", sub: "Save time and money" },
            ].map((t) => (
              <div key={t.label} className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-full bg-white border border-ink-100 flex items-center justify-center text-brand-500 shrink-0">
                  <t.icon className="w-4 h-4" />
                </span>
                <div className="leading-tight">
                  <p className="text-xs font-semibold text-ink-800">{t.label}</p>
                  <p className="text-[11px] text-ink-400">{t.sub}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Visual composition */}
        <div
          ref={visualRef}
          className={`relative h-[420px] sm:h-[480px] mx-auto w-full max-w-sm transition-opacity duration-1000 ease-out ${
            mounted ? "opacity-100" : "opacity-0"
          }`}
          style={{ transformOrigin: "top center" }}
        >
          {/* Phone frame with a mock of our own app UI (not a screenshot of a
              real device or a competitor's app) */}
          <div className="absolute left-1/2 top-4 -translate-x-1/2 w-[230px] sm:w-[260px] rounded-[2.25rem] border-[6px] border-ink-900 bg-white shadow-2xl overflow-hidden">
            <div className="h-6 bg-ink-900 flex items-center justify-center">
              <div className="w-16 h-1.5 rounded-full bg-ink-700" />
            </div>
            <div className="p-3">
              <div className="flex items-center gap-1.5 mb-3">
                <span className="w-5 h-5 rounded-lg bg-brand-500 flex items-center justify-center text-white text-[10px] font-bold">
                  S
                </span>
                <span className="text-[11px] font-bold text-ink-900">Rentsify</span>
                <SearchIcon className="w-3.5 h-3.5 text-ink-300 ml-auto" />
              </div>
              <div className="h-7 rounded-full bg-ink-50 mb-3" />
              <div className="flex gap-2 mb-3">
                {[CameraIconDot, BikeIconDot, ToolIconDot].map((C, i) => (
                  <div key={i} className="flex-1 aspect-square rounded-xl bg-ink-50 flex items-center justify-center text-ink-400">
                    <C />
                  </div>
                ))}
              </div>
              <p className="text-[10px] font-semibold text-ink-400 mb-1.5">TRENDING NEAR YOU</p>
              <div className="rounded-xl overflow-hidden bg-ink-100 relative h-28">
                <Image
                  src="https://images.unsplash.com/photo-1516035069371-29a1b244cc32?q=80&w=400&auto=format&fit=crop"
                  alt=""
                  fill
                  sizes="260px"
                  className="object-cover"
                />
                <span className="absolute bottom-1.5 left-1.5 bg-white/95 rounded-lg px-2 py-1">
                  <span className="block text-[9px] font-semibold text-ink-900">Canon R6 Mark II</span>
                  <span className="block text-[9px] text-brand-600 font-bold">₹500/day</span>
                </span>
              </div>
            </div>
          </div>

          {/* Floating polaroid-style cards */}
          <div className="absolute left-0 top-6 w-[92px] sm:w-[104px] bg-white p-1.5 pb-3 rounded-md shadow-xl -rotate-6">
            <div className="relative aspect-square rounded-sm overflow-hidden bg-ink-100">
              <Image
                src="https://images.unsplash.com/photo-1485965120184-e220f721d03e?q=80&w=200&auto=format&fit=crop"
                alt=""
                fill
                sizes="104px"
                className="object-cover"
              />
            </div>
          </div>
          <div className="absolute right-0 bottom-10 w-[100px] sm:w-[112px] bg-white p-1.5 pb-3 rounded-md shadow-xl rotate-6">
            <div className="relative aspect-square rounded-sm overflow-hidden bg-ink-100">
              <Image
                src="https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?q=80&w=200&auto=format&fit=crop"
                alt=""
                fill
                sizes="112px"
                className="object-cover"
              />
            </div>
          </div>

          {/* Hand-drawn style annotation -- font-hand only, never real UI copy */}
          <p className="hidden sm:block font-hand text-2xl text-ink-700 absolute -top-2 right-2 leading-tight rotate-3">
            Real people.
            <br />
            Real stuff.
            <br />
            Real savings.
          </p>
        </div>
      </div>
    </section>
  );
}

function CameraIconDot() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4">
      <rect x="3" y="7" width="18" height="12" rx="2" stroke="currentColor" strokeWidth={1.6} />
      <circle cx="12" cy="13" r="3" stroke="currentColor" strokeWidth={1.6} />
    </svg>
  );
}
function BikeIconDot() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4">
      <circle cx="6" cy="17" r="3" stroke="currentColor" strokeWidth={1.6} />
      <circle cx="18" cy="17" r="3" stroke="currentColor" strokeWidth={1.6} />
      <path d="M6 17 10 8h5l3 6" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" />
    </svg>
  );
}
function ToolIconDot() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4">
      <path d="M15 6a3 3 0 0 0-4 4L5 16l3 3 6-6a3 3 0 0 0 4-4l-2 2-2-.5-.5-2 2-2Z" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" />
    </svg>
  );
}

"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { SlidersIcon, ChevronDownIcon, CheckIcon, XIcon, MapPinIcon } from "./icons";
import { DISTANCE_OPTIONS } from "@/lib/geo";

// "Distance: Nearest" only appears once a reference point (a selected city
// or a live geolocation fix) actually exists to measure from -- see
// hasReference below and src/app/search/page.tsx, which resolves that
// reference and decides which listings even have coordinates to sort by.
const BASE_SORT_OPTIONS = [
  { value: "best", label: "Best match" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
  { value: "newest", label: "Newest" },
] as const;
const DISTANCE_SORT_OPTION = { value: "distance", label: "Distance: Nearest" } as const;

// Filters + Distance + Sort for the feed. Only exposes controls the current
// data can actually answer: "Verified owners" reads the real
// profiles.is_id_verified column. The distance selector and "Distance:
// Nearest" sort are real Haversine calculations against listings.latitude/
// longitude (see src/lib/geo.ts) -- but only once there's something to
// measure from, which is why both are disabled/hidden until `hasReference`
// is true (a city is selected or "Use my location" succeeded). Without a
// reference point a "within 5 km" claim would be meaningless, which is
// exactly the fake-distance behavior the brief rules out.
export default function FeedControls({
  verified,
  sort,
  distance,
  hasReference,
}: {
  verified: boolean;
  sort: string;
  distance: number | null;
  hasReference: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);

  const pushWith = (mutate: (p: URLSearchParams) => void) => {
    const params = new URLSearchParams(searchParams.toString());
    mutate(params);
    const qs = params.toString();
    router.push(qs ? `/search?${qs}` : "/search");
  };

  const toggleVerified = () => {
    pushWith((p) => (verified ? p.delete("verified") : p.set("verified", "1")));
  };

  const onSort = (value: string) => {
    pushWith((p) => (value === "best" ? p.delete("sort") : p.set("sort", value)));
  };

  const onDistance = (value: string) => {
    pushWith((p) => (value ? p.set("distance", value) : p.delete("distance")));
  };

  const sortOptions = hasReference ? [...BASE_SORT_OPTIONS, DISTANCE_SORT_OPTION] : BASE_SORT_OPTIONS;
  const activeCount = verified ? 1 : 0;

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <div className="relative">
        <select
          value={hasReference ? String(distance ?? "") : ""}
          onChange={(e) => onDistance(e.target.value)}
          disabled={!hasReference}
          aria-label="Filter by distance"
          title={hasReference ? undefined : "Select a city or use your location to filter by distance"}
          className="appearance-none btn-secondary !py-2 !pl-9 !pr-9 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <option value="">{hasReference ? "All distances" : "Distance (pick a city)"}</option>
          {DISTANCE_OPTIONS.map((km) => (
            <option key={km} value={km}>
              Within {km} km
            </option>
          ))}
        </select>
        <MapPinIcon className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-400 pointer-events-none" />
        <ChevronDownIcon className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-ink-400 pointer-events-none" />
      </div>

      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className={`btn-secondary !py-2 !px-4 inline-flex items-center gap-1.5 ${
            activeCount > 0 ? "!border-brand-300 !text-brand-600" : ""
          }`}
        >
          <SlidersIcon className="w-4 h-4" />
          Filters
          {activeCount > 0 && (
            <span className="w-4 h-4 rounded-full bg-brand-500 text-white text-[10px] font-bold flex items-center justify-center">
              {activeCount}
            </span>
          )}
        </button>

        {open && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <div className="absolute z-40 top-full left-0 mt-1.5 w-72 bg-white rounded-2xl border border-ink-100 shadow-xl p-4">
              <div className="flex items-center justify-between mb-3">
                <p className="text-sm font-semibold text-ink-900">Filters</p>
                <button type="button" onClick={() => setOpen(false)} aria-label="Close filters" className="text-ink-400 hover:text-ink-700">
                  <XIcon className="w-4 h-4" />
                </button>
              </div>
              <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer">
                <span className="text-sm text-ink-700">Verified owners only</span>
                <span
                  role="checkbox"
                  aria-checked={verified}
                  onClick={toggleVerified}
                  className={`w-9 h-5 rounded-full relative transition-colors shrink-0 ${
                    verified ? "bg-brand-500" : "bg-ink-100"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                      verified ? "translate-x-4" : "translate-x-0"
                    }`}
                  />
                </span>
              </label>
              <p className="text-xs text-ink-400 mt-2 leading-relaxed">
                Only show listings from owners who&apos;ve completed ID verification.
              </p>
            </div>
          </>
        )}
      </div>

      <div className="relative">
        <select
          value={sort}
          onChange={(e) => onSort(e.target.value)}
          aria-label="Sort results"
          className="appearance-none btn-secondary !py-2 !pl-4 !pr-9 cursor-pointer"
        >
          {sortOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDownIcon className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-ink-400 pointer-events-none" />
      </div>
    </div>
  );
}

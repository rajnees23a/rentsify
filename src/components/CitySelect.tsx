"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MapPinIcon, ChevronDownIcon, CheckIcon } from "./icons";

const ALL_CITIES_LABEL = "All cities";

type Props = {
  cities: string[];
  /** Currently selected city, or "" for "All cities". */
  value: string;
  onChange: (city: string) => void;
  className?: string;
  /** Extra classes for the inner input itself (not just the positioning
   *  wrapper) -- lets a caller that's embedding this inside its own
   *  bordered/shadowed card strip the input's own border/shadow so it
   *  blends in instead of nesting a box inside a box. */
  inputClassName?: string;
  id?: string;
};

// A searchable city combobox for the hero search bar -- same visual shape
// as the "input" it replaces (icon + pill + chevron), but backed by a real
// popover with type-to-filter, arrow-key navigation, Enter/Escape and
// click-outside, instead of a native <select>. Renders its own positioning
// wrapper, so the caller just drops it in and sizes it with `className`.
export default function CitySelect({ cities, value, onChange, className = "", inputClassName = "", id }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [ALL_CITIES_LABEL, ...cities];
    const matches = (name: string) => name.toLowerCase().includes(q);
    const result = cities.filter(matches);
    if (matches(ALL_CITIES_LABEL)) result.unshift(ALL_CITIES_LABEL);
    return result;
  }, [cities, query]);

  // Close on click-outside. Using this (rather than the input's onBlur)
  // means clicking an option doesn't get raced/cancelled by a blur event
  // firing first.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  // Keep the highlighted option scrolled into view during keyboard nav.
  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.children[highlight] as HTMLElement | undefined;
    el?.scrollIntoView({ block: "nearest" });
  }, [highlight, open]);

  const openMenu = () => {
    setOpen(true);
    setQuery("");
    setHighlight(0);
  };

  const commit = (city: string) => {
    onChange(city === ALL_CITIES_LABEL ? "" : city);
    setOpen(false);
    setQuery("");
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter")) {
      openMenu();
      e.preventDefault();
      return;
    }
    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, options.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (options[highlight]) commit(options[highlight]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      setQuery("");
      inputRef.current?.blur();
    }
  };

  const displayValue = open ? query : value || ALL_CITIES_LABEL;

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <MapPinIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400 pointer-events-none z-10" />
      <input
        ref={inputRef}
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={id ? `${id}-listbox` : undefined}
        aria-autocomplete="list"
        aria-label="Filter by city"
        className={`input appearance-none bg-white pl-9 pr-8 !py-3 w-full cursor-pointer ${inputClassName}`}
        placeholder={open ? value || ALL_CITIES_LABEL : undefined}
        value={displayValue}
        onFocus={openMenu}
        onClick={() => !open && openMenu()}
        onChange={(e) => {
          setQuery(e.target.value);
          setHighlight(0);
          if (!open) setOpen(true);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          // Tabbing to the next field (e.g. the search input) blurs this
          // input without a click, so click-outside's mousedown listener
          // never fires -- without this the menu is left open and orphaned,
          // and Escape no longer reaches it since focus has moved on. Delay
          // one tick so clicking an option (which preventDefaults its own
          // mousedown to dodge this same blur) still gets to commit first.
          window.setTimeout(() => {
            if (!rootRef.current?.contains(document.activeElement)) {
              setOpen(false);
              setQuery("");
            }
          }, 0);
        }}
        autoComplete="off"
      />
      <ChevronDownIcon
        className={`w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-ink-400 pointer-events-none transition-transform ${
          open ? "rotate-180" : ""
        }`}
      />

      {open && (
        <div
          ref={listRef}
          id={id ? `${id}-listbox` : undefined}
          role="listbox"
          className="absolute z-30 top-full left-0 right-0 mt-1.5 bg-white rounded-2xl border border-ink-100 shadow-xl p-1.5 max-h-64 overflow-y-auto"
        >
          {options.length === 0 ? (
            <p className="text-sm text-ink-400 px-3 py-2.5">No cities found.</p>
          ) : (
            options.map((city, i) => {
              const isSelected = (city === ALL_CITIES_LABEL && !value) || city === value;
              const isHighlighted = i === highlight;
              return (
                <div
                  key={city}
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setHighlight(i)}
                  onClick={() => commit(city)}
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm cursor-pointer ${
                    isHighlighted ? "bg-brand-50 text-brand-700" : "text-ink-700"
                  }`}
                >
                  <span className={city === ALL_CITIES_LABEL ? "font-medium" : ""}>{city}</span>
                  {isSelected && <CheckIcon className="w-4 h-4 text-brand-500 shrink-0" />}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

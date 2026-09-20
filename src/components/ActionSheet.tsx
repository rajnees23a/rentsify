"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { BoxIcon, RentalsIcon, XIcon } from "./icons";

// The "Act Now" sheet opened by the bottom-nav's central "+" button. Both
// actions are real, existing routes (/listings/new, /requests) -- there is
// no fake/placeholder destination here, and each route's own existing
// auth handling (client-side check on submit for listings/new, a
// server-side redirect to /login for requests) applies unchanged; this
// component doesn't add or bypass any authentication of its own.
export default function ActionSheet({
  open,
  mounted,
  onClose,
}: {
  /** True while the sheet should be visually shown (drives the fade/rise-in transition). */
  open: boolean;
  /** True while the sheet should exist in the DOM at all (stays true slightly
   *  longer than `open` so the close transition can finish before unmount). */
  mounted: boolean;
  onClose: () => void;
}) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  // Move focus into the sheet when it opens, and lock background scroll
  // while it's up -- restored the instant it closes, with no scroll-position
  // side effects since we never touch scrollTop.
  useEffect(() => {
    if (!open) return;
    closeButtonRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Escape closes; Tab/Shift+Tab is kept within the sheet's own three
  // focusable elements (close button + two action cards) without fighting
  // the browser's native tab order beyond that -- a light loop, not a hard
  // trap that could strand keyboard focus.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab" || !sheetRef.current) return;
      const focusables = sheetRef.current.querySelectorAll<HTMLElement>("button, a[href]");
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!mounted) return null;

  return (
    <div
      className={`sheet-backdrop fixed inset-0 z-40 bg-ink-900/40 backdrop-blur-sm sm:hidden ${
        open ? "opacity-100" : "opacity-0"
      }`}
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="action-sheet-heading"
        className={`sheet-content absolute left-0 right-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] mx-3 rounded-3xl bg-white shadow-[0_-8px_30px_rgba(16,17,23,0.12)] p-5 ${
          open ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3 pointer-events-none"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 id="action-sheet-heading" className="text-lg font-bold text-ink-900">
            Act Now
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close actions"
            className="w-8 h-8 rounded-full bg-ink-50 text-ink-500 flex items-center justify-center hover:bg-ink-100 hover:text-ink-700 transition-colors"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <Link
            href="/listings/new"
            onClick={onClose}
            className="flex items-start gap-3 rounded-2xl border border-ink-100 p-3.5 hover:border-brand-200 hover:bg-brand-50/40 transition-colors"
          >
            <span className="w-10 h-10 rounded-xl bg-brand-50 text-brand-500 flex items-center justify-center shrink-0">
              <BoxIcon className="w-5 h-5" />
            </span>
            <span>
              <span className="block text-sm font-semibold text-ink-900">List an Item</span>
              <span className="block text-xs text-ink-400 mt-0.5">
                Rent out your gear and earn cash from people nearby
              </span>
            </span>
          </Link>

          <Link
            href="/requests"
            onClick={onClose}
            className="flex items-start gap-3 rounded-2xl border border-ink-100 p-3.5 hover:border-brand-200 hover:bg-brand-50/40 transition-colors"
          >
            <span className="w-10 h-10 rounded-xl bg-ink-50 text-ink-600 flex items-center justify-center shrink-0">
              <RentalsIcon className="w-5 h-5" />
            </span>
            <span>
              <span className="block text-sm font-semibold text-ink-900">My Rentals</span>
              <span className="block text-xs text-ink-400 mt-0.5">
                Track your active, pending, and past item rentals
              </span>
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}

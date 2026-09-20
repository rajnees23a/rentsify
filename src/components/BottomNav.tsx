"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { HomeIcon, PlusCircleIcon, RentalsIcon, SearchIcon, UserIcon } from "./icons";
import ActionSheet from "./ActionSheet";

// Mobile app-shell bottom navigation. Visible to everyone on mobile viewport
// (sm:hidden) -- Home and Search are public marketplace pages, so hiding the
// whole bar for logged-out visitors would hide navigation to pages they can
// already use. The two auth-gated destinations (Rentals -> /requests,
// Profile) still point at their real routes either way: /requests already
// redirects a signed-out visitor to /login itself (existing server-side
// behavior, untouched here), and Profile falls back to /login when there's
// no signed-in user's own profile to link to -- same fallback the desktop
// Navbar uses. Nothing here invents a new auth flow.
//
// There is no global chat inbox in this app -- only per-request messaging
// inside an existing rental request thread (ChatWindow, rendered from
// /requests/[id]) -- so "Rentals" (which is also where that chat lives) is
// the closest real stand-in for the reference design's "Chat" tab, per the
// brief's "use the closest real supported navigation, do not create fake
// routes" instruction. Search is a real tab here (unlike the previous
// revision) since this brief's reference layout calls for it explicitly.
//
// The central "+" is deliberately NOT one of the four nav items: it never
// navigates on its own and never takes an "active" state. It toggles the
// "Act Now" action sheet (List an Item / My Rentals), both of which reuse
// real existing routes -- see ActionSheet.tsx.
export default function BottomNav() {
  const pathname = usePathname();
  const [userId, setUserId] = useState<string | null>(null);
  const supabase = createClient();

  // sheetOpen drives the visible (opacity/transform) state; sheetMounted
  // keeps the sheet in the DOM ~220ms after close so the fade/rise-out
  // transition can finish instead of the content vanishing instantly.
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMounted, setSheetMounted] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user?.id ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  const openSheet = () => {
    clearTimeout(closeTimer.current);
    setSheetMounted(true);
    // Mount first, then flip to the open/visible state on the next frame so
    // the CSS transition actually has a starting state to animate from.
    requestAnimationFrame(() => setSheetOpen(true));
  };

  const closeSheet = () => {
    setSheetOpen(false);
    closeTimer.current = setTimeout(() => setSheetMounted(false), 240);
  };

  // Close on navigation -- covers a link inside the sheet being activated
  // via keyboard/assistive tech as well as any other route change while it
  // happens to be open.
  useEffect(() => {
    if (sheetOpen) closeSheet();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  const items = [
    { href: "/", label: "Home", icon: HomeIcon, match: (p: string) => p === "/" },
    { href: "/search", label: "Search", icon: SearchIcon, match: (p: string) => p.startsWith("/search") },
    { href: "/requests", label: "Rentals", icon: RentalsIcon, match: (p: string) => p.startsWith("/requests") },
    {
      href: userId ? `/profile/${userId}` : "/login",
      label: "Profile",
      icon: UserIcon,
      match: (p: string) => p.startsWith("/profile") || p === "/login",
    },
  ];
  const [home, search, rentals, profile] = items;

  return (
    <>
      <nav
        className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-ink-100 pb-[env(safe-area-inset-bottom)]"
        aria-label="App navigation"
      >
        <ul className="relative flex items-stretch justify-between px-1">
          {[home, search].map(({ href, label, icon: Icon, match }) => {
            const active = match(pathname);
            return (
              <li key={href} className="flex-1">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center justify-center gap-0.5 h-14 text-[11px] font-medium transition-colors ${
                    active ? "text-brand-600" : "text-ink-400 hover:text-ink-600"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span>{label}</span>
                </Link>
              </li>
            );
          })}

          {/* Spacer under the floating "+" -- keeps the two sides evenly
              split instead of the real nav items crowding toward center. */}
          <li className="flex-1" aria-hidden="true" />

          {[rentals, profile].map(({ href, label, icon: Icon, match }) => {
            const active = match(pathname);
            return (
              <li key={href} className="flex-1">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center justify-center gap-0.5 h-14 text-[11px] font-medium transition-colors ${
                    active ? "text-brand-600" : "text-ink-400 hover:text-ink-600"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span>{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>

        {/* PlusCircleIcon already draws its own filled circle + white plus
            (see icons.tsx) -- it IS the button's visual, so the <button>
            itself stays unstyled beyond position/size and a drop-shadow,
            rather than layering a second background circle behind it. */}
        <button
          type="button"
          onClick={() => (sheetOpen ? closeSheet() : openSheet())}
          aria-label={sheetOpen ? "Close actions" : "Open actions"}
          aria-expanded={sheetOpen}
          aria-haspopup="dialog"
          className="absolute left-1/2 -translate-x-1/2 -top-[22px] w-14 h-14 flex items-center justify-center active:scale-95 transition-transform drop-shadow-[0_8px_16px_rgba(250,90,21,0.45)]"
        >
          <PlusCircleIcon className="w-14 h-14 text-brand-500" />
        </button>
      </nav>

      <ActionSheet open={sheetOpen} mounted={sheetMounted} onClose={closeSheet} />
    </>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { User } from "@supabase/supabase-js";

export default function Navbar() {
  const [user, setUser] = useState<User | null>(null);
  const supabase = createClient();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data.user));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  const signOut = async () => {
    await supabase.auth.signOut();
    window.location.href = "/";
  };

  return (
    <div className="nav-shell">
      <header className="nav-pill">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight text-ink-900">
          <span className="w-8 h-8 rounded-xl bg-brand-500 flex items-center justify-center text-white text-base">
            R
          </span>
          Rentsify
        </Link>
        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/"
            className="text-sm font-medium text-ink-500 hover:text-ink-900 hidden sm:block px-3"
          >
            Browse
          </Link>
          {user ? (
            <>
              <Link href="/listings/new" className="btn-secondary hidden sm:inline-flex !py-2">
                List an item
              </Link>
              <Link
                href="/requests"
                className="text-sm font-medium text-ink-500 hover:text-ink-900 hidden sm:block px-2"
              >
                My rentals
              </Link>
              <Link
                href={`/profile/${user.id}`}
                className="text-sm font-medium text-ink-500 hover:text-ink-900 hidden sm:block px-2"
              >
                Profile
              </Link>
              <button onClick={signOut} className="btn-secondary !py-2">
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="btn-secondary !py-2">
                Log in
              </Link>
              <Link href="/signup" className="btn-primary !py-2">
                Sign up
              </Link>
            </>
          )}
        </div>
      </header>
    </div>
  );
}

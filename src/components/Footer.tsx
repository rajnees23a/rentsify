import Link from "next/link";

// Note on the design reference: the mockup's footer includes App Store /
// Google Play badges under a "Get the app" column, and social-media links.
// There's no mobile app and no real social accounts for this product yet,
// so both are omitted rather than linking to something that doesn't exist --
// the footer keeps the four columns that map to real destinations (About,
// How it works, Legal) plus the brand block.
export default function Footer() {
  return (
    <footer className="border-t border-ink-100 bg-white pt-14 pb-24 sm:pb-10 mt-16">
      <div className="mx-auto max-w-6xl px-4">
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-10 pb-10">
          <div className="lg:col-span-2">
            <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight text-ink-900">
              <span className="w-8 h-8 rounded-xl bg-brand-500 flex items-center justify-center text-white text-base">
                R
              </span>
              Rentsify
            </Link>
            <p className="text-sm text-ink-400 mt-3 max-w-xs leading-relaxed">
              The rental marketplace for everything you need — borrow from people nearby, or earn
              from what you already own.
            </p>
          </div>

          <div>
            <p className="text-sm font-semibold text-ink-900 mb-3">About</p>
            <ul className="space-y-2 text-sm text-ink-500">
              <li>
                <Link href="/" className="hover:text-ink-900">
                  Our story
                </Link>
              </li>
              <li>
                <Link href="/help" className="hover:text-ink-900">
                  Help Center
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-sm font-semibold text-ink-900 mb-3">How it works</p>
            <ul className="space-y-2 text-sm text-ink-500">
              <li>
                <Link href="/" className="hover:text-ink-900">
                  Browse rentals
                </Link>
              </li>
              <li>
                <Link href="/listings/new" className="hover:text-ink-900">
                  List an item
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-sm font-semibold text-ink-900 mb-3">Legal</p>
            <ul className="space-y-2 text-sm text-ink-500">
              <li>
                <Link href="/legal/terms" className="hover:text-ink-900">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link href="/legal/privacy" className="hover:text-ink-900">
                  Privacy Policy
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-ink-100 pt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-ink-400">
          <p>&copy; {new Date().getFullYear()} Rentsify. All rights reserved.</p>
          <p>Not affiliated with Rentic.</p>
        </div>
      </div>
    </footer>
  );
}

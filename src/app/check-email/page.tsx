import Link from "next/link";
import { getSafeNextPath } from "@/lib/safe-redirect";

export default function CheckEmailPage({
  searchParams,
}: {
  searchParams: { next?: string };
}) {
  // Carries a pending `next` destination (e.g. the listing they were trying
  // to book) through to the login page, so confirming and logging in still
  // ends up back where they started instead of the homepage.
  const returnTo = getSafeNextPath(searchParams.next);
  const loginHref = returnTo ? `/login?next=${encodeURIComponent(returnTo)}` : "/login";

  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold mb-2">Check your email</h1>
      <p className="text-neutral-500 text-sm">
        We&apos;ve sent you a confirmation link. Click it to activate your account, then log in.
      </p>
      <p className="text-neutral-400 text-xs mt-4">
        Already had an account with this email? Nothing changed — just log in with your existing
        password.
      </p>
      <Link href={loginHref} className="text-brand-700 font-medium text-sm mt-6 inline-block">
        Back to log in
      </Link>
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getSafeNextPath } from "@/lib/safe-redirect";
import { EyeIcon, EyeOffIcon } from "./icons";

type Mode = "login" | "signup";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Single card that renders both the login and signup screens and switches
// between them in place (no route change / full remount), so email + intent
// carry over smoothly. /login and /signup both render this component with a
// different `initialMode` for direct links, deep-linking and bookmarking;
// once mounted, switching modes updates the address bar via
// history.replaceState (not Next's router) specifically so React state
// (the fields already typed) survives the switch.
//
// SECURITY NOTE on the "wrong email vs wrong password" UX: Supabase's
// signInWithPassword() deliberately returns the exact same "Invalid login
// credentials" error whether the email doesn't exist or the password is
// wrong (this is intentional anti-enumeration behavior, not a bug -- verified
// against this project's live Auth Logs). That means we cannot safely or
// honestly tell the user "no account exists" -- doing so would sometimes be
// a lie, and reverse-engineering the true case would require a separate
// enumeration-capable endpoint, which we were explicitly told not to build.
// So on a failed login we show neutral copy that is true in both cases, with
// a one-click way to switch to Signup instead of forcing a page reload.
export default function AuthCard({ initialMode }: { initialMode: Mode }) {
  const router = useRouter();
  const supabase = createClient();
  const searchParams = useSearchParams();
  // Where to send the user after a successful login/signup, when they were
  // sent here from a protected action (e.g. booking) rather than arriving
  // directly. Validated so a crafted `next` value can never redirect
  // somewhere outside the app.
  const returnTo = getSafeNextPath(searchParams.get("next"));

  const [mode, setMode] = useState<Mode>(initialMode);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ text: string; showSignupCta?: boolean } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string; password?: string }>({});
  const [animKey, setAnimKey] = useState(0);

  const goTo = (next: Mode, opts: { keepPassword?: boolean } = {}) => {
    setMode(next);
    setFullName("");
    if (!opts.keepPassword) setPassword("");
    setFieldErrors({});
    setBanner(null);
    setAnimKey((k) => k + 1);
    // Update the visible URL without a Next.js navigation/remount, so the
    // in-progress fields and the animated transition survive the switch.
    // Carries the `?next=` param along (if there is one) -- switching from
    // Login to Signup mid-flow shouldn't drop where the user is headed
    // afterward.
    const qs = returnTo ? `?next=${encodeURIComponent(returnTo)}` : "";
    window.history.replaceState(null, "", (next === "login" ? "/login" : "/signup") + qs);
  };

  const validate = () => {
    const errs: typeof fieldErrors = {};
    if (mode === "signup" && !fullName.trim()) errs.name = "Enter your name.";
    if (!EMAIL_RE.test(email.trim())) errs.email = "Enter a valid email address.";
    if (mode === "signup" && password.length < 6) {
      errs.password = "Password must be at least 6 characters.";
    } else if (!password) {
      errs.password = "Enter your password.";
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const onLogin = async () => {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      if (/invalid login credentials/i.test(error.message)) {
        setBanner({
          text: "That email and password didn't match. If you don't have an account yet, you can create one instead.",
          showSignupCta: true,
        });
      } else if (/email not confirmed/i.test(error.message)) {
        setBanner({ text: "Please confirm your email first — check your inbox for the confirmation link." });
      } else {
        setBanner({ text: error.message });
      }
      setLoading(false);
      return;
    }
    router.push(returnTo ?? "/");
    router.refresh();
  };

  const onSignup = async () => {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: fullName.trim() },
        // Best-effort: if the confirmation link is opened in this same
        // browser, Supabase's client auto-detects the session from the
        // URL and this sends them to /login (which will itself carry
        // `next` on to the destination). A brand-new signup still requires
        // manual login after confirming either way, same as before.
        emailRedirectTo: `${window.location.origin}/login${
          returnTo ? `?next=${encodeURIComponent(returnTo)}` : ""
        }`,
      },
    });

    if (error) {
      // See signup/page.tsx history: Supabase returns a generic message for
      // ANY confirmation-email delivery failure without leaking the real
      // provider error to the client (that's only visible in Auth Logs).
      const isEmailDeliveryFailure = /confirmation email/i.test(error.message);
      setBanner({
        text: isEmailDeliveryFailure
          ? "We couldn't send a confirmation email right now, so your account wasn't created. This is usually temporary — please try again in a minute."
          : error.message,
      });
      setLoading(false);
      return;
    }

    // Supabase's documented signal for "this email is already registered and
    // confirmed": it returns 200 with a user object whose identities array is
    // empty, instead of an error (also verified live against this project).
    // Surfacing that on the SIGNUP form is standard, low-risk practice (unlike
    // on login) -- the user is actively telling us they think this is a new
    // account, so confirming it already exists doesn't expose anything they
    // didn't just assert themselves.
    if (data.user && data.user.identities && data.user.identities.length === 0) {
      setFieldErrors({ email: "This email is already registered. Sign in instead." });
      setLoading(false);
      return;
    }

    router.push(returnTo ? `/check-email?next=${encodeURIComponent(returnTo)}` : "/check-email");
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    if (!validate()) return;
    setLoading(true);
    if (mode === "login") await onLogin();
    else await onSignup();
  };

  const isLogin = mode === "login";

  return (
    <div className="mx-auto max-w-sm px-4 py-12 sm:py-20">
      <div key={animKey} className="authcard-fade card p-7 sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight text-ink-900">
          {isLogin ? "Welcome back" : "Join Rentsify"}
        </h1>
        <p className="text-ink-500 text-sm mt-1 mb-6">
          {isLogin ? "Log in to manage your rentals." : "Create an account to start renting."}
        </p>

        <form onSubmit={onSubmit} className="space-y-3.5" noValidate>
          {!isLogin && (
            <div>
              <input
                className="input"
                placeholder="Full name"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
              {fieldErrors.name && <p className="text-xs text-red-600 mt-1">{fieldErrors.name}</p>}
            </div>
          )}

          <div>
            <input
              type="email"
              className="input"
              placeholder="Email address"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            {fieldErrors.email && <p className="text-xs text-red-600 mt-1">{fieldErrors.email}</p>}
          </div>

          <div>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                className="input pr-11"
                placeholder={isLogin ? "Password" : "Create password"}
                autoComplete={isLogin ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink-600"
              >
                {showPassword ? <EyeOffIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
              </button>
            </div>
            {fieldErrors.password && <p className="text-xs text-red-600 mt-1">{fieldErrors.password}</p>}
          </div>

          {banner && (
            <div className="text-sm text-red-600 bg-red-50 rounded-xl px-3.5 py-2.5 leading-snug">
              <p>{banner.text}</p>
              {banner.showSignupCta && (
                <button
                  type="button"
                  onClick={() => goTo("signup", { keepPassword: true })}
                  className="font-semibold underline underline-offset-2 mt-1"
                >
                  Create an account
                </button>
              )}
            </div>
          )}

          <button className="btn-primary w-full !mt-5" disabled={loading}>
            {loading ? (isLogin ? "Signing in…" : "Creating account…") : isLogin ? "Sign In" : "Create Account"}
          </button>
        </form>

        {/* "Continue with Google" is intentionally omitted: Google OAuth is
            not enabled in this project's Supabase Auth Providers (checked
            live before writing this component). Wiring up a button here
            without a working provider behind it would be exactly the "fake
            feature" we were told to avoid. Re-add it once the provider is
            configured -- GoogleIcon already exists in ./icons for that. */}

        <p className="text-center text-sm text-ink-500 mt-6">
          {isLogin ? (
            <>
              Don&apos;t have an account?{" "}
              <button type="button" onClick={() => goTo("signup")} className="text-brand-700 font-semibold">
                Sign Up
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button type="button" onClick={() => goTo("login")} className="text-brand-700 font-semibold">
                Sign In
              </button>
            </>
          )}
        </p>
      </div>

      <p className="text-center text-xs text-ink-400 mt-5">
        By continuing, you agree to Rentsify&apos;s{" "}
        <Link href="/legal/terms" className="underline">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/legal/privacy" className="underline">
          Privacy Policy
        </Link>
        .
      </p>
    </div>
  );
}

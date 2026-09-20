// Server-side environment variable validation.
//
// Why this exists: every secret below is read with a `!` non-null assertion
// elsewhere in the codebase (Supabase service-role client). That's fine at
// compile time but at runtime, a missing env var silently becomes the
// string "undefined" or crashes deep inside a third-party SDK with a
// confusing error. This gives a single, clear failure point instead.
//
// SECURITY: never log/throw the actual value of a secret -- only its name.
// This file is imported from server-only code paths (route handlers, server
// components, lib/supabase/server.ts). Never import it from a "use client"
// file or anything that ends up in the browser bundle.
//
// Launch business model: Rentsify does not process rental payments, so
// there are deliberately no Razorpay/payment env vars required here. If a
// future phase reintroduces platform payments, its required env vars
// belong back in these lists -- not scattered as ad-hoc `process.env`
// reads elsewhere.

/** Reads a required server-side env var, throwing a clear (value-free) error if missing. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

/** Reads a required NEXT_PUBLIC_* var. Safe to call from client or server code. */
export function requirePublicEnv(name: `NEXT_PUBLIC_${string}`): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

// Every server-only secret the app depends on. Kept in one place so a
// missing-var audit (e.g. before a production deploy) means reading this
// list, not grepping the whole codebase for `process.env`.
export const REQUIRED_SERVER_ENV = ["SUPABASE_SERVICE_ROLE_KEY"] as const;

export const REQUIRED_PUBLIC_ENV = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_SITE_URL",
] as const;

/**
 * Checks every required var is present and returns the list of names that
 * are missing (empty array = fully configured). Never returns or logs
 * values. Intended for a boot-time check (see instrumentation.ts) and for
 * a manual "am I ready to deploy" check in CI/scripts.
 */
export function findMissingEnv(): string[] {
  const missing: string[] = [];
  for (const name of REQUIRED_SERVER_ENV) {
    if (!process.env[name]) missing.push(name);
  }
  for (const name of REQUIRED_PUBLIC_ENV) {
    if (!process.env[name]) missing.push(name);
  }
  return missing;
}

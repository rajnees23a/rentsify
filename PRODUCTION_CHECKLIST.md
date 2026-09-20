# Production checklist

Verified/done items are checked. Unchecked items are real, specific gaps —
each one says exactly who needs to do what.

## Git / CI

- [x] `main` + `develop` branch structure documented (DEVELOPMENT_WORKFLOW.md)
- [ ] `develop` branch created on GitHub (create from `main`, zero-diff)
- [ ] Branch protection on `main`: require PR before merging, require the CI status check to pass, block force-push, block deletion — **configure in GitHub repo Settings → Branches** (requires repo admin; a private repo on the free GitHub plan does support basic branch protection rules)
- [x] CI workflow added (`.github/workflows/ci.yml`): install → lint → typecheck → build, on every PR into `main`/`develop`
- [ ] CI has run at least once successfully on this repo (needs the `develop` branch + a PR to trigger it)

## Environment variables / secrets

- [x] `.gitignore` already excludes `.env`, `.env.local` — confirmed, no secret has ever been committed
- [x] Only `.env.example` (placeholder values) exists in the repo
- [x] No `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, or `RESEND_API_KEY` is read through any `NEXT_PUBLIC_*` name or otherwise reachable from client code (checked every `NEXT_PUBLIC_` usage in `src/`)
- [x] `src/lib/env.ts` added: every server secret now goes through `requireEnv()`, which fails with a clear error naming the missing variable (never its value) instead of a silent `undefined`
- [ ] Real Production values entered directly into Vercel's dashboard (Project → Settings → Environment Variables, scoped to "Production") — **only you can do this**, since the real keys don't exist in this session
- [ ] Separate Preview/Staging values entered in Vercel scoped to "Preview" (can point at the same dev Supabase project + Razorpay test keys for now, see "Supabase environments" below)

## Supabase database & migrations

- [x] All schema changes exist as files in `supabase/migrations/` (2 migrations) plus the base `supabase/schema.sql` — nothing is only "in the dashboard"
- [x] Reviewed `20260919_harden_security.sql`: removes client write access to `rental_requests`/`agreements` status fields, adds an exclusion constraint against overlapping confirmed bookings, tightens the reviews insert policy — all still in effect, not weakened
- [ ] **Supabase environments**: today there is one Supabase project for everything. Decide before going live:
  - Cheapest/simplest: keep one Supabase project, but stop using it for ad-hoc test signups once real users exist (this is what triggered the current rebrand's test-data cleanup)
  - Safer: a second, free-tier Supabase project for dev/staging, production kept clean — recommended once real payments start, low cost (Supabase's free tier covers a small staging project)
  - Supabase's native "branching" feature is a paid add-on — not necessary for a project this size; a second free project is simpler and cheaper
- [ ] Confirm Supabase backup/PITR availability for whichever plan the production project ends up on (the dashboard's Database → Backups page states this per-project — needs to be checked in your account, not assumed)

## Auth

- [x] No hardcoded `localhost` found anywhere in `src/` — confirmed by search, not assumed
- [x] Email confirmation / password-reset redirect URLs are built from `window.location.origin` at runtime (`AuthCard.tsx`), so they automatically become `https://rentsify.in/...` once deployed there — nothing to hardcode
- [ ] Once deployed, add the production URL (`https://rentsify.in`) to Supabase Auth → URL Configuration → Redirect URLs allow-list (Supabase blocks redirects to URLs not on that list)
- [ ] Resend domain verification for `rentsify.in` finishing (in progress — DNS was "Pending" as of this check; can take a few hours)

## Razorpay

- [x] Webhook signature check present and now uses a constant-time comparison (`timingSafeEqualHex`) instead of `!==`, closing a minor timing side-channel
- [x] Client-side payment-verify callback: same fix applied
- [x] Both currently use **test-mode** keys (per `.env.example` / existing setup) — confirmed nowhere in code is a live/test mode hardcoded, it's purely which key values are configured
- [ ] Switch to Razorpay **live** keys only in Vercel's Production environment scope, keep test keys in Preview/dev
- [ ] Register the production webhook URL (`https://rentsify.in/api/payments/webhook`) in the Razorpay dashboard once deployed, subscribed to `payment.captured`, and copy its (live) signing secret into `RAZORPAY_WEBHOOK_SECRET` in Vercel Production

## Security scan (repo-wide, this pass)

- [x] No `/api/dev/*` route exists — `src/app/api/dev/confirm-link` was found still present during the Vercel build (it had already been neutralized to return 410, so it was not an active security hole, but this checklist previously and incorrectly claimed it was removed). It was deleted on 2026-09-20 (`git rm -r src/app/api/dev`) and confirmed gone.
- [x] No `NODE_ENV === 'development'` bypass, mock-auth, fake-payment, or debug endpoint found anywhere in `src/`
- [x] No secret ever appears in a log/console statement or an error response (checked payment + auth routes)
- [x] No overly permissive CORS configuration present (no custom CORS headers set at all — Next.js default same-origin applies)

## Testing

- [ ] No automated tests exist yet (unit, integration, or E2E) — this is a real gap, not something this pass could "verify as done". First candidates, in order of risk: payment signature verification, booking-overlap constraint, review-authorship check, price-tampering on request creation (all have server-side logic already; they just aren't asserted by any test today)
- [ ] E2E environment, once tests exist, must point at a staging/dev Supabase project + Razorpay test mode — never production

## Monitoring

- [ ] No error-monitoring integration exists in the codebase today (no Sentry/LogRocket/etc. found). Recommended low-cost option once live: Vercel's own built-in function/error logs (free, already included) as a first step; add Sentry's free tier only if that turns out to be insufficient

## Deployment

- [ ] GitHub repo → Vercel: connect `rajnees23a/rentsify`, set Production branch = `main`, so `develop`/`feature`/`fix` branches automatically become Preview deployments and only `main` deploys to Production
- [ ] Point `rentsify.in` DNS at Vercel once the Vercel project exists (current DNS still has Namecheap's default parking records)

# Production checklist

Verified/done items are checked. Unchecked items are real, specific gaps —
each one says exactly who needs to do what.

## Git / CI

- [x] `main` + `develop` branch structure documented (DEVELOPMENT_WORKFLOW.md)
- [ ] `develop` branch created on GitHub (create from `main`, zero-diff)
- [ ] Branch protection on `main`: require PR before merging, require the CI status check to pass, block force-push, block deletion — **configure in GitHub repo Settings → Branches** (requires repo admin; a private repo on the free GitHub plan does support basic branch protection rules)
- [x] CI workflow added (`.github/workflows/ci.yml`): install → lint → typecheck → unit tests → build, on every PR into `main`/`develop`
- [ ] CI has run at least once successfully on this repo (needs the `develop` branch + a PR to trigger it)

## Environment variables / secrets

- [x] `.gitignore` already excludes `.env`, `.env.local` — confirmed, no secret has ever been committed
- [x] Only `.env.example` (placeholder values) exists in the repo
- [x] No `SUPABASE_SERVICE_ROLE_KEY` or `RESEND_API_KEY` is read through any `NEXT_PUBLIC_*` name or otherwise reachable from client code (checked every `NEXT_PUBLIC_` usage in `src/`)
- [x] `src/lib/env.ts` added: every server secret now goes through `requireEnv()`, which fails with a clear error naming the missing variable (never its value) instead of a silent `undefined`
- [ ] Real Production values entered directly into Vercel's dashboard (Project → Settings → Environment Variables, scoped to "Production") — **only you can do this**, since the real keys don't exist in this session
- [ ] Separate Preview/Staging values entered in Vercel scoped to "Preview" (can point at the same dev Supabase project for now, see "Supabase environments" below)

## Supabase database & migrations

- [x] All schema changes exist as files in `supabase/migrations/` plus the base `supabase/schema.sql` — nothing is only "in the dashboard"
- [x] Reviewed `20260919_harden_security.sql`: removes client write access to `rental_requests`/`agreements` status fields, adds an exclusion constraint against overlapping confirmed bookings, tightens the reviews insert policy — all still in effect, not weakened
- [x] Reviewed `20260920_remove_payment_architecture.sql`: removes the launch-time payment architecture (see "Payments" below) without touching the hardening from `20260919_harden_security.sql`
- [ ] **Supabase environments**: today there is one Supabase project for everything. Decide before going live:
  - Cheapest/simplest: keep one Supabase project, but stop using it for ad-hoc test signups once real users exist (this is what triggered the current rebrand's test-data cleanup)
  - Safer: a second, free-tier Supabase project for dev/staging, production kept clean
  - Supabase's native "branching" feature is a paid add-on — not necessary for a project this size; a second free project is simpler and cheaper
- [ ] Confirm Supabase backup/PITR availability for whichever plan the production project ends up on (the dashboard's Database → Backups page states this per-project — needs to be checked in your account, not assumed)

## Auth

- [x] No hardcoded `localhost` found anywhere in `src/` — confirmed by search, not assumed
- [x] Email confirmation / password-reset redirect URLs are built from `window.location.origin` at runtime (`AuthCard.tsx`), so they automatically become `https://rentsify.in/...` once deployed there — nothing to hardcode
- [ ] Once deployed, add the production URL (`https://rentsify.in`) to Supabase Auth → URL Configuration → Redirect URLs allow-list (Supabase blocks redirects to URLs not on that list)
- [ ] Resend domain verification for `rentsify.in` finishing (in progress — DNS was "Pending" as of this check; can take a few hours)

## Payments

Rentsify does **not** process rental payments at launch. The renter and
owner arrange payment, any security deposit, and pickup/delivery directly
between themselves once a request is accepted and both parties have signed
the digital agreement. Rentsify only displays the calculated rental amount
for reference and does not guarantee the private transaction.

- [x] All Razorpay-specific code, database structures, and environment
      variables have been removed from the launch flow (see
      `20260920_remove_payment_architecture.sql` and the corresponding
      code removal). The application no longer requires any payment-related
      environment variable to boot.
- [ ] If a future phase reintroduces platform payments, treat it as new
      work with its own audit, not a revival of the removed code — the
      state machine, database schema, and UI have all been simplified on
      the assumption that no payment step exists.

## Security scan (repo-wide, this pass)

- [x] No `/api/dev/*` route exists — `src/app/api/dev/confirm-link` was found still present during the Vercel build (it had already been neutralized to return 410, so it was not an active security hole, but this checklist previously and incorrectly claimed it was removed). It was deleted on 2026-09-20 (`git rm -r src/app/api/dev`) and confirmed gone.
- [x] No `NODE_ENV === 'development'` bypass, mock-auth, or debug endpoint found anywhere in `src/`
- [x] No secret ever appears in a log/console statement or an error response (checked auth and request routes)
- [x] No overly permissive CORS configuration present (no custom CORS headers set at all — Next.js default same-origin applies)

## Testing

- [x] Unit tests exist for the rental request state machine (`src/lib/requestStateMachine.test.ts`) and other pure logic (`haversineKm`/`nearestCity`, `getSafeNextPath`) — run with `npm test`, wired into CI
- [ ] No integration or E2E tests exist yet — this is a real gap, not something this pass could "verify as done". First candidates, in order of risk: unauthorized owner/renter actions, forged agreement signature, booking-overlap constraint, review-authorship check, price-tampering on request creation (all have server-side logic already; they just aren't asserted by an integration test today)
- [ ] E2E environment, once tests exist, must point at a staging/dev Supabase project — never production

## Monitoring

- [ ] No error-monitoring integration exists in the codebase today (no Sentry/LogRocket/etc. found). Recommended low-cost option once live: Vercel's own built-in function/error logs (free, already included) as a first step; add Sentry's free tier only if that turns out to be insufficient

## Deployment

- [ ] GitHub repo → Vercel: connect `rajnees23a/rentsify`, set Production branch = `main`, so `develop`/`feature`/`fix` branches automatically become Preview deployments and only `main` deploys to Production
- [ ] Point `rentsify.in` DNS at Vercel once the Vercel project exists (current DNS still has Namecheap's default parking records)

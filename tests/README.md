# Test strategy and environment safety (Phase 1)

This file exists because Phase 1 explicitly requires documenting test environment safety before writing anything that could touch real data — not after.

## Test layers, and where each one currently stands

| Layer | What it covers | Status |
|---|---|---|
| Unit (pure functions) | `canTransition`, `haversineKm`/`nearestCity`, `getSafeNextPath` | Done — see `src/lib/*.test.ts`, run with `npm test` |
| Integration (API routes + DB) | request creation, respond/activate/complete, agreements sign, overlap constraint, pricing trigger | Blocked — see "Why integration/E2E tests are blocked right now" below |
| E2E (real browser, full journeys) | Owner: signup → list item; Renter: signup → search → rent → sign agreement → review | Blocked — same reason, plus needs Playwright installed and a running dev server, neither of which this environment can currently provide (see "Execution environment" below) |
| Security regression (cross-user/spoofing) | listing ownership spoof, review identity spoof, chat access, price tampering, forged agreement signature | Partially done: the parts that are pure logic (state-machine transition table, full-matrix snapshot) are in the unit suite. The parts that need a real authenticated request against a real database (e.g. "can user B accept user A's request via a raw HTTP call") are blocked for the same reason as integration tests. |

Rentsify does not process rental payments at launch, so there is no
payment-related test surface (no Razorpay order/verify/webhook flow, no
"paid" state) to cover here.

## Why integration/E2E tests are blocked right now

There is currently only one Supabase project for this app (Rento, project ref `zwgrgwjiyafciexgunkg`), and it is now the project the live rentsify.in deployment's environment variables point at. There is no separate dev/staging/test Supabase project, and `.env.example` and the existing `PRODUCTION_CHECKLIST.md` both confirm this was already a known, documented gap before Phase 1.

Writing an integration or E2E test that creates real rows (users, listings, rental requests) against this project would mean either:

- running test data against what is now a production database, or
- polluting it with fixture accounts, fake listings, and rental requests that a real user could stumble into.

Phase 1's own rules say: "Do not run destructive automated tests against production." So rather than quietly working around that, this is the explicit blocker: a second, isolated Supabase project (free tier is enough) is a prerequisite for the integration/E2E/cross-user security test layers, not something Phase 1 can implement around. This was already flagged as a recommended step in `PRODUCTION_CHECKLIST.md` before Phase 1 started; Phase 1 confirms it's now a hard blocker for test coverage specifically, not just a "nice to have."

## Execution environment note

This assistant's sandboxed container cannot run `npm install` (the package registry is not reachable from it), so vitest/playwright cannot be executed from inside it. The unit test files in this repo are real, meaningful tests — not placeholders — but they need to be run on your machine (where `npm install` already works, per the existing local-build-loop workflow) to actually execute:

```bash
npm install
npm test
```

## What Phase 2 (or a follow-up to Phase 1) needs, in order

1. Create a second, free-tier Supabase project for dev/staging/tests. Point `.env.local` (never `.env`/Vercel Production) at it.
2. Run `supabase/schema.sql` and the files in `supabase/migrations/` against it, so it has the same shape (including the security-hardening and payment-removal migrations) as production.
3. Add Playwright (`npm install -D @playwright/test`), since the app is already a standard Next.js App Router project and Playwright is the straightforward choice for testing real browser flows against a running `next dev`/`next start` server — no unusual framework needed.
4. Write the two core E2E journeys (owner list-an-item, renter search-through-review) and the two-user cross-authorization suite against that isolated project.
5. Only then wire E2E into CI (unit tests are already wired in — see `.github/workflows/ci.yml`).

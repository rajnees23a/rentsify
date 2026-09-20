# Phase 1 report

Scope reminder (per the approved Phase 1 spec): B1 audit/fix, B2 webhook fix,
automated test infrastructure, E2E-journey protection, environment
separation verification, Supabase Site URL correction, dev/debug route
sweep, and regression protection. Explicitly **not** in scope this phase:
cancellation/refunds, UI redesign.

**Overall status: PARTIAL.** All code-level work is done and is believed
correct on static analysis, but a real, unresolved connectivity gap
(detailed in each section below) means several items **could not be
executed or verified live**, and **none of this phase's file changes have
reached your actual repository yet** — everything below exists only in
this assistant's sandboxed container until the device bridge reconnects
and the files are synced. This report does not claim "production ready."

---

## A. B1 — client-direct Supabase write audit (listings, chat, reviews)

**Status: PASS** (static analysis; live RLS text unconfirmed — see F).

Full detail in `docs/B1-CLIENT-WRITE-AUDIT.md`. Summary:

- **Listings insert**: SAFE. `owner_id = auth.uid()` in the RLS `with check`
  makes ownership unspoofable from the client, regardless of what the
  browser submits. No move to an API route needed for authorization.
  Separately, added `supabase/migrations/20260920_listing_price_constraints.sql`
  (DB-level `CHECK (price_amount > 0)` and `CHECK (deposit_amount >= 0)`) —
  a data-integrity fix, not an authorization fix; this closes the
  previously-flagged roadmap item B4 alongside the audit.
- **Chat messages**: SAFE. `sender_id = auth.uid()` plus a
  participant-membership `exists(...)` check on both the select and insert
  policies prevent sending-as-another-user and cross-conversation
  read/write. Confirmed Realtime's `postgres_changes` also respects the
  select policy, so a non-participant's subscription receives no rows.
  Chat's actual scope is documented honestly: one thread per rental
  request, text-only, no attachments/receipts/notifications — a real
  working feature, not a stub, but narrower than a full inbox.
- **Reviews**: SAFE, **conditional on a migration being live in
  production** — see section F, the single most important open item in
  this report. The base `schema.sql` policy alone has a real gap (no
  `reviewee_id <> reviewer_id` check, no pinning of reviewee to the actual
  counterparty — would allow self-review and reviewee spoofing).
  `supabase/migrations/20260919_harden_security.sql` already contains the
  fix (closes both holes). Duplicate reviews are separately blocked by a
  DB `unique(request_id, reviewer_id)` constraint regardless of RLS, and
  rating bounds are enforced by a DB `check (rating between 1 and 5)`.

**Conclusion:** none of the three tables needed to be moved behind an API
route — RLS already fully and correctly enforces identity/ownership for
all three, which is why no such rewrite was done, per the instruction not
to blindly replace every client write.

## B. B2 — Razorpay webhook state-machine bypass

**Status: PASS (code); NOT YET DEPLOYED — see K/L.**

`src/app/api/payments/webhook/route.ts` now:
1. Verifies the HMAC signature with the existing constant-time
   `timingSafeEqualHex()` (unchanged, already correct).
2. Wraps `JSON.parse` in try/catch, returning 400 on a malformed body
   instead of a 500.
3. Guards against a missing/malformed payment entity before use.
4. **Re-reads the request's current status from the database** rather
   than assuming it is still `agreement_signed`.
5. Runs that current status through the same `canTransition(from, "paid",
   "system")` function every other status-changing route uses (`respond`,
   `activate`, `complete`, `verify`) — no second, competing state system
   was introduced.
6. Only writes if `canTransition` says the transition is legal, using the
   same optimistic-concurrency guard pattern (`.eq("id", id).eq("status",
   currentStatus)`) as the rest of the app.

This means: a late webhook after cancellation/decline/completion is now a
silent, correct no-op instead of resurrecting the request to `paid`; a
duplicate webhook delivery is idempotent (re-applying `paid` to an
already-`paid` row is a no-op update); a webhook for one request can never
touch a different request, since the row is located by
`razorpay_order_id` → `payment.request_id`, not by any client-suppliable
ID. The `payments` row update itself was already naturally idempotent and
is unchanged.

**Not yet verified by an actual test run** — see C/K.

## C. Listing security status

**Status: PASS** (see A).

## D. Review security status

**Status: PASS, conditional on F.**

## E. Chat security status

**Status: PASS** (see A).

## F. Razorpay webhook status

**Status: PASS (code, see B); runtime behavior not yet exercised against
a real Razorpay test-mode event** because `npm install`/`npm test` have
never been run (blocked — see K). No live/production credentials were
used or referenced anywhere in this phase.

*(Note: item F was reserved in the original outline for "Supabase Site
URL" reporting, but that is covered under H below to keep this numbering
aligned with the audit's own live-verification callout. The single
highest-priority unresolved verification from this phase is:* confirm
`supabase/migrations/20260919_harden_security.sql`'s reviews policy is
actually applied to the live database, not just committed as a file.
This codebase has one demonstrated precedent for a file-vs-live
discrepancy (`/api/dev/confirm-link`, found still deployed despite an
earlier checklist claiming removal), so this is called out explicitly
rather than assumed. Exact SQL to run once the SQL editor (or a
psql/service-role connection) is reachable again:

```sql
select polname, pg_get_expr(polwithcheck, polrelid)
from pg_policy
where polrelid = 'reviews'::regclass and polcmd = 'a';
```

Expected result if the migration is live: the policy text should contain
`reviewee_id <> reviewer_id`. If it instead matches the base `schema.sql`
text with no such clause, the migration has not actually run against
production and needs to be applied before this item can move from
PARTIAL to PASS.)

## G. Automated tests created

**Status: PARTIAL.**

Created (Vitest, chosen because it's lightweight, ESM-native, and needs no
new infrastructure for pure-TypeScript logic — no unnecessary framework
introduced):
- `vitest.config.ts`, `package.json` updated with `test`/`test:watch`
  scripts and the `vitest` devDependency.
- `src/lib/requestStateMachine.test.ts` — full transition-matrix coverage
  of `canTransition`, including the exact B2 resurrection scenarios
  (`system` cannot move a `declined`/`cancelled`/`completed` request to
  `paid`) and a snapshot test enumerating every legal `(from, to, actor)`
  triple.
- `src/lib/env.test.ts` — `timingSafeEqualHex` correctness and
  never-throws behavior on malformed input.
- `src/lib/safe-redirect.test.ts` — open-redirect regression suite for
  `getSafeNextPath` (absolute URLs, protocol-relative URLs, embedded
  `://`, `javascript:` pseudo-protocol all rejected).
- `src/lib/geo.test.ts` — `haversineKm`/`nearestCity` correctness against
  known real-world distances.

**Not yet executed** — this sandboxed container cannot reach the npm
registry, so these tests are real and meaningful but **unverified to even
pass** until run on your machine (`npm install && npm test`).

## H. E2E tests created

**Status: BLOCKED — not created this phase.**

Documented in `tests/README.md` rather than faked: there is currently only
one Supabase project (`Rento`, ref `zwgrgwjiyafciexgunkg`), and it is the
project the live `rentsify.in` deployment's env vars point at. Writing
real E2E journeys (Owner: signup→list item; Renter: signup→search→rent→
pay→review) would mean creating real users/listings/payments against a
database that is now production, which directly violates "do not run
destructive automated tests against production." A second, isolated
Supabase project is a hard prerequisite, not something this phase can
implement around — `tests/README.md` lists the ordered steps for a
follow-up phase (new project → run schema + both migrations against it →
add Playwright → write the two journeys → wire into CI).

No production authentication bypass was created or considered, per the
explicit instruction against that.

## I. Security regression tests

**Status: PARTIAL.**

Pure-logic scenarios (state-machine resurrection, signature comparison,
open-redirect) are covered in the unit suite (G). Scenarios that require a
real authenticated HTTP request against a real database — e.g. "can user B
accept user A's request via a raw HTTP call", the two-user cross-
authorization suite, live price-tampering/forged-signature/duplicate-
review/overlapping-booking regression runs — are blocked for the same
reason as H (no isolated test database). These are documented, not
skipped silently, in `tests/README.md`.

## J. CI status

**Status: PASS for what's wired in; PARTIAL overall.**

`.github/workflows/ci.yml` now runs, in order, on every PR/push to
main/develop: install → lint → typecheck → **unit tests (`npm test`,
newly added)** → production build (placeholder env vars only, confirmed
no real secret is ever in CI). This was already green for
lint/typecheck/build before this phase (fixed across the prior session);
the new `npm test` step has not yet run in CI because these changes
haven't been pushed (see K). Integration/E2E are intentionally not wired
in yet, per H — CI will not silently pass on missing coverage it was never
told to check, but it also doesn't yet check the layers that remain
blocked.

## K. Supabase Site URL status

**Status: NOT DONE THIS SESSION — blocked.**

Both the Claude-in-Chrome browser connection and the device bridge to your
computer were disconnected for this entire phase (repeated reconnect
attempts failed, most recently just before writing this report). Per the
explicit instruction "do not claim this is fixed unless you actually
verify the setting," this is reported as not done, not as done. The
Site URL still needs to be changed from `http://localhost:3000` to
`https://rentsify.in` in Supabase Auth settings, and the redirect
allowlist needs to be confirmed to include both
`http://localhost:3000/*` and `https://rentsify.in/*` (redirect URLs were
added in an earlier, pre-Phase-1 session turn, but the Site URL itself and
the email-template `{{ .SiteURL }}` usage were never verified this phase).

## L. Redirect URL status

**Status: PARTIAL / carried over from before Phase 1**, not independently
re-verified this session due to the same connectivity block as K.

## M. Development-only route status

**Status: PASS.**

Re-searched the current working copy for `/api/dev`, `/api/debug`,
`/api/test`, mock-auth, fake-payment, dev-bypass, and admin-endpoint
patterns: none found. The only API routes present are
`agreements/[requestId]`, `payments/create-order`, `payments/verify`,
`payments/webhook`, `requests`, `requests/[requestId]`. The previously
discussed `/api/dev/confirm-link` route does not exist in this working
copy. Caveat: this was checked against the sandboxed copy, not a fresh
pull from your PC, since the device bridge was unavailable all session —
worth a quick independent `grep -r "api/dev\|api/debug" src/app/api` on
your machine as a final check once files are synced.

## N. Production secrets status

**Status: PASS.**

Confirmed (again, this session) that `ci.yml`'s build step uses only
placeholder values (`placeholder-anon-key`, `rzp_test_placeholder`, etc.)
— no real secret is ever present in CI. `.env.example` confirms only
test-mode Razorpay key placeholders and a single Supabase project
placeholder exist; no live payment credentials are referenced anywhere in
the codebase.

## O. Regression test results

**Status: NOT STARTED — blocked.**

The planned approach was to use the already-open `localhost:3000` dev
server tab to manually re-verify signup, login, homepage, search, listing
detail, rental request, accept/decline, agreement, payment, handover,
completion, and reviews all still work after this phase's changes. This
never started because the browser connection was down for the entire
phase. **This is a real gap**: none of this phase's code changes have been
regression-tested yet, live or automated, beyond static reading and the
(not-yet-executed) new unit tests.

## P. Remaining blockers

1. **Device bridge to your PC is disconnected** — blocks syncing every
   file in this phase to your actual repository, and blocks git
   commits (there is no git repository in this sandboxed container at
   all — commits can only happen on your machine).
2. **Browser (Claude-in-Chrome) is disconnected** — blocks the live
   Supabase SQL-editor query in F, the Site URL change in K, and all
   manual regression testing in O.
3. **No isolated test/staging Supabase project exists** — blocks
   integration tests, E2E tests, and the live cross-user security
   regression suite (H, I). This is a prerequisite for a follow-up
   phase, not something fixable within Phase 1's own constraints.
4. **New unit tests have never actually been executed** — `npm install`
   cannot run in this sandboxed container (no registry access), so
   `npm test` needs to be run on your machine before these tests can be
   trusted to pass.

## Q. Files changed this phase (all currently only in this container — none pushed yet)

- `src/app/api/payments/webhook/route.ts` — B2 fix (modified)
- `package.json` — added `test`/`test:watch` scripts + `vitest` devDependency (modified)
- `vitest.config.ts` (created)
- `src/lib/requestStateMachine.test.ts` (created)
- `src/lib/env.test.ts` (created)
- `src/lib/safe-redirect.test.ts` (created)
- `src/lib/geo.test.ts` (created)
- `tests/README.md` (created)
- `.github/workflows/ci.yml` — added unit-test step (modified)
- `docs/B1-CLIENT-WRITE-AUDIT.md` (created)
- `supabase/migrations/20260920_listing_price_constraints.sql` (created)
- `docs/PHASE-1-REPORT.md` — this file (created)

## R. Git commits created

**Status: NONE.** This sandboxed container has no git repository at all
(`git status` returns "not a git repository"). Every commit in this
project has always happened on your machine, on your pulled copy of the
repo. Nothing can be committed until the files above are synced to your
PC via the device bridge — which has been unreachable for this entire
phase.

---

## What "PASS" means here, precisely

Every PASS above is a **static-analysis** conclusion — reading the actual
RLS policy SQL, the actual client code, and the actual server code, and
reasoning through the specific spoofing/authorization scenarios asked
for. None of it has been exercised by a running test yet, and none of it
has reached your live database's actual current configuration (only its
committed migration files, which is exactly the gap section F calls out).
**This is not "production ready."** It is: the code is correct as read,
and here is precisely what still needs a live system to confirm.

## Next step

Once the device bridge and/or browser reconnect, in this order:
1. Run the SQL query in section F to close out the one live-verification
   gap in the B1 audit.
2. Sync all files in section Q to your PC via the device bridge.
3. On your machine: `npm install && npm test && npm run build`, then
   commit and push (this will also exercise the new CI `npm test` step
   for the first time).
4. Update the Supabase Site URL (K) and re-verify the redirect allowlist
   (L) directly in the Supabase dashboard.
5. Manually regression-test the flows in section O against the live app.

**Per your instruction: STOPPING HERE. Not starting Phase 2** (cancellation/
refund policy work, or any further phase) until you've reviewed this
report.

# Rentsify — Master Production Readiness Roadmap

Generated 2026-09-20 from direct inspection of the actual codebase (schema, migrations,
every API route, every state-changing component, every rental-lifecycle page, and a
repo-wide search for tests/TODOs/mocks). Nothing below is theoretical — every item cites
the file and behavior it's based on. Where something could not be confirmed from code
alone (e.g., an RLS policy's real-world behavior, a Supabase bucket's ACL), it is marked
**[VERIFY]** rather than assumed either way.

**Per your instruction: this is the audit only. No Phase 1 work has started. Review this,
tell me what to change, and approve before I touch any code.**

---

## A. MASTER ROADMAP (executive summary)

**What already works, for real (not just "has a UI"):**
- End-to-end rental lifecycle exists and is wired to a real, well-designed state machine
  (`requestStateMachine.ts`) enforced server-side on every transition.
- Pricing is server-computed via a DB trigger (`compute_request_pricing`) — the client
  cannot set its own price or deposit anywhere in the request/payment path.
- Double-booking is prevented at the **database** level via a Postgres exclusion
  constraint, not just app code.
- Payment verification (client callback) and the Razorpay webhook both do real HMAC
  signature verification with constant-time comparison.
- Ownership/IDOR checks are re-derived from the DB on every sensitive route (never
  trusted from the client) for requests, agreements, and payments.
- Optimistic-concurrency guards (`.eq("status", currentStatus)`) protect against two
  simultaneous actions on the same request racing each other.
- Search/location features are honestly scoped: distance filtering uses a real Haversine
  formula over a documented, hardcoded city-coordinate table (not fake precision), and
  the code has explicit comments rejecting "fake distance" and "fake feature" shortcuts
  throughout — this is a genuinely disciplined codebase in that respect.

**What is broken, missing, or unverified — grouped by theme:**
1. **Three flows bypass the API-route/service-role pattern entirely** and write straight
   from the client to Supabase, trusting RLS alone: listing creation, chat messages, and
   reviews. RLS policies for these were not inspected in this pass — this is the single
   biggest unresolved unknown in the whole audit (see B1).
2. **The payment webhook — the one path an attacker can actually call without a live
   session — does not use the state machine.** It force-sets `status: "paid"`
   unconditionally, unlike every other write path in the app (see B2).
3. **There is no cancellation or refund flow anywhere in the code.** Not partially built,
   not stubbed — absent. The state machine has no `cancelled` outbound business logic
   beyond the enum value existing conceptually in your brief; no route, no button, no
   policy (see B3).
4. **Zero automated tests.** Confirmed by repo-wide search — no `*.test.*`, `*.spec.*`,
   `e2e/**`, or `__tests__/**` exist anywhere.
5. **No notification system of any kind** — not even email. Every state transition
   (accepted, declined, paid, handover, completed) is silent; users must manually reload
   pages to discover anything happened.
6. **Server-side gaps in otherwise-good routes**: no positivity validation on listing
   price/deposit, no past-date rejection on request creation, no idempotency guard on
   repeated payment-order creation, no handling of `payment.failed` webhook events (a
   failed payment leaves a `payments` row stuck at `"created"` forever).
7. **E-signature integrity is weak by design** (already known/documented in code): a
   signer can type any name; nothing cross-checks it against their real profile name.
8. **No rate limiting or bot mitigation anywhere** — signup, login, and rental-request
   creation can all be spammed.

**Recommended order of attack** (detailed in the phase list at the end of this document):
verify the three RLS-dependent flows first (cheap to check, potentially the worst
findings if wrong) → fix the webhook state-machine gap → design and build
cancellation/refund (currently a genuine product-policy gap, not just code) → add the
payment-failure/idempotency hardening → stand up a minimal test suite around the money
and state-machine logic → build notifications → then UI/UX and polish passes.

---

## B. P0 BLOCKERS

These either represent a live security/data-integrity hole or a completely missing piece
of the core business flow that the app cannot be called "live-ready" without.

### B1. [VERIFY] RLS policies for client-direct writes (listings, chat, reviews)
- **Area:** Security / data integrity
- **Problem:** `listings/new/page.tsx`, `ChatWindow.tsx`, and `ReviewPanel.tsx` all write
  directly from the browser to Supabase (`supabase.from(...).insert(...)`) with no API
  route in between. Every other state-changing write in the app goes through a
  server route that re-derives identity and ownership from the DB. These three do not —
  they rely entirely on Postgres RLS policies that were not confirmed to exist or be
  correct in this pass (schema.sql's RLS section for these tables was read in an earlier
  audit pass but not re-verified against these specific bypass paths).
- **Current behavior:** Unknown until verified. If RLS is correct, this is fine
  architecturally (just inconsistent). If RLS is missing or loose, a user could:
  create a listing with `owner_id` set to someone else, post a chat message into another
  pair's rental thread, read another pair's chat via the Realtime subscription, or write
  a review for a rental they weren't part of.
- **Expected behavior:** RLS must enforce, at minimum: `listings.owner_id = auth.uid()`
  on insert; `messages.sender_id = auth.uid()` on insert AND `SELECT` restricted to the
  two participants of `request_id` (including for Realtime); `reviews` insert restricted
  to a participant of a `completed` request who hasn't already reviewed that
  counterparty for that request.
- **Business impact:** Identity/ownership spoofing, private-conversation leakage —
  reputational and legal exposure for a marketplace.
- **Technical impact:** None to fix if RLS already covers it (just needs a written test);
  a real migration if it doesn't.
- **Priority:** P0
- **Dependencies:** None — do this first, it's pure verification.
- **Recommended fix:** Read every RLS policy on `listings`, `messages`, `reviews` in
  `schema.sql`/migrations line by line against the three exact operations above; write
  it into this roadmap as CONFIRMED or BROKEN; if broken, patch via migration before
  anything else ships.
- **How it will be tested:** Two real test accounts (User A, User B) attempt each
  forbidden write via direct `curl`/Postman against the Supabase REST endpoint (not
  through the UI) with B's JWT, targeting A's listing/thread/rental — must be rejected.

### B2. Payment webhook bypasses the state machine
- **Area:** Payments / business state machine
- **Problem:** `src/app/api/payments/webhook/route.ts` sets `status: "paid"`
  unconditionally after signature verification, without calling `canTransition()` first
  — the only write path in the entire app that skips this check.
- **Current behavior:** A `payment.captured` webhook (which Razorpay can and does
  redeliver, and which fires from Razorpay's servers with no notion of your app's
  current state) will force a request back to `"paid"` even if it was since cancelled,
  refunded, or has otherwise legitimately moved to a different terminal state.
- **Expected behavior:** Same discipline as `verify/route.ts`: check
  `canTransition(currentStatus, "paid", "system")` before writing, and no-op (200, but
  log) if the transition isn't valid — matching the comment in `verify/route.ts` that
  the webhook is meant to be the idempotent source of truth, not a blind overwrite.
- **Business impact:** A refunded/cancelled rental could silently flip back to "paid"
  and "active," confusing both parties and potentially causing a double-fulfillment or
  a dispute where the owner believes they're owed a completed rental they already
  cancelled.
- **Technical impact:** Small, contained fix in one file.
- **Priority:** P0
- **Dependencies:** None.
- **Recommended fix:** Wrap the status update in the same `canTransition` +
  optimistic-concurrency (`.eq("status", currentStatus)`) pattern used everywhere else.
- **How it will be tested:** Unit test simulating a webhook delivery against a request
  already in `"cancelled"`/`"completed"` — assert no status change; integration test
  replaying the same webhook payload twice — assert idempotent result.

### B3. No cancellation or refund flow exists
- **Area:** Business logic — cancellation / refund / deposit
- **Problem:** Searched the full component and route inventory: there is no cancel
  button, no `/api/requests/[id]/cancel` route, and no refund logic anywhere. The
  `agreement.ts` PDF text promises "deposit refunded within 3 business days," but
  nothing in the code automates or even manually tracks a refund.
- **Current behavior:** Once a renter has paid, there is no way for either party to back
  out through the product. The only "cancel" available today is an inconsistent side
  effect of getting stuck (e.g., an owner declining before payment).
- **Expected behavior:** This is genuinely undefined, not just unbuilt — per your own
  brief, "Do NOT invent financial policies silently." Before writing code, the following
  product decisions need to be made explicitly by you:
  - Can a renter cancel after paying, and up to what point (before handover? before
    start date? never)?
  - Can an owner cancel after accepting/after payment, and what penalty (if any) applies
    to them?
  - Is a cancellation fee ever withheld from a refund?
  - Is the deposit refund automatic (via Razorpay refund API) or manual (owner confirms
    item condition first, then admin/owner triggers refund)?
  - What happens to a `payments` row and Razorpay order when a cancellation happens
    pre-payment vs. post-payment?
- **Business impact:** Currently the single largest gap between "the code runs" and "a
  real rental marketplace" — every real-world rental will eventually need this.
- **Technical impact:** New API route(s), new state-machine transitions from
  `accepted`/`agreement_signed`/`paid`/`active` → `cancelled`, Razorpay refund API
  integration, DB columns to track refund status/amount/reason.
- **Priority:** P0
- **Dependencies:** B2 (state machine hygiene) should land first so cancellation is
  built on a consistent foundation.
- **Recommended fix:** You decide the policy (see questions above); I then implement:
  state-machine transitions, an API route with the same re-read/authorize/optimistic-
  lock pattern as the rest of the app, and Razorpay refund integration if the policy
  calls for automated refunds.
- **How it will be tested:** Explicit scenarios per your finalized policy — e.g.,
  renter cancels before payment / after payment / after handover; owner cancels before
  handover; verify DB state, Razorpay order/refund state, and that the other party sees
  the correct resulting UI state.

### B4. Listing price/deposit accept invalid values
- **Area:** Listing creation / data integrity
- **Problem:** `listings/new/page.tsx` parses price/deposit with `parseFloat` and sends
  them straight to Supabase with no server-side (RLS/CHECK-constraint) validation
  confirmed for positivity or sanity range. The client's `min="0"` on the input is
  cosmetic and trivially bypassed.
- **Current behavior:** A negative, zero, or `NaN`-adjacent price could plausibly reach
  the `listings` table, and since `compute_request_pricing()` reads price straight from
  this row for every rental request, a bad listing value poisons every request against
  it (negative `total_amount` sent toward Razorpay order creation, for example).
- **Expected behavior:** A DB `CHECK` constraint (`price_amount > 0`,
  `deposit_amount >= 0`) is the correct fix — belt-and-suspenders with the client-side
  `min` attribute, not a replacement for it.
- **Business impact:** Corrupted listings could break the payment pipeline downstream in
  a way that's confusing to debug and could surface as a Razorpay order-creation
  failure at the worst possible moment (renter mid-checkout).
- **Technical impact:** One small migration.
- **Priority:** P0 (cheap fix, prevents a class of data corruption that cascades into
  payments)
- **Dependencies:** None.
- **Recommended fix:** Add `CHECK (price_amount > 0)` and
  `CHECK (deposit_amount >= 0)` constraints via migration.
- **How it will be tested:** Attempt to insert a listing with `price_amount = -5` via
  direct Supabase call — must be rejected by the DB, not just the UI.

---

## C. P1 CRITICAL ISSUES

### C1. Zero automated tests on money/state-machine logic
- **Area:** Testing
- **Current behavior:** Confirmed via repo-wide search — no test files exist at all.
- **Expected behavior:** At minimum, the payment signature verification, the
  booking-overlap exclusion constraint, the request state machine's transition table,
  and price-tampering resistance on request creation should be asserted by tests, not
  just "known to work because I read the code."
- **Business impact:** Every future change to these files (all of which involve real
  money) currently has zero regression protection.
- **Priority:** P1
- **Dependencies:** None — can start immediately and in parallel with other phases.
- **Recommended fix:** Stand up a minimal Vitest/Jest suite; start with pure-function
  unit tests (`canTransition`, `timingSafeEqualHex`, Haversine distance, `getSafeNextPath`
  open-redirect cases) since they need no DB, then integration tests against a real
  Supabase test project for the overlap constraint and pricing trigger.
- **How it will be tested:** CI runs the suite on every PR (workflow already exists per
  `PRODUCTION_CHECKLIST.md`; it just has nothing to run yet).

### C2. No notification system
- **Area:** Notifications
- **Current behavior:** Confirmed — no `notifications` table, no email/push triggers on
  any state change anywhere in `src/`.
- **Expected behavior:** At minimum: email on signup confirmation (already exists via
  Supabase Auth itself), rental request received (to owner), accepted/declined (to
  renter), agreement ready to sign / both signed, payment success/failure, handover
  confirmed, completion, and new chat message (if not actively viewing the thread).
- **Business impact:** Users have to manually poll every page to find out anything
  happened — this alone will make the marketplace feel broken/abandoned to real users
  even though the underlying logic works.
- **Priority:** P1
- **Dependencies:** None technically, but sequence after B1–B4 since those affect what
  events even exist to notify about (e.g., cancellation notifications depend on B3).
- **Recommended fix:** Resend is already integrated for auth email — extend it with
  transactional templates triggered from the existing API routes (the exact points
  where status changes already happen), rather than building a separate notifications
  table/queue for v1.
- **How it will be tested:** For each trigger point, perform the real action through the
  app and confirm a real email is received (using Resend test/sandbox mode in staging).

### C3. Payment-failure and idempotency gaps
- **Area:** Payments
- **Current behavior:** No handling for the Razorpay `payment.failed` webhook event — a
  failed payment leaves its `payments` row at `"created"` forever with no cleanup or
  user-visible resolution. `create-order/route.ts` has no idempotency guard, so repeated
  calls while a request is still `agreement_signed` create multiple Razorpay orders and
  multiple `payments` rows for the same request.
- **Expected behavior:** Handle `payment.failed` by marking the row failed and, if
  useful, allowing retry; make `create-order` idempotent per request (reuse or
  invalidate a prior "created" order for the same request before making a new one).
- **Business impact:** Orphaned payment rows accumulate; a user who retries a failed
  payment could end up with confusing duplicate orders.
- **Priority:** P1
- **Dependencies:** None.
- **Recommended fix:** Add the `payment.failed` case to the webhook handler; add a
  guard in `create-order` that checks for an existing non-terminal `payments` row for
  the request first.
- **How it will be tested:** Simulate a failed payment via Razorpay test mode; call
  create-order twice in a row for the same request and assert only one active order
  results.

### C4. Server-side date validation gap on request creation
- **Area:** Rental request creation
- **Current behavior:** `api/requests/route.ts` only checks `endDate >= startDate`; a
  past `startDate` is only blocked by the client form's `min` attribute, which is
  bypassable via direct API call.
- **Expected behavior:** Server rejects any `startDate` before today (in the
  listing's/user's relevant timezone).
- **Business impact:** Low on its own, but a booking with a past start date could create
  confusing downstream states (an "active" rental that was never actually going to
  happen).
- **Priority:** P1
- **Dependencies:** None.
- **Recommended fix:** Add the check alongside the existing date-order validation.
- **How it will be tested:** Direct API call with a past `startDate` — expect 400.

### C5. E-signature has no identity binding
- **Area:** Agreements
- **Current behavior:** `sign/route.ts` accepts any non-empty string as the signer's
  typed name — no cross-check against the authenticated user's actual profile name.
- **Expected behavior:** Either auto-fill and lock the name field to the user's verified
  profile name (simplest fix), or explicitly document this as an accepted limitation of
  a non-legal e-signature (already partially done in `agreement.ts`'s comments) and
  decide whether that's acceptable for launch.
- **Business impact:** Weakens the legal value of the agreement PDF — currently masked
  by the code already disclaiming it's not a certified e-signature, but worth an
  explicit decision rather than leaving it implicit.
- **Priority:** P1
- **Dependencies:** None.
- **Recommended fix:** Lock the field to profile `full_name` (read-only), removing the
  free-text option, unless you want to keep it editable for a specific reason.
- **How it will be tested:** Attempt to sign with a name different from the account's
  profile name — should either be rejected or the field shouldn't be editable at all.

### C6. [VERIFY] Agreement PDF stored with a public URL
- **Area:** Security — storage
- **Current behavior:** `sign/route.ts` uploads the signed PDF and stores its
  `getPublicUrl()` result, implying the `agreements` storage bucket is public. The PDF
  contains both parties' full legal names and rental terms.
- **Expected behavior:** This bucket should be private, with access brokered through the
  existing authenticated `GET /api/agreements/[requestId]` route (which already does the
  correct IDOR check) rather than a bare public URL that could leak via referrer
  headers, logs, or being shared.
- **Business impact:** PII exposure if the bucket is in fact public and a URL leaks.
- **Priority:** P1 (P0 if verification confirms the bucket is actually public and
  reachable without auth)
- **Dependencies:** None.
- **Recommended fix:** Confirm the bucket's public/private setting in the Supabase
  dashboard; if public, switch to a private bucket and serve via signed URLs or proxy
  through the existing authenticated route.
- **How it will be tested:** Attempt to fetch a known agreement's storage URL in an
  incognito/unauthenticated session — should fail once fixed.

### C7. No rate limiting or bot mitigation
- **Area:** Security
- **Current behavior:** No rate limiting found on signup, login, rental-request
  creation, or payment-order creation.
- **Expected behavior:** At minimum, basic rate limiting on auth endpoints
  (login/signup) and rental-request creation to prevent credential stuffing and spam.
- **Business impact:** Abuse/spam risk once the site is publicly reachable at
  `rentsify.in`.
- **Priority:** P1
- **Dependencies:** None.
- **Recommended fix:** Vercel/Supabase-level rate limiting (e.g., Upstash Ratelimit at
  the edge, or Supabase Auth's built-in rate limits — verify what's already active by
  default) rather than building a custom solution first.
- **How it will be tested:** Scripted repeated requests against login/signup — confirm
  throttling kicks in.

### C8. No file validation on listing photo uploads
- **Area:** Listing creation
- **Current behavior:** No MIME-type or size validation server-side; `accept="image/*"`
  is client-only and bypassable.
- **Expected behavior:** Server-side (or Supabase Storage policy-level) enforcement of
  allowed file types and a reasonable max size per photo.
- **Business impact:** Could allow arbitrary file uploads disguised as images, or
  oversized files degrading performance/cost.
- **Priority:** P1
- **Dependencies:** None.
- **Recommended fix:** Configure Supabase Storage bucket policies for allowed MIME types
  and max file size; validate again in the upload code path.
- **How it will be tested:** Attempt to upload a non-image file (e.g., renamed `.exe`)
  or an oversized file — should be rejected.

---

## D. P2 IMPORTANT ISSUES

- **D1.** Silent failure when a photo upload fails after listing creation succeeds
  (`listings/new/page.tsx`) — user gets no error, ends up with a listing missing photos.
  *Fix: surface the error and let the user retry the failed upload(s).*
- **D2.** No length cap on chat messages or review comments client-side (contrast with
  the 2000-char cap server-enforced on rental request messages). *Fix: add matching caps
  and enforce server/RLS-side too.*
- **D3.** No profanity/abuse filtering or flood protection on chat. *Fix: at minimum a
  send-rate limit per user per thread.*
- **D4.** Weak password policy (≥6 chars, no complexity requirement) on signup.
  *Fix: raise minimum length/complexity, matching current best practice.*
- **D5.** `supabase/client.ts` throws a raw runtime error if `NEXT_PUBLIC_SUPABASE_URL`/
  `ANON_KEY` are misconfigured, instead of the clear `requireEnv`-style error used
  elsewhere. *Fix: add an equivalent clear-error wrapper for public env vars.*
- **D6.** `payments/webhook/route.ts` has no `try/catch` around `JSON.parse(rawBody)` —
  a malformed body throws an unhandled 500 instead of a controlled 400.
- **D7.** No `Promise.all` batching on sequential photo uploads (perf only, not
  correctness).
- **D8.** `profile/[id]/page.tsx` does `select("*")` on `profiles` — should explicitly
  select only the public-safe columns to render, as a defense-in-depth habit even though
  nothing sensitive appears to currently leak into the rendered output. **[VERIFY]**
  exactly which columns exist on `profiles` and whether any are private.
- **D9.** Google OAuth is a known, documented gap (not wired up in Supabase) —
  acceptable to defer, but should be an explicit product decision rather than silently
  staying absent.

---

## E. P3 POLISH

- Mobile UX audit at 375/390/430px and desktop at 1280/1440/1920px has not been
  performed in this pass — deferred to Phase 15/16 per your recommended phase order.
- Loading/empty/error state audit across all critical flows not yet performed — deferred
  to Phase 17.
- SEO/analytics/monitoring: no error-monitoring integration exists (confirmed, matches
  `PRODUCTION_CHECKLIST.md`'s prior finding) — recommend Vercel's built-in logs first,
  Sentry free tier only if insufficient.
- Footer's App Store/Play Store badges should be checked for whether they're live links
  or dead placeholders (flagged by the audit agent, not yet independently confirmed).

---

## F. CURRENT OWNER FLOW (Signup → List Item)

1. **Signup** (`AuthCard.tsx` via `/signup`) — real Supabase Auth signup, no fake
   success. Enumeration correctly avoided on login, deliberately allowed on signup.
2. **Email confirmation** — real, via Supabase Auth + the `handle_new_user()` trigger
   fix that ensures the profile row survives confirmation-required signups.
3. **Login / session restore** — real, session-refresh handled in `middleware.ts`.
4. **List an Item** (`/listings/new`) — **works, but bypasses the API-route pattern**:
   writes straight to Supabase from the client for both the listing and its photos.
   Price/deposit have no server-side positivity validation (**B4**). No file-type/size
   validation on photos (**C8**). Silent failure if a photo upload fails after the
   listing itself is created (**D1**). RLS is the only thing standing between this and
   an ownership-spoofing bug — **not yet verified (B1)**.
5. **Listing visible / discoverable** — depends on `status = "active"`; search page
   (`/search`) reads real DB data, no fabricated listings.
6. **Owner receives a rental request** — real DB row via `/api/requests`, correctly
   price-computed server-side, correctly rejects self-renting and inactive listings.
7. **Owner accepts/declines** — real, correctly authorized and state-machine-guarded.
8. **Break point today:** once payment succeeds and the owner needs to cancel or handle
   a dispute, **there is no path** (**B3**) — the flow simply has no cancellation exit.

**Verdict:** The owner flow's happy path is real and mostly well-built. The break points
are the missing RLS verification on listing creation and the complete absence of
cancellation — not "the button doesn't work," but "the feature doesn't exist yet."

## G. CURRENT RENTER FLOW (Signup → Search → Rent)

1. **Signup/Login** — same as owner flow, real.
2. **City selection / "Use my location"** — real. Manual city selection persists and
   feeds search; geolocation triggers a real `nearestCity()` snap onto a documented,
   honestly-approximated city-coordinate table (not fake precision, not fake data).
3. **Search** (`/search`) — combines keyword/city/category/distance/sort against real
   DB data; explicit code comments reject "fake" empty-state dressing.
4. **Listing detail** — real data, owner/trust info shown, correctly hides the "request
   to rent" form from the listing's own owner (UI-level convenience; real enforcement is
   server-side).
5. **Rental request submission** — real, server-computed price, real overlap protection
   at the DB level (**verify B1's RLS doesn't matter here — this path IS an API route**,
   so this step is solid).
6. **Owner accepts** — real, race-safe.
7. **Agreement signing** — real transition logic and correct anti-forgery design (you
   can only ever sign your own slot), but the **typed name has no identity binding**
   (**C5**) and the **PDF may be stored at a public URL** (**C6**, unverified).
8. **Payment** — real Razorpay integration, server-computed amount, correct HMAC
   verification on both the client-callback and webhook paths. **Webhook doesn't respect
   the state machine** (**B2**) and **doesn't handle payment failure** (**C3**).
9. **Handover confirmation** — real, owner-only, race-safe.
10. **Completion** — real, either party, race-safe.
11. **Review** — **bypasses the API-route pattern**, writes directly to Supabase; RLS
    correctness for "only a participant of a completed request, once" is **unverified**
    (**B1**).
12. **Break point today:** same as the owner flow — no cancellation/refund exit exists
    anywhere in this journey once payment happens (**B3**). If a renter needs to cancel
    after paying, there is currently no product answer, not just no code.

**Verdict:** The renter flow's happy path is genuinely real and end-to-end functional
for the money and state-machine parts. The two biggest real risks are the unverified RLS
on reviews/chat and the total absence of a cancellation path.

---

## H. BUSINESS STATE MACHINE (as actually implemented, from `requestStateMachine.ts`)

```
pending
  → accepted        (actor: owner)
  → declined         (actor: owner)          [terminal]
  → cancelled        (actor: renter/owner — NO ROUTE ACTUALLY IMPLEMENTS THIS TODAY)

accepted
  → agreement_signed (actor: system, once both parties sign)
  → cancelled         (no route implements this today)

agreement_signed
  → paid              (actor: system, via payment verify/webhook)

paid
  → active            (actor: owner, handover confirmation)

active
  → completed         (actor: owner OR renter)          [terminal]

completed                                                [terminal]
declined                                                 [terminal]
cancelled                                                [terminal — but unreachable in practice, see B3]
```

Every transition above except the webhook's forced `→ paid` write (**B2**) is guarded by
`canTransition(from, to, actor)` plus an optimistic-concurrency DB write. `cancelled`
exists as a concept in the type system but **no code path ever produces it** — this is
the concrete evidence behind B3: it's not that cancellation is buggy, it's that it was
never wired to any trigger at all.

There is no explicit refund sub-state on `payments` or `rental_requests` — a refund, if
it ever happens today, would have to be done manually and outside the app entirely.

---

## I. TEST COVERAGE

**Current state: zero.** Confirmed by repo-wide search (`*.test.*`, `*.spec.*`,
`e2e/**`, `__tests__/**` — no matches). CI (`ci.yml`) runs lint/typecheck/build only;
there is no test step because there is nothing to run.

**Recommended first tests to write (in risk order), once you approve moving into
implementation:**
1. Unit: `canTransition()` — every valid and invalid transition pair, for every actor.
2. Unit: `timingSafeEqualHex()` — equal, unequal, mismatched-length, empty-buffer cases.
3. Integration: booking-overlap exclusion constraint — overlapping, adjacent,
   back-to-back, and cancelled-then-rebooked date ranges.
4. Integration: `compute_request_pricing()` trigger — confirm client-submitted price is
   always discarded in favor of the listing's real price.
5. Integration: payment webhook — signature validity, replay/duplicate delivery,
   delivery against a request in a terminal state (this test currently would demonstrate
   **B2** failing).
6. Security/E2E: the full two-user authorization-boundary matrix from your brief (User B
   cannot accept/edit/pay on behalf of User A's listing or request) — run against the
   real API, not just the UI.
7. E2E: the two full core journeys (Owner: signup→list; Renter: signup→search→rent→
   review) end-to-end against a staging Supabase project with Razorpay test mode.

---

## J. PRODUCTION READINESS SCORECARD

| Area                                   | Status                                                   |
|-----------------------------------------|-----------------------------------------------------------|
| Owner core journey (signup→list)        | INCOMPLETE — works, but B1/B4/C8 unresolved               |
| Renter core journey (signup→…→review)   | INCOMPLETE — works, but B1/C5/C6 unresolved, no cancel path |
| Payment pipeline                        | INCOMPLETE — real verification, but B2/C3 unresolved       |
| Double-booking prevention               | DONE — DB-level exclusion constraint confirmed             |
| Price/ownership tamper-resistance (requests) | DONE — server-computed, DB trigger confirmed          |
| Price/ownership tamper-resistance (listings) | BLOCKED — B1/B4 unverified/unfixed                    |
| Cancellation / refund / deposit         | BLOCKED — feature does not exist; needs your policy decisions |
| Notifications                           | INCOMPLETE — none exist                                    |
| Security — RLS on API-route flows       | DONE (re-derived server-side auth confirmed on every route) |
| Security — RLS on client-direct flows   | BLOCKED — B1 unverified                                     |
| Security — rate limiting                | INCOMPLETE — none found                                     |
| Automated tests                         | BLOCKED — zero exist                                        |
| Mobile / desktop UX audit               | NOT STARTED (deferred to Phase 15/16)                       |
| Production deployment (Vercel + domain) | IN PROGRESS — Vercel live, `rentsify.in` DNS propagating (background task) |
| CI                                       | PARTIAL — pipeline exists, no tests to run yet             |

**Overall: NOT production-ready.** The core money/state-machine engineering is
genuinely solid — better than a typical first pass — but three things stand between this
and "live-ready": (1) verifying the RLS-only flows aren't spoofable, (2) building
cancellation/refund (a real product-policy decision, not just code), and (3) closing the
webhook state-machine gap. Everything else in this document is real but lower-stakes.

---

## Recommended phase order for implementation (once you approve)

1. **Phase 0.5** — Verify B1 (RLS on listings/chat/reviews) and C6 (agreement bucket
   ACL). Pure verification, cheapest possible next step, resolves the two scariest
   "unknown" items.
2. **Phase 1** — Fix B2 (webhook state-machine gap) and B4 (price/deposit CHECK
   constraints). Small, contained, high-value.
3. **Phase 2** — Cancellation/refund design session with you (the open policy questions
   in B3), then implementation.
4. **Phase 3** — Payment hardening: C3 (failed-payment handling, idempotency), C4 (past
   date validation).
5. **Phase 4** — Minimal test suite per section I, wired into existing CI.
6. **Phase 5** — Notifications (C2).
7. **Phase 6** — Remaining P1/P2 hardening: C5 (signature identity), C7 (rate limiting),
   C8 (upload validation), D1–D9.
8. **Phase 7+** — Mobile/desktop UX audits, loading/error-state audit, SEO/monitoring,
   final production readiness re-check, per your original 20-phase outline.

**Waiting for your review and approval before starting Phase 0.5 or any code change.**

# B1 audit: direct client → Supabase writes (listings, chat, reviews)

Phase 1 asked for a detailed, per-table audit of the three places the app
writes directly from the browser to Supabase instead of through an API
route, answering: what table, what exact RLS policy, is identity enforced,
can user A write/act as user B, can ownership be spoofed, can
server-controlled fields be manipulated, is business logic being trusted
from the browser.

**Method:** read `supabase/schema.sql` (base policies) and
`supabase/migrations/20260919_harden_security.sql` (the security-hardening
migration that changes some of these policies) line by line, together with
the actual client code that performs each write. This is static analysis of
the *files* — see the "Needs live verification" section at the end for the
one thing that can't be confirmed from files alone.

---

## 1. Listing creation — `listings` table (client-direct write)

**Client code:** `src/app/listings/new/page.tsx` inserts directly via
`supabase.from("listings").insert(...)`.

**RLS policy (schema.sql:79-80), unchanged by the later migration:**
```sql
create policy "Owners can insert their own listings"
  on listings for insert with check (owner_id = auth.uid());
```

Answering the audit's specific questions:

- **What table is being written?** `listings`.
- **What exact RLS policy protects it?** The insert `with check` above.
- **Is the authenticated user's identity enforced?** Yes. `auth.uid()` is
  read server-side by Postgres from the request's verified JWT — it is not
  something the client can send a different value for. The check runs
  against the actual row being inserted.
- **Can user A write as user B?** No. Even if the client-side JS were
  modified (e.g. via devtools) to submit `owner_id: "<user-B-id>"`, the
  `with check` clause re-evaluates `owner_id = auth.uid()` using A's real
  session, and the insert is rejected. There is no path from the browser to
  set `owner_id` to anyone but the actual signed-in user.
- **Can ownership be spoofed?** No, for the reason above.
- **Can fields that should be server-controlled be manipulated?** Partially
  — this is a *different* issue than spoofing, already tracked separately
  as roadmap item **B4**: `price_amount` and `deposit_amount` have no `CHECK
  (... > 0)` constraint, so a client could insert a listing with a negative
  or zero price. This doesn't let anyone impersonate another user or take
  over another user's data — it's a data-integrity gap, not an
  authorization/IDOR gap. Fixed separately below (see "Fix applied").
- **Is business-critical logic trusted from the browser?** No identity or
  ownership logic is trusted from the browser — RLS is the actual
  enforcement point, not client code.

**Verdict: SAFE as a direct client write.** RLS fully and correctly
enforces that a listing's `owner_id` can only ever be the real authenticated
user. No move to an API route is needed for authorization purposes.

**Fix applied in this phase:** added a migration (see
`supabase/migrations/20260920_listing_price_constraints.sql`) adding
`CHECK (price_amount > 0)` and `CHECK (deposit_amount >= 0)` — this was
already flagged as roadmap item B4 and is a one-line, low-risk fix worth
doing alongside this audit rather than leaving a known gap open.

---

## 2. Chat messages — `messages` table (client-direct write)

**Client code:** `src/components/ChatWindow.tsx` inserts directly via
`supabase.from("messages").insert(...)` and subscribes to
`postgres_changes` for realtime updates, both unchanged by the migration.

**RLS policies (schema.sql:152-166), unchanged by the later migration:**
```sql
create policy "Participants can read messages on their requests"
  on messages for select using (
    exists (
      select 1 from rental_requests r
      where r.id = request_id and (r.renter_id = auth.uid() or r.owner_id = auth.uid())
    )
  );

create policy "Participants can send messages on their requests"
  on messages for insert with check (
    sender_id = auth.uid() and exists (
      select 1 from rental_requests r
      where r.id = request_id and (r.renter_id = auth.uid() or r.owner_id = auth.uid())
    )
  );
```

- **What table is being written?** `messages`.
- **What exact RLS policy protects it?** Both shown above (select + insert).
- **Is the authenticated user's identity enforced?** Yes — `sender_id =
  auth.uid()` in the insert check, same mechanism as listings above.
- **Can user A send a message as user B?** No. `sender_id` is forced to A's
  real UID regardless of what the client submits.
- **Can user A read or write into a conversation they're not part of?**
  No. Both the select and insert policies require the caller to be the
  `renter_id` or `owner_id` on the referenced `rental_requests` row. A
  third user (not a participant) gets zero rows back on select, and any
  insert attempt fails the `exists(...)` check.
- **Does this protection extend to the Realtime subscription used for live
  chat updates?** Yes — Supabase Realtime's `postgres_changes` evaluates
  the table's `SELECT` RLS policy for the subscribing connection's JWT
  before delivering a row. Since the select policy above is
  participant-scoped, a non-participant's realtime subscription to another
  pair's `request_id` receives no rows, matching the audit's specific
  concern about "possible private-chat leakage."
- **Is business-critical logic trusted from the browser?** No — identity
  and conversation-membership are both enforced by RLS, not client code.
  There is no message-length cap enforced server-side (client has none
  either) — a real but separate hardening item (already listed as roadmap
  D2), not an authorization gap.

**Verdict: SAFE as a direct client write.** No move to an API route needed
for authorization. (D2 — adding a length cap — remains a separate, lower
severity follow-up, not done in this phase per "don't introduce unrelated
features.")

**Is chat "fully implemented"?** Per the audit's instruction to document
rather than assume: `ChatWindow.tsx` supports one thread per
`rental_requests.id` (no separate inbox/thread list beyond a rental's own
page), text-only messages, no attachments, no read receipts, no
notification when a new message arrives. This is a real, working feature
for its scope — not a stub — but that scope is narrower than a full
messaging inbox.

---

## 3. Reviews — `reviews` table (client-direct write)

**Client code:** `src/components/ReviewPanel.tsx` inserts directly via
`supabase.from("reviews").insert(...)`.

**Base RLS policy (schema.sql:237-245) — THIS VERSION HAS A REAL GAP:**
```sql
create policy "Participants can leave a review on their completed request"
  on reviews for insert with check (
    reviewer_id = auth.uid() and exists (
      select 1 from rental_requests r
      where r.id = request_id
        and r.status = 'completed'
        and (r.renter_id = auth.uid() or r.owner_id = auth.uid())
    )
  );
```
As written, this only checks that the *reviewer* is a real participant of a
completed request — it never checks that `reviewee_id` is the *other*
participant. Taken alone, this version would allow:
- **Self-review**: `reviewer_id = A`, `reviewee_id = A`, on A's own
  completed request — passes, since nothing requires `reviewee_id <>
  reviewer_id`.
- **Third-party reviewee spoof**: `reviewee_id` set to any arbitrary
  profile ID, since the policy never ties it to the request at all.

**This gap is fixed by the later migration** (`20260919_harden_security.sql:95-109`):
```sql
drop policy if exists "Participants can leave a review on their completed request" on reviews;
create policy "Participants can leave a review on their completed request"
  on reviews for insert with check (
    reviewer_id = auth.uid()
    and reviewee_id <> reviewer_id
    and exists (
      select 1 from rental_requests r
      where r.id = request_id
        and r.status = 'completed'
        and (
          (r.renter_id = auth.uid() and r.owner_id = reviewee_id)
          or (r.owner_id = auth.uid() and r.renter_id = reviewee_id)
        )
    )
  );
```
This version closes both holes: `reviewee_id <> reviewer_id` blocks
self-review, and the `exists(...)` now pins `reviewee_id` to be *exactly*
the other participant on that specific request (renter reviewing owner, or
owner reviewing renter) — never an arbitrary third party.

Answering the remaining audit questions, assuming the migration above is
live (see "Needs live verification"):

- **Who is allowed to review?** Either participant (renter or owner) of a
  `completed` request, reviewing only the other participant.
- **Is rental completion required?** Yes — `r.status = 'completed'`.
- **Is duplicate review prevented?** Yes, at the DB level — `unique
  (request_id, reviewer_id)` in `schema.sql:229` — a second insert attempt
  for the same request/reviewer pair fails on the unique constraint
  regardless of RLS.
- **Can user A create a review pretending to be user B?** No —
  `reviewer_id = auth.uid()` in both versions of the policy.
- **Is the reviewee spoofable?** Not after the migration (see above). **Yes,
  in the base schema alone**, which is exactly why live verification
  matters here.
- **Are rating values validated?** Yes, at the DB level regardless of RLS —
  `rating int not null check (rating between 1 and 5)` in `schema.sql:226`.

**Verdict: SAFE, conditional on the security-hardening migration actually
being applied to the live database** (not just present as a file in the
repo — see below).

---

## Needs live verification (cannot be confirmed from files alone)

Every "SAFE" verdict above for rental-request-adjacent behavior — and
specifically the reviews fix — depends on
`supabase/migrations/20260919_harden_security.sql` having actually been
executed against the live Supabase project, not merely existing as a
committed file. This project has already had one confirmed case of a file
saying one thing while the deployed reality said another (the
`/api/dev/confirm-link` route, found still live in a build despite an
earlier checklist claiming it was removed) — so this isn't a hypothetical
concern, it's a demonstrated failure mode for this exact codebase.

**Action needed:** run this in the Supabase SQL editor against the
production project (`zwgrgwjiyafciexgunkg`) and confirm the reviews policy
text matches the hardened version above, not the base-schema version:

```sql
select polname, pg_get_expr(polwithcheck, polrelid)
from pg_policy
where polrelid = 'reviews'::regclass and polcmd = 'a';
```

This was queued to run via the Supabase SQL editor (already open in a
browser tab) but the browser/device connection dropped mid-session before
it could execute. This is the single most important open item from this
audit — it should be run before treating B1 as fully closed, and is called
out as such in the Phase 1 report rather than silently assumed.

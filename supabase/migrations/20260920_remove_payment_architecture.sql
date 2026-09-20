-- Removes the launch-time payment architecture per the finalized business
-- decision: Rentsify does not process rental payments at launch. Renter
-- and owner arrange payment (and any deposit) directly between themselves.
-- Razorpay is out of scope entirely and may be reconsidered as a separate
-- future phase.
--
-- This migration only touches payment-specific structures. It does NOT
-- edit or revert anything from 20260919_harden_security.sql or
-- 20260920_listing_price_constraints.sql -- those stay exactly as applied.
--
-- Safety notes:
-- 1. Any existing row already sitting in "paid" is moved to
--    "agreement_signed" first (both parties have signed; the owner still
--    needs to confirm handover) -- this happens BEFORE the status check
--    constraint is narrowed, so the ALTER TABLE below cannot fail on
--    pre-existing data.
-- 2. The exclusion constraint that prevents overlapping confirmed bookings
--    is recreated without "paid" in its status list -- "accepted",
--    "agreement_signed", and "active" already covered every date-locking
--    state that isn't payment-specific, so double-booking protection is
--    unchanged in practice.
-- 3. The `payments` table has exactly one inbound foreign key relationship
--    (payments.request_id -> rental_requests.id) and nothing references
--    payments in the other direction, so dropping it cannot orphan any
--    other table.

-- ========== 1. Migrate any existing "paid" rows before narrowing the check ==========

update rental_requests set status = 'agreement_signed' where status = 'paid';

-- ========== 2. Rebuild the overlapping-bookings exclusion constraint without "paid" ==========

alter table rental_requests
  drop constraint if exists no_overlapping_confirmed_bookings;
alter table rental_requests
  add constraint no_overlapping_confirmed_bookings
  exclude using gist (
    listing_id with =,
    daterange(start_date, end_date, '[]') with &&
  )
  where (status in ('accepted', 'agreement_signed', 'active'));

-- ========== 3. Narrow rental_requests.status to the launch state machine ==========
-- The system-generated name of the existing status check constraint is
-- assumed to be "rental_requests_status_check" (Postgres' default naming
-- convention), but that has not been verified against the live database
-- from this environment. Rather than rely on that assumption, look up
-- whichever check constraint currently applies to rental_requests.status
-- directly from Postgres' own catalog and drop it by its real name, so this
-- migration works even if the live constraint was ever named differently.

do $$
declare
  existing_constraint text;
begin
  select c.conname into existing_constraint
  from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  join pg_attribute a on a.attrelid = t.oid and a.attnum = any(c.conkey)
  where t.relname = 'rental_requests'
    and a.attname = 'status'
    and c.contype = 'c'
  limit 1;

  if existing_constraint is not null then
    execute format('alter table rental_requests drop constraint %I', existing_constraint);
  end if;
end $$;

alter table rental_requests
  add constraint rental_requests_status_check
  check (status in ('pending', 'accepted', 'declined', 'agreement_signed', 'active', 'completed', 'cancelled'));

-- ========== 4. Drop the payments table entirely ==========
-- No launch code path writes to or reads from this table any more
-- (src/app/api/payments/*, src/lib/razorpay.ts, and src/components/
-- PaymentPanel.tsx were removed in the same change that introduced this
-- migration). Its RLS policy is dropped along with the table.

drop table if exists payments;

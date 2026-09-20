-- Security hardening migration for Rentsify
-- Run this once in the Supabase SQL editor (or `supabase db push`).
--
-- What this does, and why:
-- 1. rental_requests: removes the ability for ANY client (renter or owner)
--    to write directly to this table's status/date/price fields. All status
--    changes now go through server API routes using the service-role key,
--    which enforce a valid-transition table server-side. Clients keep INSERT
--    (creating a request) but the price fields they submit are overwritten
--    by a trigger that recomputes them from the real listing price.
-- 2. agreements: removes direct client writes entirely. Only the existing
--    /api/agreements/[id]/sign route (service-role) may write signatures.
-- 3. A partial exclusion constraint prevents two overlapping CONFIRMED
--    bookings on the same listing, enforced atomically by Postgres itself
--    (safe under concurrent requests -- no app-level locking needed).
-- 4. reviews: tightens the insert check so a user can only review the OTHER
--    participant on their own completed request, never themselves.

create extension if not exists "btree_gist";

-- ========== RENTAL_REQUESTS ==========

-- Recompute total_amount/deposit_amount authoritatively from the listing on
-- every insert, regardless of what the client submitted. This is enforced
-- at the database level so it can't be bypassed even by a direct API call.
create or replace function compute_request_pricing() returns trigger as $$
declare
  l listings%rowtype;
  days int;
  units numeric;
begin
  select * into l from listings where id = new.listing_id;
  if l.id is null then
    raise exception 'Listing not found';
  end if;
  if l.status <> 'active' then
    raise exception 'Listing is not active';
  end if;
  if new.end_date < new.start_date then
    raise exception 'end_date must be on or after start_date';
  end if;

  days := greatest(1, (new.end_date - new.start_date) + 1);
  units := case l.price_unit
    when 'hour' then days * 24
    when 'day' then days
    when 'week' then ceil(days / 7.0)
    when 'month' then ceil(days / 30.0)
  end;

  new.total_amount := round(units * l.price_amount, 2);
  new.deposit_amount := coalesce(l.deposit_amount, 0);
  new.owner_id := l.owner_id; -- never trust client-supplied owner_id either

  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists trg_compute_request_pricing on rental_requests;
create trigger trg_compute_request_pricing
  before insert on rental_requests
  for each row execute function compute_request_pricing();

-- Prevent two overlapping CONFIRMED bookings on the same listing.
-- Only applies once a request is past "pending" (i.e. actually holding the
-- dates) -- multiple pending requests for the same dates are fine, since
-- only one can ever be accepted/paid without tripping this constraint.
alter table rental_requests
  drop constraint if exists no_overlapping_confirmed_bookings;
alter table rental_requests
  add constraint no_overlapping_confirmed_bookings
  exclude using gist (
    listing_id with =,
    daterange(start_date, end_date, '[]') with &&
  )
  where (status in ('accepted', 'agreement_signed', 'paid', 'active'));

-- Lock down direct client writes: drop the old permissive policy.
drop policy if exists "Participants can update requests" on rental_requests;
-- No replacement update policy is added for the authenticated/anon roles --
-- all status changes now go exclusively through server API routes using
-- the service-role client (which bypasses RLS by design). This is the
-- simplest way to guarantee "client can never set status/price" without
-- fragile column-level RLS tricks.

-- ========== AGREEMENTS ==========

drop policy if exists "Participants can create/update their agreement" on agreements;
-- Select-only for participants remains (defined in schema.sql). All writes
-- (insert/update) now happen exclusively via the service-role client inside
-- /api/agreements/[requestId]/sign, which already verifies who is signing.

-- ========== REVIEWS ==========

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

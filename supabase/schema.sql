-- Rentic-clone database schema (Supabase / Postgres)
-- Run this in the Supabase SQL editor (or via `supabase db push`).
--
-- Launch business model: Rentsify does not process rental payments. There
-- is deliberately no `payments` table and no "paid" status here -- see
-- supabase/migrations/20260920_remove_payment_architecture.sql for the
-- migration that removes these from an existing (pre-this-schema-version)
-- database. A fresh install using this file never creates them in the
-- first place.

create extension if not exists "pgcrypto";

-- ========== PROFILES ==========
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text,
  avatar_url text,
  city text,
  bio text,
  is_phone_verified boolean not null default false,
  is_id_verified boolean not null default false,
  trust_score numeric(4,2) not null default 0, -- 0-5 scale, recomputed on review insert
  created_at timestamptz not null default now()
);

alter table profiles enable row level security;

create policy "Profiles are publicly readable"
on profiles for select using (true);

create policy "Users can insert their own profile"
on profiles for insert with check (auth.uid() = id);

create policy "Users can update their own profile"
on profiles for update using (auth.uid() = id);

-- ========== CATEGORIES ==========
create table if not exists categories (
  id serial primary key,
  name text not null unique,
  slug text not null unique
);

insert into categories (name, slug) values
  ('Electronics', 'electronics'),
  ('Photography', 'photography'),
  ('Sports & Outdoors', 'sports'),
  ('Tools & Equipment', 'tools'),
  ('Furniture', 'furniture'),
  ('Vehicles', 'vehicles'),
  ('Party & Events', 'events'),
  ('Other', 'other')
on conflict (slug) do nothing;

-- ========== LISTINGS ==========
create table if not exists listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  category_id int not null references categories(id),
  title text not null,
  description text not null default '',
  price_amount numeric(10,2) not null,
  price_unit text not null default 'day' check (price_unit in ('hour','day','week','month')),
  deposit_amount numeric(10,2) not null default 0,
  city text not null,
  area text,
  latitude double precision,
  longitude double precision,
  delivery_available boolean not null default false,
  delivery_radius_km numeric(5,2),
  status text not null default 'active' check (status in ('active','paused','deleted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_listings_city on listings(city);
create index if not exists idx_listings_category on listings(category_id);
create index if not exists idx_listings_status on listings(status);

alter table listings enable row level security;

create policy "Active listings are publicly readable"
on listings for select using (status = 'active' or owner_id = auth.uid());

create policy "Owners can insert their own listings"
on listings for insert with check (owner_id = auth.uid());

create policy "Owners can update their own listings"
on listings for update using (owner_id = auth.uid());

create policy "Owners can delete their own listings"
on listings for delete using (owner_id = auth.uid());

-- ========== LISTING PHOTOS ==========
create table if not exists listing_photos (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings(id) on delete cascade,
  url text not null,
  sort_order int not null default 0
);

alter table listing_photos enable row level security;

create policy "Listing photos are publicly readable"
on listing_photos for select using (true);

create policy "Owners can manage photos of their listings"
on listing_photos for all using (
  exists (select 1 from listings l where l.id = listing_id and l.owner_id = auth.uid())
);

-- ========== RENTAL REQUESTS ==========
-- Launch lifecycle: pending -> accepted -> agreement_signed -> active ->
-- completed, with pending->declined/cancelled, accepted->cancelled, and
-- agreement_signed->cancelled as the alternative paths. No "paid" status --
-- see src/lib/requestStateMachine.ts, the single source of truth for which
-- transitions are legal and who may trigger them.
create table if not exists rental_requests (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings(id) on delete cascade,
  renter_id uuid not null references profiles(id) on delete cascade,
  owner_id uuid not null references profiles(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  total_amount numeric(10,2) not null,
  deposit_amount numeric(10,2) not null default 0,
  status text not null default 'pending'
    check (status in ('pending','accepted','declined','agreement_signed','active','completed','cancelled')),
  message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint valid_dates check (end_date >= start_date)
);

create index if not exists idx_requests_listing on rental_requests(listing_id);
create index if not exists idx_requests_renter on rental_requests(renter_id);
create index if not exists idx_requests_owner on rental_requests(owner_id);

alter table rental_requests enable row level security;

create policy "Participants can view their requests"
on rental_requests for select using (renter_id = auth.uid() or owner_id = auth.uid());

create policy "Renters can create requests"
on rental_requests for insert with check (renter_id = auth.uid());

-- No client-side update policy: all status/date/price changes go through
-- server API routes using the service-role client (see
-- supabase/migrations/20260919_harden_security.sql).

-- ========== MESSAGES ==========
create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references rental_requests(id) on delete cascade,
  sender_id uuid not null references profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_request on messages(request_id);

alter table messages enable row level security;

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

-- ========== AGREEMENTS ==========
-- A mandatory launch step -- see src/app/api/agreements/[requestId]/sign.
-- No client-side write policy: only that route (service-role client) may
-- insert/update, which is what prevents one party from forging the other's
-- signature (see supabase/migrations/20260919_harden_security.sql).
create table if not exists agreements (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references rental_requests(id) on delete cascade,
  pdf_url text,
  owner_signed_at timestamptz,
  owner_signed_name text,
  renter_signed_at timestamptz,
  renter_signed_name text,
  created_at timestamptz not null default now()
);

alter table agreements enable row level security;

create policy "Participants can view their agreement"
on agreements for select using (
  exists (
    select 1 from rental_requests r
    where r.id = request_id and (r.renter_id = auth.uid() or r.owner_id = auth.uid())
  )
);

-- ========== REVIEWS ==========
create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references rental_requests(id) on delete cascade,
  reviewer_id uuid not null references profiles(id) on delete cascade,
  reviewee_id uuid not null references profiles(id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  unique (request_id, reviewer_id)
);

alter table reviews enable row level security;

create policy "Reviews are publicly readable"
on reviews for select using (true);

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

-- Recompute the reviewee's trust_score after each new review
create or replace function recompute_trust_score() returns trigger as $$
begin
  update profiles
  set trust_score = coalesce((
    select round(avg(rating)::numeric, 2) from reviews where reviewee_id = new.reviewee_id
  ), 0)
  where id = new.reviewee_id;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists trg_recompute_trust_score on reviews;
create trigger trg_recompute_trust_score
after insert on reviews
for each row execute function recompute_trust_score();

-- ========== STORAGE ==========
-- Create a public bucket named "listing-photos" and an "avatars" bucket
-- from the Supabase dashboard (Storage -> New bucket -> Public).

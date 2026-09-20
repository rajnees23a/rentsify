# Rentsify — peer-to-peer rental marketplace

A web app for renting everyday items (cameras, tools, party gear, etc.) between
people nearby — listings, rental requests, in-app chat, digital agreements,
and payments. Built to the same *concept* as sites like Rentic, with its own
name, design and codebase — not a copy of anyone's UI or code.

Built API-first (Next.js Route Handlers) so a future mobile app can call the
same backend.

## Stack

- **Next.js 14** (App Router, TypeScript, Tailwind) — web frontend + API routes
- **Supabase** — Postgres database, auth, file storage, realtime chat
- **Razorpay** — payments (test mode by default)
- **pdf-lib** — generates the digital rental agreement PDF

## 1. Install dependencies

```bash
npm install
```

## 2. Set up Supabase

1. Create a free project at [supabase.com](https://supabase.com).
2. In the SQL Editor, run the contents of `supabase/schema.sql`. This creates
   every table, Row Level Security policy, and the trust-score trigger.
3. In **Storage**, create two **public** buckets: `listing-photos` and
   `agreements`.
4. In **Project Settings → API**, copy your Project URL, `anon` key, and
   `service_role` key.

## 3. Set up Razorpay

1. Sign up at [razorpay.com](https://razorpay.com) and grab your **test mode**
   API Key ID / Secret from **Settings → API Keys**.
2. Once you have a live domain, add a webhook at
   `https://yourdomain.com/api/payments/webhook` subscribed to the
   `payment.captured` event, and copy its signing secret.

## 4. Environment variables

Copy `.env.example` to `.env.local` and fill in the values from steps 2–3:

```bash
cp .env.example .env.local
```

## 5. Run it

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## How the core flow works

1. **Browse** — anyone can search/filter listings on the home page.
2. **List an item** — signed-in users post a listing with photos, price, city.
3. **Request to rent** — a renter picks dates on a listing and sends a request.
4. **Accept/decline** — the owner responds from `/requests/:id`.
5. **Digital agreement** — once accepted, both parties "sign" in-app (typed
   name + timestamp). This generates a PDF agreement. It's a lightweight,
   in-app e-signature — not a certified/legal digital signature (Aadhaar
   eSign, DSC). Swap in a licensed e-sign provider (e.g. Leegality, Digio) in
   `src/lib/agreement.ts` and the sign route before relying on it legally.
6. **Payment** — once both have signed, the renter pays via Razorpay Checkout.
7. **Complete & review** — the owner marks the rental completed once the item
   is returned; both sides can leave a star rating, which rolls up into a
   trust score on each profile.

## What's stubbed vs. production-ready

- **Payments**: wired to Razorpay's real API in test mode. Going live needs
  your verified business account and switching to live keys.
- **Digital signature**: functional but legally lightweight (see above).
- **ID/phone verification**: the `is_id_verified` / `is_phone_verified` fields
  exist on profiles but nothing sets them yet — hook up an OTP provider
  (e.g. MSG91, Twilio Verify) and/or a KYC provider to flip them.
- **Notifications**: none yet (no email/SMS on new requests or messages).
  Supabase Edge Functions + a transactional email provider (Resend, etc.)
  would be the natural next step.
- **Mobile app**: not built. Because everything here goes through
  `/api/*` route handlers and Supabase (which has its own mobile SDKs), a
  React Native or Flutter app can be built against the same backend without
  changing this code.

## Project structure

```
src/
  app/                 Pages and API routes (Next.js App Router)
    api/                 payments, agreements — server-only logic
    listings/            browse, post, view a listing
    requests/            rental request detail: chat, agreement, payment
    profile/[id]/        public profile + reviews
  components/          Reusable client components
  lib/                 Supabase clients, Razorpay helper, PDF generator
  types/               Shared TypeScript types
supabase/
  schema.sql           Full database schema + RLS policies
```

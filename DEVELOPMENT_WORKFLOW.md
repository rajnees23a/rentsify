# Development workflow

A simple, practical dev → staging → production flow for a small/solo project.
No untested code should reach production.

## Branches

| Branch | Purpose | Deploys to |
|---|---|---|
| `main` | Production. Only receives code via a reviewed PR from `develop` (or a `hotfix/*` in an emergency). No direct commits. | Vercel Production (`rentsify.in`) |
| `develop` | Staging / integration. Every finished feature merges here first. | Vercel Preview/Staging deployment |
| `feature/*` | One unit of new work, e.g. `feature/homepage-search`. Branches off `develop`, PRs back into `develop`. | Vercel Preview (per-PR URL) |
| `fix/*` | A normal bug fix, e.g. `fix/mobile-nav`. Same flow as `feature/*`. | Vercel Preview |
| `hotfix/*` | Urgent production fix, e.g. `hotfix/payment-verification`. Branches off `main`, PRs into `main`, then back-merged into `develop`. | Vercel Preview → Production |

```
feature/homepage-search ──PR──► develop ──CI──► (staging deploy) ──manual check──► PR ──► main ──► production
```

## Pull request rules

- `feature/*` / `fix/*` → PR → `develop`
- `develop` → PR → `main`
- Every PR runs `.github/workflows/ci.yml` (install → lint → typecheck → build). A red CI run blocks merge once branch protection is turned on (see below — this needs to be configured once in GitHub's repo settings; see PRODUCTION_CHECKLIST.md).

## Environment variables

Three separate sets of values for the same variable names — never share a value across environments:

| Variable | Client-safe? | Dev | Staging | Production |
|---|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public | dev Supabase project | staging Supabase project | production Supabase project |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | " | " | " |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** | " | " | " |
| `RAZORPAY_KEY_ID` / `NEXT_PUBLIC_RAZORPAY_KEY_ID` | ID is public, secret is not | Razorpay **test** mode | Razorpay **test** mode | Razorpay **live** mode |
| `RAZORPAY_KEY_SECRET` | **Server-only** | test secret | test secret | live secret |
| `RAZORPAY_WEBHOOK_SECRET` | **Server-only** | test webhook | test webhook | live webhook |
| `NEXT_PUBLIC_SITE_URL` | Public | `http://localhost:3000` | staging preview URL | `https://rentsify.in` |

Rule: nothing with a real secret ever goes in a `NEXT_PUBLIC_*` name (that prefix is inlined into the client JS bundle by Next.js). `src/lib/env.ts` centralizes which vars are required and throws a clear `Missing required environment variable: X` error — never the value — if one is absent, instead of a confusing failure deep inside the Supabase/Razorpay SDK.

Local secrets live in `.env.local`, which is git-ignored (verified in `.gitignore`). Staging and production secrets are configured directly in the Vercel dashboard, per-environment (Vercel supports separate values for Production vs. Preview) — never committed to git, never pasted into chat.

## Database (Supabase) migrations

Every schema change is a new file in `supabase/migrations/`, committed to git. Never hand-edit the schema directly in the Supabase dashboard's table editor for anything that should persist — that change won't exist anywhere outside that one project, and staging/production will silently drift apart.

Flow: write the migration → run it against your own dev Supabase project → open a PR (migration file included) → once merged to `develop`, run it against the staging Supabase project → verify → once merged to `main`, run it against the production Supabase project.

A migration that does `DROP COLUMN`, `DROP TABLE`, deletes data, or changes a constraint needs a second look before running it anywhere with real data — see PRODUCTION_CHECKLIST.md.

## Testing

There are currently **no automated tests** in this repository (no `*.test.*`, `*.spec.*`, or `e2e/` files exist — verified, not assumed). `ci.yml` therefore only runs lint + typecheck + build. When tests are added:

- **Unit/integration** — colocate as `*.test.ts` next to the code, or under `src/__tests__/`. Add a `"test": "vitest run"` (or Jest) script and a matching CI step.
- **E2E** — a `e2e/` directory with Playwright, pointed at a dedicated **staging/test** Supabase project and Razorpay **test** mode. Never point E2E at the production database.
- The security-relevant behaviors worth testing first (per the existing hardening migration and payment routes): price/amount tampering, unauthorized owner actions, forged payment signature, cross-user data access, overlapping bookings, duplicate reviews.

## Rollback

- **App code**: Vercel keeps every past deployment; use "Promote to Production" on the previous good deployment in the Vercel dashboard to roll back instantly. No CLI/token needed — it's a button in the dashboard.
- **Database**: migrations are not assumed to be automatically reversible. A destructive migration (drop column/table, delete rows) should ship with a manual "how to undo this" note in its own file/PR description, and ideally a fresh backup taken immediately before running it in production. Supabase's built-in backup/PITR availability depends on the project's plan — see PRODUCTION_CHECKLIST.md for what to verify.

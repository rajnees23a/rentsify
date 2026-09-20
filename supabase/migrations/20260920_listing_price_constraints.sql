-- B4 (data-integrity gap, tracked separately from B1's authorization audit):
-- listings.price_amount and listings.deposit_amount have no positivity
-- constraint, so a client-direct insert/update could set a negative or
-- zero price, or a negative deposit. This does NOT let anyone spoof
-- ownership or act as another user (RLS already fully prevents that --
-- see docs/B1-CLIENT-WRITE-AUDIT.md) -- it's a plain data-integrity gap on
-- fields the client is trusted to set for its own listing.
--
-- Fixed at the database level so it holds regardless of which code path
-- (client-direct insert, a future API route, an admin tool) writes the
-- row. Existing rows are left untouched by the ALTER; the CHECK only
-- applies to future inserts/updates. If any existing row already violates
-- it, the ALTER TABLE itself will fail loudly instead of silently
-- succeeding -- which is the correct, safe behavior here (better to see
-- the failure and fix the bad row than to add a constraint that silently
-- doesn't apply retroactively).

alter table listings
  add constraint listings_price_amount_positive check (price_amount > 0);

alter table listings
  add constraint listings_deposit_amount_nonnegative check (deposit_amount >= 0);

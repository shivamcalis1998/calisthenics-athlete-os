-- ============================================================================
-- 19_grants.sql — role privileges for the API (the `authenticated` role)
-- Tables created via the SQL editor are NOT auto-granted to Supabase's
-- anon/authenticated roles, which causes "permission denied for table …"
-- even with RLS policies in place (RLS gates rows; GRANT gates the table).
-- This grants table/sequence/function access; RLS still restricts each row.
-- Run LAST. Idempotent.
-- ============================================================================

grant usage on schema public to anon, authenticated;

-- Full table access for signed-in users (row visibility still enforced by RLS).
grant select, insert, update, delete on all tables in schema public to authenticated;
-- Catalog reads for anon too (their RLS policies are "to authenticated", so this
-- is harmless, but keeps parity with Supabase defaults).
grant select on all tables in schema public to anon;

grant usage, select on all sequences in schema public to anon, authenticated;
grant execute on all functions in schema public to anon, authenticated;

-- Make the same grants apply to any tables/sequences/functions added later.
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public
  grant select on tables to anon;
alter default privileges in schema public
  grant usage, select on sequences to anon, authenticated;
alter default privileges in schema public
  grant execute on functions to anon, authenticated;

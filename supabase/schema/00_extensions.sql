-- ============================================================================
-- 00_extensions.sql — extensions + shared helper functions
-- Run FIRST. Everything else depends on the helpers defined here.
-- ============================================================================

-- gen_random_uuid() + crypto helpers (Supabase ships this; safe to re-run).
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Shared trigger fn: keep an updated_at column fresh on every UPDATE.
-- Attach per table with:  create trigger <t>_touch before update on <t>
--                         for each row execute function public.touch_updated_at();
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Shared helper: a text id that defaults to a uuid when the client does not
-- supply one. The app generates its own ids (e.g. 'planche', 'm-pullups',
-- 'seed-meal-0'); this default only kicks in when it passes nothing.
-- Used as:  id text primary key default public.new_id()
-- ---------------------------------------------------------------------------
create or replace function public.new_id()
returns text language sql volatile as $$
  select gen_random_uuid()::text;
$$;

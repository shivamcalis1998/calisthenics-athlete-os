-- ============================================================================
-- 04_catalog_nutrition.sql — GLOBAL food catalog (baseline food database)
-- Replaces data/foods.ts (DEFAULT_FOODS + QUICK_FOODS).
-- Per-user custom foods + meals live in 11_nutrition.sql.
-- Depends on: 00_extensions.sql
-- ============================================================================

create table if not exists public.food_catalog (
  id         text primary key default public.new_id(),   -- 'food-1', ...
  name       text not null,
  category   text not null check (category in ('protein','carb','fat','veg','other')),
  serving    text not null,          -- "1 egg", "100 g", "1 scoop"
  calories   numeric not null default 0,
  protein_g  numeric not null default 0,
  carbs_g    numeric not null default 0,
  fat_g      numeric not null default 0,
  is_quick   boolean not null default false,   -- shown in quick-add row
  sort       int not null default 0
);

alter table public.food_catalog enable row level security;
drop policy if exists "food_catalog read" on public.food_catalog;
create policy "food_catalog read" on public.food_catalog
  for select to authenticated using (true);

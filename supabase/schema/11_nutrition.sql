-- ============================================================================
-- 11_nutrition.sql — PER-USER diet: targets, custom foods, meals, water
-- Catalog foods live in 04_catalog_nutrition.sql; meals snapshot macros so
-- edits to a food never rewrite history.
-- Depends on: 00_extensions.sql, 01 (auth)
-- ============================================================================

create table if not exists public.nutrition_targets (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  calories   numeric not null default 2800,
  protein_g  numeric not null default 140,
  carbs_g    numeric not null default 350,
  fat_g      numeric not null default 70,
  water_ml   numeric not null default 3000,
  updated_at timestamptz not null default now()
);
alter table public.nutrition_targets enable row level security;
drop policy if exists "nutrition_targets self rw" on public.nutrition_targets;
create policy "nutrition_targets self rw" on public.nutrition_targets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop trigger if exists nutrition_targets_touch on public.nutrition_targets;
create trigger nutrition_targets_touch before update on public.nutrition_targets
  for each row execute function public.touch_updated_at();

-- User-added custom foods (catalog foods stay in food_catalog).
create table if not exists public.user_foods (
  id         text not null default public.new_id(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  name       text not null,
  category   text not null check (category in ('protein','carb','fat','veg','other')),
  serving    text not null default '1 serving',
  calories   numeric not null default 0,
  protein_g  numeric not null default 0,
  carbs_g    numeric not null default 0,
  fat_g      numeric not null default 0,
  primary key (user_id, id)
);
alter table public.user_foods enable row level security;
drop policy if exists "user_foods self rw" on public.user_foods;
create policy "user_foods self rw" on public.user_foods
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Logged meals (macros snapshotted at log time).
create table if not exists public.meals (
  id         text not null default public.new_id(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  date       date not null default current_date,
  meal       text not null check (meal in
             ('breakfast','midmorning','lunch','preworkout','postworkout','dinner','snack')),
  food_id    text,                 -- soft ref: food_catalog | user_foods | 'sample'
  food_name  text not null,
  quantity   numeric not null default 1,
  calories   numeric not null default 0,
  protein_g  numeric not null default 0,
  carbs_g    numeric not null default 0,
  fat_g      numeric not null default 0,
  primary key (user_id, id)
);
alter table public.meals enable row level security;
drop policy if exists "meals self rw" on public.meals;
create policy "meals self rw" on public.meals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists meals_date_idx on public.meals (user_id, date);

-- Water log (one row per day; sum ml).
create table if not exists public.water_entries (
  user_id uuid not null references auth.users (id) on delete cascade,
  date    date not null default current_date,
  ml      numeric not null default 0,
  primary key (user_id, date)
);
alter table public.water_entries enable row level security;
drop policy if exists "water_entries self rw" on public.water_entries;
create policy "water_entries self rw" on public.water_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

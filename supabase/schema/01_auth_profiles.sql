-- ============================================================================
-- 01_auth_profiles.sql — login / identity / settings / athlete profile
-- Depends on: 00_extensions.sql
-- ============================================================================

-- ---------------------------------------------------------------------------
-- profiles: one row per authenticated user (identity + onboarding flag).
-- Auto-created by a trigger on auth.users signup (Google login etc).
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text,
  full_name   text,
  avatar_url  text,
  onboarded   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles self read"   on public.profiles;
drop policy if exists "profiles self insert" on public.profiles;
drop policy if exists "profiles self update" on public.profiles;
create policy "profiles self read"   on public.profiles for select using (auth.uid() = id);
create policy "profiles self insert" on public.profiles for insert with check (auth.uid() = id);
create policy "profiles self update" on public.profiles for update using (auth.uid() = id);

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- user_settings: app-level per-user flags (units, onboarding, cursors).
-- Replaces the top-level scalar slices of the old JSONB document.
-- ---------------------------------------------------------------------------
create table if not exists public.user_settings (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  units         text    not null default 'metric' check (units in ('metric','imperial')),
  onboarded     boolean not null default false,
  current_week  int     not null default 1,
  roadmap_sel   int     not null default 0,
  schema_version int    not null default 6,
  updated_at    timestamptz not null default now()
);

alter table public.user_settings enable row level security;
drop policy if exists "settings self rw" on public.user_settings;
create policy "settings self rw" on public.user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop trigger if exists user_settings_touch on public.user_settings;
create trigger user_settings_touch before update on public.user_settings
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- athlete_profile: the Profile slice (physical stats, training prefs, goals).
-- equipment / objectives kept as text[] (free lists the user curates).
-- ---------------------------------------------------------------------------
create table if not exists public.athlete_profile (
  user_id                 uuid primary key references auth.users (id) on delete cascade,
  name                    text not null default 'Athlete',
  age                     int,
  height_cm               numeric,
  weight_kg               numeric,
  training_days_per_week  int  not null default 6,
  session_minutes         int  not null default 90,
  rest_day                text not null default 'Sunday',
  equipment               text[] not null default '{}',
  objectives              text[] not null default '{}',
  -- baselines (free-text + a couple numeric)
  bl_pull_ups             text,
  bl_dips                 text,
  bl_push_ups             text,
  bl_total_push_ups       text,
  bl_l_sit_seconds        int,
  bl_wall_handstand_seconds int,
  bl_running              text,
  bl_injuries             text,
  start_date              date not null default current_date,
  updated_at              timestamptz not null default now()
);

alter table public.athlete_profile enable row level security;
drop policy if exists "athlete_profile self rw" on public.athlete_profile;
create policy "athlete_profile self rw" on public.athlete_profile
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop trigger if exists athlete_profile_touch on public.athlete_profile;
create trigger athlete_profile_touch before update on public.athlete_profile
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Auto-create a profile row whenever a new auth user signs up.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;

  insert into public.user_settings (user_id) values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

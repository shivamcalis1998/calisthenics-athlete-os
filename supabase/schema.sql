-- ============================================================================
-- CALISTHENICS ATHLETE OS — Supabase schema
-- Run this in the Supabase SQL editor (Dashboard → SQL → New query).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- profiles: one row per authenticated user (identity + onboarding flag)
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

drop policy if exists "profiles are self-readable" on public.profiles;
create policy "profiles are self-readable"
  on public.profiles for select using (auth.uid() = id);

drop policy if exists "profiles are self-insertable" on public.profiles;
create policy "profiles are self-insertable"
  on public.profiles for insert with check (auth.uid() = id);

drop policy if exists "profiles are self-updatable" on public.profiles;
create policy "profiles are self-updatable"
  on public.profiles for update using (auth.uid() = id);

-- ---------------------------------------------------------------------------
-- athlete_state: the full training state document, one row per user (JSONB).
-- Keeps the rich nested model (plan, workouts, skills, nutrition, cardio,
-- recovery, programme, roadmap, academy) in a single cloud-synced row.
-- ---------------------------------------------------------------------------
create table if not exists public.athlete_state (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  state       jsonb not null,
  updated_at  timestamptz not null default now()
);

alter table public.athlete_state enable row level security;

drop policy if exists "state is self-readable" on public.athlete_state;
create policy "state is self-readable"
  on public.athlete_state for select using (auth.uid() = user_id);

drop policy if exists "state is self-insertable" on public.athlete_state;
create policy "state is self-insertable"
  on public.athlete_state for insert with check (auth.uid() = user_id);

drop policy if exists "state is self-updatable" on public.athlete_state;
create policy "state is self-updatable"
  on public.athlete_state for update using (auth.uid() = user_id);

drop policy if exists "state is self-deletable" on public.athlete_state;
create policy "state is self-deletable"
  on public.athlete_state for delete using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Auto-create a profile row whenever a new auth user signs up.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Keep updated_at fresh on writes.
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists athlete_state_touch on public.athlete_state;
create trigger athlete_state_touch
  before update on public.athlete_state
  for each row execute function public.touch_updated_at();

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch
  before update on public.profiles
  for each row execute function public.touch_updated_at();

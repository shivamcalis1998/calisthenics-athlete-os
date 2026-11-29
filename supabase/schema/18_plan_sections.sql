-- ============================================================================
-- 18_plan_sections.sql — day SECTIONS (Warm-up / Skill / Core…) + exercise images
-- Turns the flat plan into: day → sections[] → exercises[], fully editable,
-- plus a per-exercise image stored in Supabase Storage.
-- Depends on: 06 (plan templates), 07 (user plan), 00 (helpers)
-- ============================================================================

-- ---- Template sections (seeded from sitecontent groups) -------------------
create table if not exists public.plan_template_sections (
  id      text primary key,
  day_key text not null references public.plan_template_days (key) on delete cascade,
  name    text not null,
  sort    int  not null default 0
);
alter table public.plan_template_sections enable row level security;
drop policy if exists "plan_template_sections read" on public.plan_template_sections;
create policy "plan_template_sections read" on public.plan_template_sections
  for select to authenticated using (true);

-- Template exercises gain a section + optional image.
alter table public.plan_template_exercises add column if not exists section_id text;
alter table public.plan_template_exercises add column if not exists image_url  text;

-- ---- Per-user sections ----------------------------------------------------
create table if not exists public.user_plan_sections (
  user_id    uuid not null references auth.users (id) on delete cascade,
  id         text not null default public.new_id(),
  day_key    text not null,
  name       text not null,
  sort       int  not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, day_key)
    references public.user_plan_days (user_id, key) on delete cascade
);
alter table public.user_plan_sections enable row level security;
drop policy if exists "user_plan_sections self rw" on public.user_plan_sections;
create policy "user_plan_sections self rw" on public.user_plan_sections
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop trigger if exists user_plan_sections_touch on public.user_plan_sections;
create trigger user_plan_sections_touch before update on public.user_plan_sections
  for each row execute function public.touch_updated_at();

-- Per-user exercises gain a section + optional uploaded image.
alter table public.user_plan_exercises add column if not exists section_id text;
alter table public.user_plan_exercises add column if not exists image_url  text;
create index if not exists user_plan_exercises_section_idx
  on public.user_plan_exercises (user_id, section_id, sort);

-- ---- Storage bucket for uploaded exercise images --------------------------
insert into storage.buckets (id, name, public)
values ('exercise-images', 'exercise-images', true)
on conflict (id) do nothing;

-- Public read (images render via plain URL); writes limited to the owner's
-- own folder — files are stored under "<auth.uid()>/<filename>".
drop policy if exists "exercise-images public read"  on storage.objects;
drop policy if exists "exercise-images owner insert"  on storage.objects;
drop policy if exists "exercise-images owner update"  on storage.objects;
drop policy if exists "exercise-images owner delete"  on storage.objects;

create policy "exercise-images public read" on storage.objects
  for select using (bucket_id = 'exercise-images');

create policy "exercise-images owner insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'exercise-images'
              and (storage.foldername(name))[1] = auth.uid()::text);

create policy "exercise-images owner update" on storage.objects
  for update to authenticated
  using (bucket_id = 'exercise-images'
         and (storage.foldername(name))[1] = auth.uid()::text);

create policy "exercise-images owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'exercise-images'
         and (storage.foldername(name))[1] = auth.uid()::text);

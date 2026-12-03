-- Shared visual references for catalog exercises and per-user plan snapshots.
-- Catalog assets stay authoritative; plans copy them only for standalone flows.
alter table public.exercise_catalog
  add column if not exists gif_url text,
  add column if not exists video_poster_url text,
  add column if not exists media_source_url text,
  add column if not exists media_license text;

alter table public.user_plan_exercises
  add column if not exists gif_url text,
  add column if not exists video_url text,
  add column if not exists video_poster_url text;

grant select, update on public.exercise_catalog to service_role;

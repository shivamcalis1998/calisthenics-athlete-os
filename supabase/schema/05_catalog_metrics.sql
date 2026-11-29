-- ============================================================================
-- 05_catalog_metrics.sql — GLOBAL metric definitions (progress tracker)
-- Replaces data/metrics.ts (DEFAULT_METRICS + category labels).
-- Per-user logged values live in 10_metrics.sql.
-- Depends on: 00_extensions.sql
-- ============================================================================

create table if not exists public.metric_category (
  id    text primary key check (id in ('strength','static','balance','endurance','body')),
  label text not null,
  sort  int  not null default 0
);
alter table public.metric_category enable row level security;
drop policy if exists "metric_category read" on public.metric_category;
create policy "metric_category read" on public.metric_category
  for select to authenticated using (true);

create table if not exists public.metric_catalog (
  id               text primary key,         -- 'm-pullups', ...
  label            text not null,
  unit             text not null,            -- 'reps', 'sec', 'kg', ...
  category         text not null references public.metric_category (id),
  higher_is_better boolean not null default true,
  sort             int not null default 0
);

alter table public.metric_catalog enable row level security;
drop policy if exists "metric_catalog read" on public.metric_catalog;
create policy "metric_catalog read" on public.metric_catalog
  for select to authenticated using (true);

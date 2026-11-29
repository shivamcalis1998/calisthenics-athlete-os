-- ============================================================================
-- 10_metrics.sql — PER-USER progress tracker entries (+ custom metric defs)
-- Logged values reference metric_catalog.id OR a user's own custom metric.
-- Depends on: 00_extensions.sql, 01 (auth), 05 (metric_catalog)
-- ============================================================================

-- Optional user-defined metrics (beyond the global catalog).
create table if not exists public.user_metric_defs (
  user_id          uuid not null references auth.users (id) on delete cascade,
  id               text not null,
  label            text not null,
  unit             text not null default '',
  category         text not null default 'body'
                     check (category in ('strength','static','balance','endurance','body')),
  higher_is_better boolean not null default true,
  primary key (user_id, id)
);
alter table public.user_metric_defs enable row level security;
drop policy if exists "user_metric_defs self rw" on public.user_metric_defs;
create policy "user_metric_defs self rw" on public.user_metric_defs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Logged metric values over time. metric_id may point at metric_catalog or
-- user_metric_defs (soft ref so either works).
create table if not exists public.metric_entries (
  id         text not null default public.new_id(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  metric_id  text not null,
  date       date not null default current_date,
  value      numeric not null,
  note       text,
  primary key (user_id, id)
);
alter table public.metric_entries enable row level security;
drop policy if exists "metric_entries self rw" on public.metric_entries;
create policy "metric_entries self rw" on public.metric_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists metric_entries_metric_idx
  on public.metric_entries (user_id, metric_id, date);

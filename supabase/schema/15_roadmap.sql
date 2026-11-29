-- ============================================================================
-- 15_roadmap.sql — PER-USER long-term roadmap milestone state
-- Milestone definitions are global (milestone_catalog); this stores whether
-- the user has achieved each, when, and any note. Custom milestones allowed.
-- Depends on: 00_extensions.sql, 01 (auth), 06 (milestone_catalog)
-- ============================================================================

create table if not exists public.user_milestones (
  user_id     uuid not null references auth.users (id) on delete cascade,
  milestone_id text not null,            -- milestone_catalog.id or a custom id
  title       text not null,
  phase       text not null default '',
  achieved    boolean not null default false,
  achieved_on date,
  note        text,
  sort        int not null default 0,
  updated_at  timestamptz not null default now(),
  primary key (user_id, milestone_id)
);
alter table public.user_milestones enable row level security;
drop policy if exists "user_milestones self rw" on public.user_milestones;
create policy "user_milestones self rw" on public.user_milestones
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop trigger if exists user_milestones_touch on public.user_milestones;
create trigger user_milestones_touch before update on public.user_milestones
  for each row execute function public.touch_updated_at();

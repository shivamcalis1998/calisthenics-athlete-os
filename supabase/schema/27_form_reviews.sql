-- Push-up form review metadata. Video is analyzed in the browser and is not uploaded.
create table if not exists public.form_reviews (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise text not null,
  instructions text not null default '',
  reps integer not null default 0 check (reps >= 0),
  cues jsonb not null default '[]'::jsonb,
  metrics jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.form_reviews enable row level security;
drop policy if exists "form reviews are self-readable" on public.form_reviews;
create policy "form reviews are self-readable" on public.form_reviews for select using (auth.uid() = user_id);
drop policy if exists "form reviews are self-insertable" on public.form_reviews;
create policy "form reviews are self-insertable" on public.form_reviews for insert with check (auth.uid() = user_id);
create index if not exists form_reviews_user_created_idx on public.form_reviews(user_id, created_at desc);

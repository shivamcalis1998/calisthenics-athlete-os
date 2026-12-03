-- Personal exercise-media overrides. Uploaded demonstrations are reused by
-- this user anywhere the shared exercise catalog is rendered.
create table if not exists public.user_exercise_media (
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_id text not null references public.exercise_catalog(id) on delete cascade,
  image_url text,
  image_path text,
  gif_url text,
  gif_path text,
  video_url text,
  video_path text,
  updated_at timestamptz not null default now(),
  primary key (user_id, exercise_id),
  constraint user_exercise_media_has_media check (
    image_url is not null or gif_url is not null or video_url is not null
  )
);

alter table public.user_exercise_media enable row level security;
drop policy if exists "users manage own exercise media" on public.user_exercise_media;
create policy "users manage own exercise media" on public.user_exercise_media
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
grant select, insert, update, delete on public.user_exercise_media to authenticated;

create index if not exists user_exercise_media_exercise_idx
  on public.user_exercise_media (exercise_id);

-- Reuse the existing public exercise-images bucket for user-owned media.
-- The existing bucket policies scope writes to the user's first path segment.
update storage.buckets
set file_size_limit = 41943040,
    allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm']
where id = 'exercise-images';

-- Multiple personal visual references per exercise for the detail gallery.
alter table public.user_exercise_media
  add column if not exists media_items jsonb not null default '[]'::jsonb;

-- Preserve uploads made before the gallery was introduced.
update public.user_exercise_media as stored
set media_items = coalesce((
  select jsonb_agg(jsonb_build_object(
    'id', gen_random_uuid()::text,
    'kind', item.kind,
    'url', item.url,
    'path', item.path,
    'created_at', stored.updated_at
  ) order by item.kind)
  from (values
    ('image', stored.image_url, stored.image_path),
    ('gif', stored.gif_url, stored.gif_path),
    ('video', stored.video_url, stored.video_path)
  ) as item(kind, url, path)
  where item.url is not null
), '[]'::jsonb)
where stored.media_items = '[]'::jsonb
  and (stored.image_url is not null or stored.gif_url is not null or stored.video_url is not null);

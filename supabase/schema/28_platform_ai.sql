create table if not exists public.platform_ai (
  id integer primary key check (id = 1),
  provider text not null check (provider in ('gemini','openai','anthropic')),
  encrypted_key text not null
);
alter table public.platform_ai enable row level security;
revoke all on public.platform_ai from public, anon, authenticated;
grant select, insert, update on public.platform_ai to authenticated;
create policy read_encrypted_ai on public.platform_ai for select to authenticated using (true);
create policy admin_insert_ai on public.platform_ai for insert to authenticated
  with check (auth.jwt()->'app_metadata'->>'role' = 'admin');
create policy admin_update_ai on public.platform_ai for update to authenticated
  using (auth.jwt()->'app_metadata'->>'role' = 'admin')
  with check (auth.jwt()->'app_metadata'->>'role' = 'admin');

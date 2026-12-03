create table if not exists public.platform_ai (
  id integer primary key check (id = 1),
  provider text not null check (provider in ('gemini','openai','anthropic')),
  encrypted_key text not null
);
alter table public.platform_ai enable row level security;
revoke all on public.platform_ai from public, anon, authenticated;
grant select, insert, update on public.platform_ai to authenticated;
drop policy if exists read_encrypted_ai on public.platform_ai;
drop policy if exists admin_insert_ai on public.platform_ai;
drop policy if exists admin_update_ai on public.platform_ai;
drop policy if exists member_insert_ai on public.platform_ai;
drop policy if exists member_update_ai on public.platform_ai;
create policy read_encrypted_ai on public.platform_ai for select to authenticated using (true);
create policy member_insert_ai on public.platform_ai for insert to authenticated with check (id = 1);
create policy member_update_ai on public.platform_ai for update to authenticated using (id = 1) with check (id = 1);

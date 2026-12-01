-- ============================================================================
-- 22_delete_account.sql — self-service account deletion
-- Deleting a row from auth.users cascades to every per-user public table
-- (they all `references auth.users(id) on delete cascade`). The cookie/anon
-- client cannot touch auth.users, so this SECURITY DEFINER function lets a
-- signed-in user delete ONLY their own account (auth.uid()).
-- NOTE: uploaded exercise images are NOT removed here — Supabase blocks raw
-- DELETEs on storage.objects ("use the Storage API instead"), so the API route
-- (/api/account/delete) clears them via the Storage API before calling this.
-- Depends on: 01 (auth)
-- ============================================================================

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated.' using errcode = '42501';
  end if;

  -- Delete the auth user; all public per-user rows cascade via their FKs.
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

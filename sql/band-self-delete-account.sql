create or replace function public.band_delete_my_account()
returns boolean
language plpgsql
security definer
set search_path = public, auth, storage
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'BAND_AUTH_REQUIRED' using errcode = '42501';
  end if;
  if exists (select 1 from public.band_admins where user_id = v_uid) then
    raise exception 'BAND_ADMIN_PROTECTED' using errcode = '42501';
  end if;
  if to_regclass('storage.objects') is not null then
    if exists (
      select 1 from storage.objects
      where bucket_id = 'band-invoices'
        and (storage.foldername(name))[1] = v_uid::text
    ) then
      raise exception 'BAND_USER_HAS_STORAGE_FILES';
    end if;
  end if;
  delete from public.band_trash where user_id = v_uid;
  delete from public.band_user_backups where user_id = v_uid;
  delete from public.invoices where owner_user_id = v_uid;
  delete from public.person_invite_links where owner_user_id = v_uid;
  delete from public.person_shares where owner_user_id = v_uid or viewer_user_id = v_uid;
  delete from public.transactions where owner_user_id = v_uid;
  delete from public.scan_drafts where owner_user_id = v_uid;
  delete from public.categories where owner_user_id = v_uid;
  delete from public.persons where owner_user_id = v_uid;
  delete from public.user_settings where owner_user_id = v_uid;
  delete from public.band_login_events where user_id = v_uid;
  delete from public.band_client_errors where user_id = v_uid;
  delete from public.band_tool_events where user_id = v_uid;
  delete from public.band_page_events where user_id = v_uid;
  delete from public.band_feedback where user_id = v_uid;
  delete from public.band_support_tickets where user_id = v_uid;
  delete from public.band_beta_users where user_id = v_uid;
  delete from public.band_user_limits where user_id = v_uid;
  delete from public.band_user_profiles where user_id = v_uid;
  delete from public.band_user_controls where user_id = v_uid;
  update public.band_announcements set created_by = null where created_by = v_uid;
  delete from auth.users where id = v_uid;
  return true;
end;
$$;
revoke all on function public.band_delete_my_account() from public, anon, authenticated;
grant execute on function public.band_delete_my_account() to authenticated;
select true as band_self_delete_account_ready;

begin;
alter table public.organizations add column if not exists client_mutation_id uuid;
alter table public.persons add column if not exists client_mutation_id uuid;
alter table public.categories add column if not exists client_mutation_id uuid;
alter table public.invoices add column if not exists client_mutation_id uuid;
create unique index if not exists organizations_owner_client_mutation_uidx on public.organizations(owner_user_id,client_mutation_id) where client_mutation_id is not null;
create unique index if not exists persons_owner_client_mutation_uidx on public.persons(owner_user_id,client_mutation_id) where client_mutation_id is not null;
create unique index if not exists categories_owner_client_mutation_uidx on public.categories(owner_user_id,client_mutation_id) where client_mutation_id is not null;
create unique index if not exists invoices_owner_client_mutation_uidx on public.invoices(owner_user_id,client_mutation_id) where client_mutation_id is not null;
create or replace function public.create_band_workspace(p_name text,p_base_currency text default 'EGP',p_client_mutation_id uuid default null)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_org uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  if char_length(trim(coalesce(p_name,''))) not between 1 and 160 then
    raise exception 'WORKSPACE_NAME_REQUIRED' using errcode='23514';
  end if;
  if p_client_mutation_id is not null then
    select id into v_org from public.organizations
      where owner_user_id=v_uid and client_mutation_id=p_client_mutation_id;
    if v_org is not null then return v_org; end if;
  end if;
  insert into public.organizations(owner_user_id,name,is_personal,client_mutation_id)
  values(v_uid,trim(p_name),false,p_client_mutation_id)
  on conflict (owner_user_id,client_mutation_id) where client_mutation_id is not null do nothing
  returning id into v_org;
  if v_org is null then
    select id into v_org from public.organizations
      where owner_user_id=v_uid and client_mutation_id=p_client_mutation_id;
    return v_org;
  end if;
  insert into public.organization_members(organization_id,user_id,role_code,status,created_by)
  values(v_org,v_uid,'owner','active',v_uid)
  on conflict (organization_id,user_id) do nothing;
  perform public.band_phase1_seed_workspace(v_org,p_base_currency);
  return v_org;
end $$;
revoke all on function public.create_band_workspace(text,text,uuid) from public,anon;
grant execute on function public.create_band_workspace(text,text,uuid) to authenticated;
create or replace function public.band_touch_person_unlock(p_person_id uuid)
returns boolean language plpgsql security definer set search_path=public,extensions as $$
declare v_updated integer;
begin
  if auth.uid() is null then raise exception 'BAND_LOCK_AUTH_REQUIRED'; end if;
  update public.band_person_unlock_sessions
    set expires_at = now() + interval '12 hours'
    where person_id = p_person_id
      and user_id = auth.uid()
      and session_id = public.band_current_session_id()
      and expires_at > now() - interval '12 hours'
      and exists (select 1 from public.band_person_locks l
                  where l.person_id = p_person_id
                    and l.owner_user_id = auth.uid());
  get diagnostics v_updated = row_count;
  return v_updated > 0;
end $$;
revoke all on function public.band_touch_person_unlock(uuid) from public,anon;
grant execute on function public.band_touch_person_unlock(uuid) to authenticated;
commit;
notify pgrst,'reload schema';
select true as band_offline_creates_ready;

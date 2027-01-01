begin;
create or replace function public.create_band_workspace(p_name text,p_base_currency text default 'EGP',p_client_mutation_id uuid default null)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_org uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  if char_length(trim(coalesce(p_name,''))) not between 1 and 160 then
    raise exception 'WORKSPACE_NAME_REQUIRED' using errcode='23514';
  end if;
  if p_client_mutation_id is not null then
    select id into v_org from public.organizations where owner_user_id=v_uid and client_mutation_id=p_client_mutation_id;
    if v_org is not null then return v_org; end if;
  end if;
  insert into public.organizations(owner_user_id,name,is_personal,client_mutation_id)
  values(v_uid,trim(p_name),false,p_client_mutation_id)
  on conflict (owner_user_id,client_mutation_id) where client_mutation_id is not null do nothing
  returning id into v_org;
  if v_org is null then
    select id into v_org from public.organizations where owner_user_id=v_uid and client_mutation_id=p_client_mutation_id;
    return v_org;
  end if;
  insert into public.organization_members(organization_id,user_id,role_code,status,created_by)
  values(v_org,v_uid,'owner','active',v_uid)
  on conflict (organization_id,user_id) do nothing;
  if to_regprocedure('public.band_phase1_seed_workspace(uuid,text)') is not null
     and to_regclass('public.currencies') is not null
     and to_regclass('public.chart_of_accounts') is not null then
    perform public.band_phase1_seed_workspace(v_org,p_base_currency);
  end if;
  return v_org;
end $$;
revoke all on function public.create_band_workspace(text,text,uuid) from public,anon;
grant execute on function public.create_band_workspace(text,text,uuid) to authenticated;
commit;
notify pgrst,'reload schema';
select true as band_company_create_fix_ready;

-- Run after Phase 1 and before Phases 2–6: prove legacy member/disabled
-- mapping without deleting membership.
insert into public.organization_members(
  organization_id,user_id,role_code,status,created_by)
select o.id,'abababab-abab-abab-abab-abababababab','member','disabled',
       '11111111-1111-1111-1111-111111111111'
from public.organizations o
where o.owner_user_id='11111111-1111-1111-1111-111111111111'
  and o.is_personal
on conflict(organization_id,user_id)
do update set role_code='member',status='disabled';

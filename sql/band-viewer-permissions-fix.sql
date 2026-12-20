revoke all on table
  public.user_settings, public.persons, public.categories,
  public.scan_drafts, public.transactions, public.person_shares,
  public.shared_persons, public.person_invite_links
from public, anon;

grant select, insert, update, delete on table
  public.user_settings, public.persons, public.categories,
  public.scan_drafts, public.transactions
to authenticated;

grant select, insert, delete on table public.person_shares to authenticated;
grant select on table public.shared_persons to authenticated;
grant select on table public.person_invite_links to authenticated;

notify pgrst, 'reload schema';

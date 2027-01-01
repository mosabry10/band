-- Band WebAuthn service grants — experiment/trial database ONLY.
-- Fixes server_key_error: the band-webauthn Edge Function could not
-- read band_person_locks (or the credential/challenge/unlock tables)
-- because this project requires explicit service_role table grants.
begin;
-- The Edge Function runs as service_role. This project does not grant
-- table access by default, so every table it touches needs an explicit
-- grant (the same root cause previously fixed for employees/admin).
grant usage on schema public to service_role;
grant select on table public.persons, public.band_person_locks
  to service_role;
grant select, insert, update, delete
  on table public.band_webauthn_credentials,
           public.band_webauthn_challenges
  to service_role;
grant select, insert, update
  on table public.band_person_unlock_sessions
  to service_role;
select true as band_webauthn_service_grants_ready;
commit;

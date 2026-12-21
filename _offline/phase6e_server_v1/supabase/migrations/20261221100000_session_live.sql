-- Sessiecontrole zonder toegang tot het auth-schema van Supabase (dat beheert Supabase zelf).
-- Geeft alleen ja/nee terug: bestaat deze sessie van deze gebruiker en is ze nog geldig.
begin;
set local lock_timeout='1s';
set local statement_timeout='5s';
create function fmz6e_integration_private.session_live(p_session uuid,p_user uuid) returns boolean
 language sql stable security definer set search_path='' as $$
  select exists(select 1 from auth.sessions s where s.id=p_session and s.user_id=p_user
                and coalesce(s.not_after,'infinity'::timestamptz)>now())
$$;
revoke all on function fmz6e_integration_private.session_live(uuid,uuid) from public,anon,authenticated,service_role;
commit;

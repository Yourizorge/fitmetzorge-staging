-- AVG (R7 wissen, 2026-12-23): gegevens downloaden en account verwijderen. Alleen de server roept dit aan, na zijn eigen
-- controle (het lid zelf met een getypt bevestigingswoord, of de eigenaar met extra bevestiging; privacy_v1/service.cjs).
-- member_export: de eigen werkruimtes van het lid (alleen-lezen).
-- member_wipe: werkruimtes, hun geschiedenis en boekhouding, het subject en het login (auth.users) van dit ene lid.
--   Weigert een account dat trainer of eigenaar is van een werkruimte van iemand anders.
--   Geeft false terug als het login zelf niet verwijderd kon worden (dan verwijdert Youri het in Supabase).
begin;
set local lock_timeout='1s';
set local statement_timeout='5s';
create function fmz6e_integration_private.member_export(p_user uuid)
returns table(workspace uuid,version integer,state_text text) language sql stable security definer set search_path='' as $f$
 select w.id,w.version,w.state_text from fmz6e_integration_private.workspaces w
 where w.member_id=p_user and w.trainer_id is null order by w.id
$f$;
create function fmz6e_integration_private.member_wipe(p_user uuid)
returns boolean language plpgsql security definer set search_path='' as $f$
declare ws uuid[]; login_gone boolean:=true; sid text:=gen_random_uuid()::text;
begin
 if p_user is null then raise exception 'wipe_user'; end if;
 perform pg_advisory_xact_lock(hashtext('fmz_provision:'||p_user::text));
 -- The audit trigger (observe) needs a bound actor: act as this member for the rest of this transaction only.
 update fmz6e_integration_private.subjects set enabled=true,expires_at=greatest(expires_at,now()+interval '1 hour') where user_id=p_user;
 perform set_config('fmz6e.verified_session',sid,true),set_config('request.jwt.claims',json_build_object('sub',p_user,'session_id',sid)::text,true),
         set_config('fmz6e.request_id',gen_random_uuid()::text,true);
 if exists(select 1 from fmz6e_integration_private.workspaces w
           where w.trainer_id=p_user or (w.owner_id=p_user and w.member_id<>p_user)) then
  raise exception 'wipe_trainer';
 end if;
 select coalesce(array_agg(w.id),'{}') into ws from fmz6e_integration_private.workspaces w where w.member_id=p_user;
 delete from fmz6e_integration_private.requests where workspace_id=any(ws);
 delete from fmz6e_integration_private.outbox where workspace_id=any(ws);
 delete from fmz6e_integration_private.revisions where workspace_id=any(ws);
 delete from fmz6e_integration_private.workspaces where id=any(ws);
 -- The bookkeeping of these workspaces (hashes only), including the rows this wipe just wrote.
 delete from fmz6e_integration_private.audit where workspace_id=any(ws);
 delete from fmz6e_integration_private.subjects where user_id=p_user;
 begin
  delete from auth.sessions where user_id=p_user;
  delete from auth.users where id=p_user;
 exception when insufficient_privilege then login_gone:=false;
 end;
 return login_gone;
end
$f$;
revoke all on function fmz6e_integration_private.member_export(uuid) from public,anon,authenticated,service_role;
revoke all on function fmz6e_integration_private.member_wipe(uuid) from public,anon,authenticated,service_role;
commit;

-- Echte leden (lokaal en online gelijk). Testaccounts blijven synthetic=true.
-- Echte leden: synthetic=false, expires_at=9999-12-31 (geen 'infinity': psycopg kan dat niet lezen), fixture_run=REAL_RUN.
begin;
set local lock_timeout='1s';
set local statement_timeout='5s';
alter table fmz6e_integration_private.subjects drop constraint subjects_synthetic_check;
alter table fmz6e_integration_private.workspaces drop constraint workspaces_version_check;
alter table fmz6e_integration_private.workspaces add constraint workspaces_version_check check(version>=0);
alter table fmz6e_integration_private.revisions drop constraint revisions_version_check;
alter table fmz6e_integration_private.revisions add constraint revisions_version_check check(version>=0);
alter table fmz6e_integration_private.outbox drop constraint outbox_history_check;
alter table fmz6e_integration_private.outbox add constraint outbox_history_check
 check(jsonb_typeof(history)='array' and jsonb_array_length(history)>=1);

create or replace function fmz6e_integration_private.actor() returns uuid
language sql stable security invoker set search_path=pg_catalog,pg_temp as $f$
 select p.user_id from fmz6e_integration_private.subjects p
 where p.user_id=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
 and nullif(current_setting('fmz6e.verified_session',true),'')::uuid=
     (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid
 and p.enabled and p.expires_at>now()
$f$;

-- Eerste login van een nieuw lid: subject + hoofdwerkruimte (route B) + revisie 0.
-- Alleen voor de eigen, geverifieerde sessie; idempotent, ook bij gelijktijdige aanroepen.
create function fmz6e_integration_private.provision_member(p_user uuid,p_state_text text,p_state_sha text)
returns uuid language plpgsql security definer set search_path=pg_catalog,pg_temp as $f$
declare claims jsonb; w uuid;
begin
 claims:=nullif(current_setting('request.jwt.claims',true),'')::jsonb;
 if p_user is null or claims is null or nullif(current_setting('fmz6e.verified_session',true),'') is null
    or (claims->>'sub')::uuid is distinct from p_user
    or nullif(current_setting('fmz6e.verified_session',true),'')::uuid is distinct from (claims->>'session_id')::uuid then
  raise exception 'provision_denied';
 end if;
 perform pg_advisory_xact_lock(hashtext('fmz_provision:'||p_user::text));
 select id into w from fmz6e_integration_private.workspaces where member_id=p_user and route='B' order by id limit 1;
 if w is not null then return w; end if;
 insert into fmz6e_integration_private.subjects(user_id,synthetic,enabled,expires_at)
  values(p_user,false,true,'9999-12-31 00:00:00+00') on conflict(user_id) do nothing;
 w:=gen_random_uuid();
 insert into fmz6e_integration_private.workspaces(id,fixture_run,member_id,trainer_id,owner_id,route,expires_at,state_text,state_sha)
  values(w,'16000000-0000-4000-8000-0000000009ee',p_user,null,p_user,'B','9999-12-31 00:00:00+00',p_state_text,p_state_sha);
 insert into fmz6e_integration_private.revisions(workspace_id,version,state_text,state_sha) values(w,0,p_state_text,p_state_sha);
 return w;
end
$f$;
revoke all on function fmz6e_integration_private.provision_member(uuid,text,text) from public;
grant execute on function fmz6e_integration_private.provision_member(uuid,text,text) to fmz6e_integration_server;
commit;

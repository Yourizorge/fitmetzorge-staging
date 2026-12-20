-- Online: elke wijziging bewaart een volledige kopie van het schema. Alleen de laatste versies blijven staan.
-- Alleen voor de eigen werkruimte (lid of trainer) binnen de eigen, geverifieerde sessie.
begin;
set local lock_timeout='1s';
set local statement_timeout='5s';
create function fmz6e_integration_private.prune_history(p_workspace uuid,p_keep integer)
returns integer language plpgsql security definer set search_path=pg_catalog,pg_temp as $f$
declare v integer; n integer; m integer; current_request uuid;
begin
 if p_keep is null or p_keep<1 then raise exception 'prune_keep'; end if;
 select w.version into v from fmz6e_integration_private.workspaces w
  where w.id=p_workspace and fmz6e_integration_private.actor() in (w.member_id,w.trainer_id);
 if v is null then raise exception using errcode='42501',message='prune_denied'; end if;
 current_request:=nullif(current_setting('fmz6e.request_id',true),'')::uuid;
 delete from fmz6e_integration_private.requests where workspace_id=p_workspace and version<=v-p_keep;
 get diagnostics n=row_count;
 delete from fmz6e_integration_private.revisions where workspace_id=p_workspace and version<=v-p_keep;
 get diagnostics m=row_count;
 -- Bookkeeping of requests that no longer exist (the current request's rows stay).
 delete from fmz6e_integration_private.audit a where a.workspace_id=p_workspace
  and a.request_id is distinct from current_request
  and not exists(select 1 from fmz6e_integration_private.requests r where r.workspace_id=p_workspace and r.request_id=a.request_id);
 return n+m;
end
$f$;
revoke all on function fmz6e_integration_private.prune_history(uuid,integer) from public;
grant execute on function fmz6e_integration_private.prune_history(uuid,integer) to fmz6e_integration_server;
commit;

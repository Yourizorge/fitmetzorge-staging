-- Beveiligingsscan 2026-12-19, F1-F3 (opgeslagen XSS via de eigen clientgegevens).
-- Een gekoppelde client mag zijn eigen slot opslaan, maar geen nieuwe tekst met
-- < of > meer: die tekens zijn nodig om HTML in de trainersweergave te smokkelen.
-- Alleen gewijzigde velden worden gecontroleerd, zodat bestaande gegevens het
-- opslaan niet blokkeren. Verder is de functie gelijk aan 20260904105918.
create or replace function public.fmz_phase6d0_save_own_workspace(p_client jsonb,p_expected_revision text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $fn$
declare v_profile public.profiles; v_state jsonb; v_client jsonb; v_index integer; v_revision text; v_next jsonb;
begin
 select * into v_profile from public.profiles where id=auth.uid() and role='client' for share;
 if not found or v_profile.trainer_id is null or v_profile.client_id is null then
  raise exception using errcode='42501', message='own_client_link_required';
 end if;
 if jsonb_typeof(p_client) is distinct from 'object' or octet_length(p_client::text)>2097152
 or p_client->>'id' is distinct from v_profile.client_id then
  raise exception using errcode='42501', message='own_client_payload_required';
 end if;
 select state into v_state from public.coach_workspaces where trainer_id=v_profile.trainer_id for update;
 if (select count(*) from jsonb_array_elements(v_state->'clients') c where c->>'id'=v_profile.client_id)<>1 then
  raise exception using errcode='42501', message='own_client_slot_required';
 end if;
 select c,(ord-1)::integer into v_client,v_index from jsonb_array_elements(v_state->'clients') with ordinality as entries(c,ord)
 where c->>'id'=v_profile.client_id;
 v_revision:=encode(sha256(convert_to((v_client-'password')::text,'UTF8')),'hex');
 -- Preserve server identity and any legacy password bytes, without returning them to a client.
 v_next:=(p_client-'password')||jsonb_build_object('id',v_client->'id','email',v_client->'email');
 if v_client ? 'password' then v_next:=v_next||jsonb_build_object('password',v_client->'password'); end if;
 if (v_next-'password')=(v_client-'password') then return jsonb_build_object('revision',v_revision,'replay',true); end if;
 if exists(select 1 from jsonb_each(v_next-'password') n
  where (v_client->n.key) is distinct from n.value and n.value::text ~ '[<>]') then
  raise exception using errcode='22023', message='own_client_payload_markup_rejected';
 end if;
 if p_expected_revision is distinct from v_revision then raise exception using errcode='40001', message='workspace_conflict_reload_required'; end if;
 update public.coach_workspaces set state=jsonb_set(v_state,array['clients',v_index::text],v_next),updated_at=clock_timestamp()
 where trainer_id=v_profile.trainer_id;
 return jsonb_build_object('revision',encode(sha256(convert_to((v_next-'password')::text,'UTF8')),'hex'),'replay',false);
end $fn$;

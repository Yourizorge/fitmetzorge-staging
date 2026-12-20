-- Inlogsessies voor de online stand: alleen een hash van de sessie-id, tokens versleuteld (AES-GCM).
begin;
set local lock_timeout='1s';
set local statement_timeout='5s';
create schema fmz_app_private;
revoke all on schema fmz_app_private from public,anon,authenticated,service_role;
create table fmz_app_private.sessions(
 id_hash text primary key check(id_hash ~ '^[0-9a-f]{64}$'),
 user_id uuid not null,
 access_enc bytea not null,
 refresh_enc bytea not null,
 csrf text not null,
 expires_at timestamptz not null,
 created_at timestamptz not null default now()
);
create index app_sessions_user on fmz_app_private.sessions(user_id);
revoke all on fmz_app_private.sessions from public,anon,authenticated,service_role;
commit;

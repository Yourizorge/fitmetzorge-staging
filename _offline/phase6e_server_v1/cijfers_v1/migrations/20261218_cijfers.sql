-- LOCAL durable app only (cijfers_v1, fase 11). Separate schema; does NOT alter the frozen
-- candidate migrations. Synthetic test data only. Applied once by cijfers_v1/cijfers_store.py
-- (sha256 in fmz_cijfers_local.migrations). Holds counts without who (spec 2026-12-18).
create schema if not exists fmz_cijfers_local;
comment on schema fmz_cijfers_local is 'LOCAL owner numbers: anonymous weekly usage counts and cancel reasons (cijfers_v1)';
revoke all on schema fmz_cijfers_local from public;

create table fmz_cijfers_local.docs(
 key text primary key check(key ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
 revision bigint not null check(revision>=1),
 doc jsonb not null check(jsonb_typeof(doc)='object'),
 updated_at timestamptz not null default now()
);

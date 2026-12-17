-- LOCAL durable app only (achieve_v1). Separate schema; does NOT alter the frozen
-- candidate migrations. Synthetic test data only. Applied once by
-- achieve_v1/achieve_store.py (sha256 in fmz_achieve_local.migrations).
create schema if not exists fmz_achieve_local;
comment on schema fmz_achieve_local is 'LOCAL synthetic achieve: week streak, pauses, achievements, notifications (achieve_v1)';
revoke all on schema fmz_achieve_local from public;

create table fmz_achieve_local.docs(
 key text primary key check(key ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
 revision bigint not null check(revision>=1),
 doc jsonb not null check(jsonb_typeof(doc)='object'),
 updated_at timestamptz not null default now()
);

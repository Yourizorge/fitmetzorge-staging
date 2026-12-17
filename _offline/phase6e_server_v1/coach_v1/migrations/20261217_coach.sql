-- LOCAL durable app only (coach_v1). Separate schema; does NOT alter the frozen
-- candidate migrations. Synthetic test data only. Applied once by
-- coach_v1/coach_store.py (sha256 in fmz_coach_local.migrations).
create schema if not exists fmz_coach_local;
comment on schema fmz_coach_local is 'LOCAL synthetic coach: trainer relations, consent, private notes, history (coach_v1)';
revoke all on schema fmz_coach_local from public;

create table fmz_coach_local.docs(
 key text primary key check(key ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
 revision bigint not null check(revision>=1),
 doc jsonb not null check(jsonb_typeof(doc)='object'),
 updated_at timestamptz not null default now()
);

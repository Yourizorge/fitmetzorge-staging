-- LOCAL durable app only (growth_v1). Separate schema; does NOT alter the frozen
-- candidate migrations. Synthetic test data only. Applied once by
-- growth_v1/growth_store.py (sha256 in fmz_growth_local.migrations).
create schema if not exists fmz_growth_local;
comment on schema fmz_growth_local is 'LOCAL synthetic growth: training log days, invite codes, loyalty/referral rewards (growth_v1)';
revoke all on schema fmz_growth_local from public;

create table fmz_growth_local.docs(
 key text primary key check(key ~ '^(__owner__|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$'),
 revision bigint not null check(revision>=1),
 doc jsonb not null check(jsonb_typeof(doc)='object'),
 updated_at timestamptz not null default now()
);

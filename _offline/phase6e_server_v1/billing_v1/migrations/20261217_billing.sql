-- LOCAL durable app only (billing_v1). Separate schema; does NOT alter the frozen
-- candidate migrations. Synthetic test data only; no payment details are stored
-- (Stripe ids only). Applied once by billing_v1/store.py (sha256 in
-- fmz_billing_local.migrations).
create schema if not exists fmz_billing_local;
comment on schema fmz_billing_local is 'LOCAL synthetic subscriptions, trials, grants, coupons and PT requests (billing_v1)';
revoke all on schema fmz_billing_local from public;

create table fmz_billing_local.members(
 actor text primary key check(actor ~ '^[A-Za-z0-9_][A-Za-z0-9_.:-]{0,127}$'),
 revision bigint not null check(revision>=1),
 doc jsonb not null check(jsonb_typeof(doc)='object'),
 updated_at timestamptz not null default now()
);
create table fmz_billing_local.events(
 event_id text primary key check(event_id ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$'),
 actor text not null,
 seen_at timestamptz not null default now()
);
create table fmz_billing_local.customers(
 customer text primary key check(customer ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$'),
 actor text not null unique references fmz_billing_local.members(actor)
);

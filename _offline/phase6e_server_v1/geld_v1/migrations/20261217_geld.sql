-- LOCAL durable app only (geld_v1). Separate schema; does NOT alter the frozen
-- candidate migrations. Synthetic test data only. Applied once by
-- geld_v1/geld_store.py (sha256 in fmz_geld_local.migrations).
create schema if not exists fmz_geld_local;
comment on schema fmz_geld_local is 'LOCAL synthetic owner administration: entries, trips, PT invoices, receipts (geld_v1)';
revoke all on schema fmz_geld_local from public;

create table fmz_geld_local.docs(
 key text primary key check(key ~ '^(settings|y[0-9]{4})$'),
 revision bigint not null check(revision>=1),
 doc jsonb not null check(jsonb_typeof(doc)='object'),
 updated_at timestamptz not null default now()
);
create table fmz_geld_local.files(
 id text primary key check(id ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$'),
 name text not null check(length(name) between 1 and 120),
 mime text not null check(mime in ('image/jpeg','image/png','image/webp','application/pdf')),
 bytes bytea not null check(length(bytes)<=5242880),
 sha256 text not null,
 created_at timestamptz not null default now()
);

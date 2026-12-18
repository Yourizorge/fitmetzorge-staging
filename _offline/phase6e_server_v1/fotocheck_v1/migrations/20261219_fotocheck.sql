-- LOCAL durable app only (fotocheck_v1). Separate schema; synthetic test data only.
-- Applied once by fotocheck_v1/fotocheck_store.py (sha256 in fmz_fotocheck_local.migrations).
-- Photo bytes are AES-256-GCM sealed by the Node service before they arrive here (spec 2026-12-18).
create schema if not exists fmz_fotocheck_local;
comment on schema fmz_fotocheck_local is 'LOCAL Youri AI progress photos (sealed) and reviews, member-only (fotocheck_v1)';
revoke all on schema fmz_fotocheck_local from public;

create table fmz_fotocheck_local.consents(
 member text primary key check(member ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
 version text not null check(length(version) between 1 and 40),
 at bigint not null
);
create table fmz_fotocheck_local.sets(
 id text primary key check(id ~ '^fs-[0-9a-z-]{6,64}$'),
 member text not null references fmz_fotocheck_local.consents(member) on delete cascade,
 at bigint not null
);
create index on fmz_fotocheck_local.sets(member,at);
create table fmz_fotocheck_local.photos(
 set_id text not null references fmz_fotocheck_local.sets(id) on delete cascade,
 pose text not null check(pose in ('front','side','back')),
 mime text not null check(mime in ('image/jpeg','image/png','image/webp')),
 blob bytea not null check(octet_length(blob) between 31 and 94000),
 primary key(set_id,pose)
);
create table fmz_fotocheck_local.reviews(
 set_id text primary key references fmz_fotocheck_local.sets(id) on delete cascade,
 member text not null references fmz_fotocheck_local.consents(member) on delete cascade,
 prev text,
 at bigint not null,
 review jsonb not null check(jsonb_typeof(review)='object')
);
create index on fmz_fotocheck_local.reviews(member,at);

-- LOCAL durable app only (coach_v1, fase 9B): progress photos a PT client sends to the
-- trainer. Synthetic test data only. Applied once by coach_v1/coach_store.py.
create table fmz_coach_local.photos(
 id text primary key check(id ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$'),
 trainer text not null check(trainer ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
 member text not null check(member ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
 at bigint not null,
 mime text not null check(mime in ('image/jpeg','image/png','image/webp')),
 bytes bytea not null check(octet_length(bytes) between 1 and 92160),
 sha256 text not null,
 note text not null check(length(note)<=200),
 status text not null default 'nieuw' check(status in ('nieuw','bekeken')),
 comment text not null default '' check(length(comment)<=1000),
 reviewed_at bigint
);
create index photos_member on fmz_coach_local.photos(trainer,member,at desc);

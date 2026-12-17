-- LOCAL durable app only (coach_v1, fase 9C): the trainer's agenda. Synthetic test data only.
-- Applied once by coach_v1/coach_store.py. Dates/times are Amsterdam calendar values.
create table fmz_coach_local.appointments(
 id text primary key check(id ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$'),
 trainer text not null check(trainer ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
 member text not null check(member ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
 date text not null check(date ~ '^\d{4}-\d{2}-\d{2}$'),
 time text not null check(time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
 duration int not null check(duration between 15 and 240 and duration%5=0),
 type text not null check(length(type) between 1 and 40),
 location text not null check(length(location)<=80),
 note text not null check(length(note)<=500),
 private_note text not null check(length(private_note)<=1000),
 reminder int not null check(reminder in (0,60,1440)),
 status text not null default 'planned' check(status in ('planned','cancelled')),
 attendance text check(attendance in ('attended','no_show','excused')),
 series text check(series is null or series ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$'),
 revision int not null default 1,
 created_at bigint not null,
 updated_at bigint not null
);
create index appointments_day on fmz_coach_local.appointments(trainer,date,time);
create index appointments_member on fmz_coach_local.appointments(trainer,member,date);

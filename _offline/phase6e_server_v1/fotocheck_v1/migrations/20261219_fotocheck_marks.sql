-- LOCAL durable app only (fotocheck_v1, review fix). When a member last got a review: survives
-- wipe and withdraw so the 14-day limit cannot be reset; holds no photo data. Removed by the sweep.
create table fmz_fotocheck_local.review_marks(
 member text primary key check(member ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
 at bigint not null
);

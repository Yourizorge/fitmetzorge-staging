-- Online ledenlijst voor Beheer: wie heeft een account (naam + e-mail), niets meer.
create table fmz_directory_local.members(
 user_id uuid primary key,
 email text not null check(length(email) between 3 and 320),
 name text not null check(length(name) between 1 and 80),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
revoke all on fmz_directory_local.members from public;

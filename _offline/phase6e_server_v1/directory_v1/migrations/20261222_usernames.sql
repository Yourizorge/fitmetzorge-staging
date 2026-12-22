-- Gebruikersnaam per account: inloggen met naam of e-mail. Alleen kleine letters, cijfers, punt en liggend streepje.
create table fmz_directory_local.usernames(
 username text primary key check(username ~ '^[a-z0-9._]{3,20}$'),
 email text not null unique check(length(email) between 3 and 320),
 created_at timestamptz not null default now()
);
revoke all on fmz_directory_local.usernames from public;

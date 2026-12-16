-- LOCAL durable app only (youri_ai_v1). Separate schema; does NOT alter the frozen
-- candidate migrations. The existing fmz6e_integration_private.outbox is bound to
-- workspace revisions, has a closed kind check ('records_changed','proposal_pending')
-- and an audit trigger that requires a domain request binding, so Youri AI
-- notifications get their own tables instead of changing that contract.
-- Applied once by youri_ai_v1/notify_store.py (sha256 recorded in fmz_youri_local.migrations).
create schema if not exists fmz_youri_local;
comment on schema fmz_youri_local is 'LOCAL synthetic Youri AI notifications, settings, dismissals, push subscriptions and push outbox';
revoke all on schema fmz_youri_local from public;

create table fmz_youri_local.members(
 actor text primary key check(actor ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$'),
 revision bigint not null check(revision>=0),
 settings jsonb check(settings is null or jsonb_typeof(settings)='object'),
 updated_at timestamptz not null default now()
);
create table fmz_youri_local.notifications(
 actor text not null references fmz_youri_local.members(actor),
 key text not null check(key ~ '^[0-9a-f]{64}$'),
 category text not null check(category in ('training','checkin','mijlpaal','motivatie')),
 local_date date not null,
 local_time text not null check(local_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
 zone text not null,
 scheduled_at_ms bigint,
 status text not null check(status in ('planned','delivered','seen','cancelled','missed','skipped')),
 reason text not null,
 channels jsonb not null check(jsonb_typeof(channels)='array'),
 message jsonb not null check(jsonb_typeof(message)='object'),
 history jsonb not null check(jsonb_typeof(history)='array' and jsonb_array_length(history) between 1 and 50),
 created_at timestamptz not null default now(),
 primary key(actor,key)
);
create index notifications_actor_date on fmz_youri_local.notifications(actor,local_date);
create table fmz_youri_local.dismissals(
 actor text not null references fmz_youri_local.members(actor),
 id text not null,
 kind text not null check(kind in ('tip','offer')),
 local_date date not null,
 at_ms bigint not null,
 primary key(actor,id)
);
create table fmz_youri_local.push_subscriptions(
 actor text not null references fmz_youri_local.members(actor),
 id text not null check(id ~ '^[0-9a-f]{64}$'),
 kind text not null check(kind in ('web_push','local_simulated')),
 subscription jsonb,
 at_ms bigint not null,
 primary key(actor,id)
);
-- Clearly separated delivery outbox. Locally only 'queued' -> 'simulated_local' or
-- 'cancelled'. A real sender (later, server-side) would add 'sent'/'failed' states.
create table fmz_youri_local.push_outbox(
 actor text not null references fmz_youri_local.members(actor),
 key text not null check(key ~ '^[0-9a-f]{64}$'),
 notification_key text,
 status text not null check(status in ('queued','simulated_local','cancelled')),
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 history jsonb not null check(jsonb_typeof(history)='array' and jsonb_array_length(history) between 1 and 20),
 created_at timestamptz not null default now(),
 primary key(actor,key)
);

-- Odometer photos and scratch-card rewards. Same access model as the other tables: server-only, service-role key,
-- row level security on, no public policy.

create table if not exists odometer_readings (
  id            text primary key,
  user_id       text not null references app_users (id) on delete cascade,
  vehicle       text not null check (vehicle in ('car', 'two-wheeler')),
  reading       integer not null check (reading >= 0 and reading <= 9999999),
  read_on       date not null,
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  -- Kept only until an administrator has reviewed it, then set to null.
  image         text check (image is null or char_length(image) <= 600000),
  image_sha256  text not null,
  fingerprint   text not null,
  created_at    timestamptz not null default now(),
  reviewed_at   timestamptz
);

create index if not exists odometer_readings_user_idx on odometer_readings (user_id, vehicle, read_on);
create index if not exists odometer_readings_status_idx on odometer_readings (status);
-- The exact same photo can never be sent twice, by anyone.
create unique index if not exists odometer_readings_sha_key on odometer_readings (image_sha256);

alter table odometer_readings enable row level security;

create table if not exists reward_cards (
  id             text primary key,
  user_id        text not null references app_users (id) on delete cascade,
  source_key     text not null,
  reason         text not null,
  created_at     timestamptz not null default now(),
  scratched_at   timestamptz,
  reward_kind    text check (reward_kind in ('points', 'badge', 'offer', 'thanks')),
  reward_points  integer check (reward_points is null or reward_points between 0 and 1000),
  reward_label   text
);

-- One card per thing that earned it.
create unique index if not exists reward_cards_source_key on reward_cards (user_id, source_key);

alter table reward_cards enable row level security;

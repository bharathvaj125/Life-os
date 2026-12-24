-- Personal goals: targets a household sets for itself (fewer units, a lower bill, less CO₂, a habit, a rating,
-- rooftop solar). Progress is worked out from the household's own bills and actions, so only the goal is stored.
-- Same access model as the other tables: server-only, service-role key, row level security on, no public policy.

create table if not exists goals (
  id               text primary key,
  user_id          text not null references app_users (id) on delete cascade,
  kind             text not null check (kind in ('units', 'bill', 'carbon', 'habit', 'rating', 'solar')),
  target           numeric not null check (target >= 0 and target <= 100000),
  baseline         numeric,
  baseline_period  text check (baseline_period is null or baseline_period ~ '^\d{4}-\d{2}$'),
  task_id          text,
  deadline         date not null,
  status           text not null default 'active' check (status in ('active', 'done', 'dropped')),
  created_at       timestamptz not null default now(),
  done_at          timestamptz
);

create index if not exists goals_user_idx on goals (user_id, status);

alter table goals enable row level security;

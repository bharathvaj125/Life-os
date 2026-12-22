-- Claude's look at a proof photo, shown to the administrator beside it. It never awards points by itself.
alter table task_proofs add column if not exists ai_check jsonb;
alter table odometer_readings add column if not exists ai_check jsonb;

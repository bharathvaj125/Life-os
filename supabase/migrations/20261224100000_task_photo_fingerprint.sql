-- Look-alike hash of task proof photos (a 64-bit difference hash worked out on the phone), kept after the photo is
-- deleted. A photo that looks like an earlier one is never approved automatically: a person decides.
alter table public.task_proofs add column if not exists fingerprint text;

-- Campus module: colleges, their students, QR events and campus action logs.
-- Each row keeps the full record in "data" (jsonb); the columns beside it are copies used for lookups and
-- uniqueness. Row level security is on with no policies, like every other table: only the server's service-role
-- key can read or write, and every permission check happens in the service layer.

create table if not exists public.colleges (
  id text primary key,
  domain text not null,
  status text not null check (status in ('pending', 'verified', 'rejected')),
  data jsonb not null,
  created_at timestamptz not null default now()
);
-- Only one verified college per email domain.
create unique index if not exists colleges_verified_domain on public.colleges (domain) where status = 'verified';

create table if not exists public.campus_members (
  user_id text primary key references public.app_users (id) on delete cascade,
  college_id text not null,
  status text not null check (status in ('pending', 'active')),
  data jsonb not null,
  joined_at timestamptz not null default now()
);
create index if not exists campus_members_college on public.campus_members (college_id);

create table if not exists public.campus_events (
  id text primary key,
  college_id text not null,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists campus_events_college on public.campus_events (college_id, created_at desc);

create table if not exists public.campus_logs (
  id text primary key,
  user_id text not null references public.app_users (id) on delete cascade,
  college_id text not null,
  status text not null check (status in ('approved', 'pending', 'rejected')),
  dedupe_key text not null,
  data jsonb not null,
  -- A small JPEG, kept only until the coordinator has reviewed it.
  image text,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index if not exists campus_logs_college on public.campus_logs (college_id, created_at desc);
create index if not exists campus_logs_pending on public.campus_logs (college_id) where status = 'pending';

alter table public.colleges enable row level security;
alter table public.campus_members enable row level security;
alter table public.campus_events enable row level security;
alter table public.campus_logs enable row level security;

-- Photo hashes for task proofs, kept after the photo is deleted, so the same picture cannot be sent twice.
alter table public.task_proofs add column if not exists image_sha256 text;
create index if not exists task_proofs_image_sha256_idx on public.task_proofs (image_sha256);

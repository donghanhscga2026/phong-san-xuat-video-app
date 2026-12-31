-- Quản lý Phòng sản xuất video v1 — Postgres (Neon qua Vercel)
-- Dữ liệu vận hành lưu một nơi duy nhất trong DB của dự án Vercel.

create table if not exists staff (
  id text primary key,
  name text not null,
  role_title text not null,
  dept text not null default '',
  status text not null default '',
  quota_seconds integer not null check (quota_seconds >= 0),
  used_seconds integer not null default 0 check (used_seconds >= 0),
  reset_date date,
  learned_standard boolean not null default false,
  drive_access boolean not null default false,
  skills jsonb not null default '[]'::jsonb,
  familiarity_tags jsonb not null default '[]'::jsonb,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists jobs (
  id bigserial primary key,
  title text not null,
  staff_id text references staff(id) on delete set null,
  stage integer not null check (stage between 1 and 8),
  source text not null default 'Leo',
  target_duration text not null default '',
  actual_duration text not null default '',
  estimated_seconds integer not null default 0 check (estimated_seconds >= 0),
  frame text not null default '',
  deadline text not null default '',
  brief text not null default '',
  doc_links text not null default '',
  scene_plan text not null default '',
  qc_notes text not null default '',
  drive_file_name text not null default '',
  drive_link text not null default '',
  needs_decision boolean not null default false,
  decision_needed text not null default '',
  decision text not null default '',
  decision_by text not null default '',
  decision_at timestamptz,
  required_skills jsonb not null default '[]'::jsonb,
  familiarity_tags jsonb not null default '[]'::jsonb,
  consistency_pack jsonb not null default '{}'::jsonb,
  assignment_reason text not null default '',
  revision_count integer not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists quota_logs (
  id bigserial primary key,
  staff_id text not null references staff(id) on delete cascade,
  job_id bigint references jobs(id) on delete set null,
  seconds integer not null,
  note text not null default '',
  actor text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists standards (
  id bigserial primary key,
  name text not null,
  version text not null default '',
  description text not null default '',
  url text not null default '',
  learned_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists job_history (
  id bigserial primary key,
  job_id bigint not null references jobs(id) on delete cascade,
  actor text not null default '',
  text text not null,
  created_at timestamptz not null default now()
);

create table summary_queue (
  version_id uuid primary key references document_versions on delete cascade,
  user_id uuid not null,
  created_at timestamptz not null default now()
);

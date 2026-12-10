create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table sessions (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  expires_at timestamptz not null
);
create index on sessions (user_id);

create table documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  title text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on documents (user_id);

create table document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents on delete cascade,
  user_id uuid not null references users on delete cascade,
  version int not null,
  filename text not null,
  mime_type text not null,
  size_bytes bigint not null,
  status text not null default 'queued' check (status in ('queued', 'processing', 'ready', 'failed')),
  progress text,
  error text,
  page_count int,
  summary text,
  warning text,
  created_at timestamptz not null default now(),
  unique (document_id, version)
);
create index on document_versions (user_id);

create table chunks (
  id bigserial primary key,
  version_id uuid not null references document_versions on delete cascade,
  user_id uuid not null references users on delete cascade,
  position int not null,
  page_start int,
  page_end int,
  heading text,
  content text not null,
  embedding vector(768) not null,
  tsv tsvector generated always as (to_tsvector('english', coalesce(heading, '') || ' ' || content)) stored
);
create index on chunks (user_id);
create index on chunks (version_id);
create index on chunks using gin (tsv);
create index on chunks using hnsw (embedding vector_cosine_ops);

create table jobs (
  version_id uuid primary key references document_versions on delete cascade,
  user_id uuid not null,
  state text not null default 'queued' check (state in ('queued', 'running')),
  attempts int not null default 0,
  created_at timestamptz not null default now()
);

alter table documents enable row level security;
alter table documents force row level security;
create policy owner_only on documents
  using (user_id = nullif(current_setting('app.user_id', true), '')::uuid)
  with check (user_id = nullif(current_setting('app.user_id', true), '')::uuid);

alter table document_versions enable row level security;
alter table document_versions force row level security;
create policy owner_only on document_versions
  using (user_id = nullif(current_setting('app.user_id', true), '')::uuid)
  with check (user_id = nullif(current_setting('app.user_id', true), '')::uuid);

alter table chunks enable row level security;
alter table chunks force row level security;
create policy owner_only on chunks
  using (user_id = nullif(current_setting('app.user_id', true), '')::uuid)
  with check (user_id = nullif(current_setting('app.user_id', true), '')::uuid);

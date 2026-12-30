-- Files for hosted demonstrations on machines without a lasting disk (STORAGE_DRIVER=database). Unused otherwise.
create table stored_files (key text primary key, mime text not null, data bytea not null, created_at timestamptz not null default now());
alter table stored_files enable row level security;
revoke all on stored_files from public;

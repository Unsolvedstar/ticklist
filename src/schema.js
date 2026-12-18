// Runs at every start, so each statement must be safe to repeat. Sent as one query, which PostgreSQL treats as one
// transaction: the lock makes copies of the app that start together take turns.
export const schema = `
select pg_advisory_xact_lock(727001);

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  expires_at timestamptz not null
);
create index if not exists sessions_user_id on sessions (user_id);

create table if not exists lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);
create index if not exists lists_user_id on lists (user_id);

create table if not exists items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references lists on delete cascade,
  text text not null,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists items_list_id on items (list_id);

create table if not exists rate_limits (
  key text primary key,
  count integer not null,
  resets_at timestamptz not null
);
`;

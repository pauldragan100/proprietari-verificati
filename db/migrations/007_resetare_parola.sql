-- Linkuri de resetare a parolei (trimise pe e-mail). Păstrăm doar hash-ul tokenului.
create table password_resets (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index on password_resets (user_id, created_at desc);

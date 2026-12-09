-- Mesageria internă cumpărător–proprietar. Telefonul nu se afișează; primul contact e aici.
create table conversations (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings(id) on delete cascade,
  buyer_id uuid not null references users(id) on delete cascade,
  owner_id uuid not null references users(id) on delete cascade,
  buyer_read_at timestamptz,
  owner_read_at timestamptz,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (listing_id, buyer_id)
);
create index on conversations (owner_id, last_message_at desc);
create index on conversations (buyer_id, last_message_at desc);

create table messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  sender_id uuid not null references users(id) on delete cascade,
  body text not null,
  status text not null default 'visible' check (status in ('visible', 'held', 'removed')),
  moderation jsonb,
  created_at timestamptz not null default now()
);
create index on messages (conversation_id, created_at);
create index on messages (status) where status = 'held';

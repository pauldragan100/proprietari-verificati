-- Agentul imobiliar virtual (15 dec 2026):
--   * asistentul de căutare: conversația cu cel care caută (cont sau vizitator anonim), păstrată 30 de zile;
--   * răspunsurile automate în numele proprietarului, pornite de el pe fiecare anunț;
--   * evidența costului AI, ca să putem opri totul la plafonul zilnic.

create table assistant_chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  -- Pentru vizitatorii fără cont: amprenta (sha256) cookie-ului pv_asist, niciodată valoarea lui.
  visitor_key text,
  locale text not null default 'ro' check (locale in ('ro', 'en')),
  -- Istoricul trimis modelului (inclusiv blocurile de gândire, păstrate neschimbate) și ce se afișează.
  history jsonb not null default '[]',
  display jsonb not null default '[]',
  turns int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (user_id is not null or visitor_key is not null)
);
create index on assistant_chats (user_id, updated_at desc);
create index on assistant_chats (visitor_key, updated_at desc);
create index on assistant_chats (updated_at);

create table ai_usage (
  id bigserial primary key,
  feature text not null,
  user_id uuid references users(id) on delete set null,
  model text,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  cache_read_tokens int not null default 0,
  cache_write_tokens int not null default 0,
  cost_usd numeric(10, 5) not null default 0,
  created_at timestamptz not null default now()
);
create index on ai_usage (created_at);

-- Răspunsurile automate: pornite explicit de proprietar, pe fiecare anunț.
create table listing_assistant (
  listing_id uuid primary key references listings(id) on delete cascade,
  enabled boolean not null default false,
  -- Ce mai știe proprietarul și vrea să spună (animale, parcare, întreținere, de când e liber…).
  faq text not null default '' check (length(faq) <= 3000),
  updated_at timestamptz not null default now()
);

alter table messages add column auto_reply boolean not null default false;

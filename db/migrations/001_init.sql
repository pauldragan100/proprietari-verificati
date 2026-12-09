-- Schema inițială: conturi, verificare identitate, proprietăți, verificarea proprietății, anunțuri.
create extension if not exists pgcrypto;

create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  full_name text not null,
  phone text,
  phone_verified_at timestamptz,
  role text not null check (role in ('owner', 'buyer', 'admin')),
  status text not null default 'active' check (status in ('active', 'suspended', 'closed')),
  created_at timestamptz not null default now()
);

-- Verificarea identității (KYC). În producție vine de la furnizor (ex. Veriff);
-- noi păstrăm doar rezultatul și un hash al CNP-ului, nu imaginile.
create table identity_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  provider text not null,
  provider_ref text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  verified_name text,
  cnp_hash text,
  note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index on identity_checks (user_id, created_at desc);

-- CNP-uri blocate după rapoarte confirmate (doar hash)
create table banned_identities (
  cnp_hash text primary key,
  reason text not null,
  created_at timestamptz not null default now()
);

create table properties (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references users(id) on delete cascade,
  kind text not null default 'apartament' check (kind in ('apartament', 'casa')),
  address text not null,
  locality text not null default 'București',
  sector text,
  cf_number text not null,
  cf_uat text,
  created_at timestamptz not null default now()
);
create index on properties (owner_id);

-- Verificarea proprietății pe baza extrasului de carte funciară.
create table ownership_checks (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  status text not null default 'submitted'
    check (status in ('submitted', 'manual_review', 'approved', 'rejected')),
  is_co_owner boolean not null default false,
  co_owner_names text,
  co_owners_consent boolean not null default false,
  no_agency_contract boolean not null default false,
  extract_issued_on date,
  ai_result jsonb,
  ai_flags text[] not null default '{}',
  decision_reason text,
  reviewer_id uuid references users(id),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index on ownership_checks (status, created_at);
create index on ownership_checks (property_id, created_at desc);

-- Documentele încărcate (extrasul CF). Se șterg după decizie; păstrăm doar rezultatul.
create table documents (
  id uuid primary key default gen_random_uuid(),
  ownership_check_id uuid not null references ownership_checks(id) on delete cascade,
  filename text not null,
  mime text not null,
  size_bytes int not null,
  sha256 text not null,
  data bytea not null,
  created_at timestamptz not null default now()
);

create table listings (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  owner_id uuid not null references users(id) on delete cascade,
  title text not null,
  description text not null,
  price_eur int not null check (price_eur > 0),
  rooms int not null check (rooms between 1 and 10),
  area_m2 numeric(7,2) not null check (area_m2 > 0),
  floor text,
  year_built int,
  status text not null default 'draft' check (status in ('draft', 'published', 'paused', 'removed')),
  flags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);
create index on listings (status, published_at desc);
create index on listings (owner_id);

create table listing_photos (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings(id) on delete cascade,
  position int not null default 0,
  mime text not null,
  sha256 text not null,
  data bytea not null,
  created_at timestamptz not null default now()
);
create index on listing_photos (listing_id, position);
create index on listing_photos (sha256);

-- Raportări „agent / comision”
create table reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references listings(id) on delete set null,
  reporter_id uuid references users(id) on delete set null,
  reason text not null check (reason in ('agent', 'comision', 'frauda', 'altul')),
  details text,
  status text not null default 'open' check (status in ('open', 'confirmed', 'dismissed')),
  created_at timestamptz not null default now()
);

create table audit_log (
  id bigserial primary key,
  actor_id uuid references users(id) on delete set null,
  action text not null,
  target text,
  meta jsonb,
  created_at timestamptz not null default now()
);

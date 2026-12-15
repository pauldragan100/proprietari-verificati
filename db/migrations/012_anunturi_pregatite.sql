-- Anunțuri pregătite de echipă pentru proprietari care au fost de acord la telefon (15 dec 2026).
-- Echipa pregătește anunțul (opțional pornind de la linkul anunțului proprietarului de pe alt site), îl poate publica
-- cu eticheta „în curs de verificare” și îi trimite proprietarului un link ca să-l preia pe contul lui.

create table staged_listings (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references users(id) on delete set null,
  status text not null default 'draft' check (status in ('draft', 'invited', 'claimed', 'cancelled')),
  source_url text,
  import_note text,
  -- Acordul proprietarului: cine, cum și când a spus „da”.
  owner_name text,
  owner_phone text,
  owner_email text,
  consent_on date,
  consent_method text check (consent_method in ('telefon', 'in_persoana', 'email', 'mesaj')),
  consent_note text,
  -- Locuința
  kind text not null default 'apartament' check (kind in ('apartament', 'casa')),
  county text,
  locality text,
  sector text,
  address text,
  cf_number text,
  cf_uat text,
  -- Anunțul
  mode text not null default 'vanzare' check (mode in ('vanzare', 'inchiriere')),
  title text,
  description text,
  price_eur int,
  rooms int,
  area_m2 numeric(7,2),
  floor text,
  year_built int,
  -- Extrasul CF, dacă echipa l-a obținut deja (se mută în verificarea proprietarului la revendicare).
  extract_filename text,
  extract_sha256 text,
  extract_data bytea,
  -- Linkul pentru proprietar: păstrăm doar hash-ul.
  token_hash text unique,
  token_expires_at timestamptz,
  invited_at timestamptz,
  claimed_by uuid references users(id) on delete set null,
  claimed_at timestamptz,
  listing_id uuid references listings(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on staged_listings (status, updated_at desc);

create table staged_photos (
  id uuid primary key default gen_random_uuid(),
  staged_id uuid not null references staged_listings(id) on delete cascade,
  position int not null default 0,
  mime text not null,
  sha256 text not null,
  data bytea not null,
  thumb bytea,
  dhash bit(64),
  source_url text,
  created_at timestamptz not null default now()
);
create index on staged_photos (staged_id, position);

-- Anunțul a fost pregătit de echipă. Decizia lui Seal (15 dec 2026): echipa îl poate publica imediat, sub contul echipei,
-- cu eticheta „Adăugat de echipă, în curs de verificare” și FĂRĂ insigna „Proprietar verificat” (awaiting_owner).
-- La revendicare anunțul trece pe contul proprietarului; eticheta dispare abia după identitate + extras CF aprobate.
alter table listings add column prepared_by_team boolean not null default false;
alter table listings add column awaiting_owner boolean not null default false;
-- Varianta fără publicare imediată: ciorna intră singură la aprobare când proprietarul e verificat.
alter table listings add column publish_when_verified boolean not null default false;

-- Închiriere, favorite și alerte pe e-mail (după simularea aprobată, 14 dec 2026).

-- Fiecare anunț e de vânzare sau de închiriat; la închiriere prețul e chiria lunară în euro.
alter table listings add column mode text not null default 'vanzare' check (mode in ('vanzare', 'inchiriere'));
create index on listings (mode, status, published_at desc);

create table favorites (
  user_id uuid not null references users(id) on delete cascade,
  listing_id uuid not null references listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

-- O alertă = filtrele unei căutări; când apare un anunț nou care se potrivește, trimitem un e-mail.
create table search_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  mode text not null default 'vanzare' check (mode in ('vanzare', 'inchiriere')),
  sector text,
  rooms int,
  max_price int,
  q text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on search_alerts (active, mode);

-- Ce alerte au primit deja ce anunț (un e-mail per anunț per alertă).
create table alert_deliveries (
  alert_id uuid not null references search_alerts(id) on delete cascade,
  listing_id uuid not null references listings(id) on delete cascade,
  status text not null check (status in ('sent', 'skipped', 'failed')),
  created_at timestamptz not null default now(),
  primary key (alert_id, listing_id)
);

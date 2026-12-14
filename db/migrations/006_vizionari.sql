-- Programări automate pentru vizionări (14 dec 2026):
--   * proprietarul își setează orele (săptămânal + zile libere), vizitatorul rezervă singur un interval liber;
--   * open house: o zi și o oră anume, cu mai mulți vizitatori și limită opțională;
--   * trasee: mai multe vizionări în aceeași zi, în ordinea cu cel mai puțin drum;
--   * notificări în aplicație (și pe e-mail, când e configurat Resend).

-- Coordonatele exacte ale locuinței (din adresă, prin OpenStreetMap). Rămân private:
-- servesc doar la calculul traseului; pe hartă publică apare tot zona aproximativă.
alter table properties add column lat double precision;
alter table properties add column lng double precision;
alter table properties add column geocode_status text check (geocode_status in ('ok', 'approx', 'failed'));
alter table properties add column geocoded_at timestamptz;

-- Setările de vizionare ale unui anunț.
create table viewing_settings (
  listing_id uuid primary key references listings(id) on delete cascade,
  enabled boolean not null default true,
  slot_minutes int not null default 30 check (slot_minutes in (15, 20, 30, 45, 60)),
  buffer_minutes int not null default 0 check (buffer_minutes between 0 and 60),
  -- true: rezervarea e confirmată imediat; false: proprietarul o acceptă sau o refuză.
  auto_confirm boolean not null default true,
  min_notice_hours int not null default 3 check (min_notice_hours between 0 and 72),
  updated_at timestamptz not null default now()
);

-- Orele săptămânale (ora României). weekday: 1 = luni … 7 = duminică; minute de la miezul nopții.
create table viewing_hours (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings(id) on delete cascade,
  weekday int not null check (weekday between 1 and 7),
  start_min int not null check (start_min between 0 and 1439),
  end_min int not null check (end_min between 1 and 1440),
  check (end_min > start_min)
);
create index on viewing_hours (listing_id);

-- Zile în care proprietarul nu poate (concediu, plecat din oraș).
create table viewing_blocked_days (
  listing_id uuid not null references listings(id) on delete cascade,
  day date not null,
  primary key (listing_id, day)
);

create table open_houses (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings(id) on delete cascade,
  owner_id uuid not null references users(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  capacity int check (capacity is null or capacity between 1 and 500),
  note text,
  status text not null default 'scheduled' check (status in ('scheduled', 'cancelled')),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index on open_houses (listing_id, starts_at);

-- Un traseu = mai multe vizionări ale aceluiași vizitator, în aceeași zi.
create table viewing_routes (
  id uuid primary key default gen_random_uuid(),
  visitor_id uuid not null references users(id) on delete cascade,
  day date not null,
  travel_mode text not null default 'masina' check (travel_mode in ('masina', 'pe_jos')),
  plan jsonb,
  created_at timestamptz not null default now()
);
create index on viewing_routes (visitor_id, day);

create table viewings (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings(id) on delete cascade,
  owner_id uuid not null references users(id) on delete cascade,
  visitor_id uuid not null references users(id) on delete cascade,
  kind text not null default 'slot' check (kind in ('slot', 'open_house')),
  open_house_id uuid references open_houses(id) on delete cascade,
  route_id uuid references viewing_routes(id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'confirmed' check (status in ('pending', 'confirmed', 'declined', 'cancelled')),
  note text,
  cancelled_by uuid references users(id) on delete set null,
  cancel_reason text,
  reminded_day_at timestamptz,
  reminded_hour_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check ((kind = 'open_house') = (open_house_id is not null))
);
-- Un interval nu poate fi rezervat de două ori.
create unique index viewings_slot_unique on viewings (listing_id, starts_at)
  where kind = 'slot' and status in ('pending', 'confirmed');
-- Un vizitator se înscrie o singură dată la un open house.
create unique index viewings_open_house_unique on viewings (open_house_id, visitor_id)
  where status in ('pending', 'confirmed');
create index on viewings (owner_id, starts_at);
create index on viewings (visitor_id, starts_at);
create index on viewings (status, starts_at) where status in ('pending', 'confirmed');

-- Notificări în aplicație (clopoțelul din meniu). Textul e salvat în ambele limbi.
create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  kind text not null,
  title_ro text not null,
  title_en text not null,
  body_ro text not null default '',
  body_en text not null default '',
  link text,
  email_status text check (email_status in ('sent', 'skipped', 'failed')),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on notifications (user_id, created_at desc);
create index on notifications (user_id) where read_at is null;

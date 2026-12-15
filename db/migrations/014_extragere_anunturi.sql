-- Extractorul de anunțuri dintr-un link (15 dec 2026): portalul sursă, data și statusul extragerii, plus toate
-- câmpurile găsite care nu au coloană proprie (băi, încălzire, stare, dotări, tipul vânzătorului etc.).
alter table staged_listings add column portal text;
alter table staged_listings add column extracted_at timestamptz;
alter table staged_listings add column extract_status text check (extract_status in ('ok', 'partial', 'blocked', 'error', 'text', 'manual'));
alter table staged_listings add column extra jsonb not null default '{}';
update staged_listings set extract_status = 'manual' where extract_status is null;
create index on staged_listings (source_url);

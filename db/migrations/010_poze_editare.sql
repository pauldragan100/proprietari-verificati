-- Poze re-encodate cu variantă mică și amprentă perceptuală (PV-10, PV-28); istoricul prețului (PV-13).
alter table listing_photos add column thumb bytea;
alter table listing_photos add column dhash bit(64);
alter table listing_photos add column processed_at timestamptz;

create table listing_price_history (
  id bigserial primary key,
  listing_id uuid not null references listings(id) on delete cascade,
  price_eur int not null,
  changed_at timestamptz not null default now()
);
create index on listing_price_history (listing_id, changed_at);
insert into listing_price_history (listing_id, price_eur, changed_at)
select id, price_eur, coalesce(published_at, created_at) from listings;

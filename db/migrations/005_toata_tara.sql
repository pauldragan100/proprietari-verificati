-- Platforma se deschide pentru toată țara (14 dec 2026): fiecare locuință are județ + localitate.
-- Sectoarele rămân doar pentru București.
alter table properties add column county text not null default 'București';
update properties set county = 'Ilfov', locality = 'Ilfov', sector = null where sector = 'Ilfov';
create index on properties (county, locality);

alter table search_alerts add column county text;
update search_alerts set county = 'Ilfov', sector = null where sector = 'Ilfov';
update search_alerts set county = 'București' where sector like 'Sector %';

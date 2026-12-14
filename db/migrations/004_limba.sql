-- Limba preferată a utilizatorului (site în română sau engleză); folosită și la e-mailurile de alertă.
alter table users add column locale text not null default 'ro' check (locale in ('ro', 'en'));

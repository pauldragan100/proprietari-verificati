-- Remedieri după auditul din 15 dec 2026.

-- Amprenta extrasului CF rămâne și după ce PDF-ul se șterge: așa vedem când același document
-- apare la alt cont (PV-06). Nu e o dată personală, doar un hash.
alter table ownership_checks add column document_sha256 text;
update ownership_checks oc set document_sha256 = d.sha256 from documents d where d.ownership_check_id = oc.id;
create index on ownership_checks (document_sha256);
create index on properties ((upper(regexp_replace(cf_number, '\s', '', 'g'))), county);

-- Adresa exactă nu mai pleacă automat la oricine rezervă (PV-03): proprietarul confirmă fiecare cerere,
-- dacă nu alege altfel.
alter table viewing_settings alter column auto_confirm set default false;
update viewing_settings set auto_confirm = false;

-- ADMIN_PASSWORD_RESET se aplică o singură dată pentru aceeași valoare, nu la fiecare pornire (PV-32).
create table admin_password_resets_applied (
  password_hash text primary key,
  applied_at timestamptz not null default now()
);

-- Contul de test creat în producție în timpul auditului (fără date reale).
delete from users where email = 'audit-test-20261215@example.com';

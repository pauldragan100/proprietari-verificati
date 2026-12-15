-- Securitatea conturilor după audit (PV-07, PV-08, PV-18).

-- Sesiuni revocabile: cookie-ul poartă versiunea; o versiune nouă scoate contul de pe toate dispozitivele.
alter table users add column session_version int not null default 0;

-- 2FA (TOTP) pentru administratori, cu coduri de rezervă (doar hash-uri).
alter table users add column totp_secret text;
alter table users add column totp_enabled_at timestamptz;
alter table users add column totp_recovery text[] not null default '{}';

-- Confirmarea adresei de e-mail.
alter table users add column email_verified_at timestamptz;
create table email_verifications (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

-- Limitarea încercărilor (autentificare, înregistrare, resetare, 2FA): pe IP și pe e-mail.
create table auth_attempts (
  id bigserial primary key,
  kind text not null,
  key text not null,
  created_at timestamptz not null default now()
);
create index on auth_attempts (kind, key, created_at desc);

-- Ștergerea contului la cerere (PV-14): 14 zile de grație, apoi datele se șterg definitiv.
alter table users add column deletion_requested_at timestamptz;
alter table ownership_checks drop constraint if exists ownership_checks_reviewer_id_fkey;
alter table ownership_checks add constraint ownership_checks_reviewer_id_fkey foreign key (reviewer_id) references users(id) on delete set null;
-- La ștergerea definitivă păstrăm doar amprente fără date personale, ca un extras reutilizat să fie recunoscut.
create table fraud_fingerprints (
  id bigserial primary key,
  cf_key text,
  county text,
  document_sha256 text,
  reason text not null,
  created_at timestamptz not null default now()
);
create index on fraud_fingerprints (cf_key, county);
create index on fraud_fingerprints (document_sha256);

-- Formularul de contact: întrebări, cereri GDPR, contestații, sesizări de fraudă (PV-14, PV-24, PV-37).
create table contact_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete set null,
  name text not null,
  email text not null,
  kind text not null check (kind in ('general', 'gdpr', 'contestatie', 'frauda')),
  body text not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  admin_note text,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index on contact_requests (status, created_at);

-- Coada de aprobare a anunțurilor (PV-09).
alter table listings drop constraint if exists listings_status_check;
alter table listings add constraint listings_status_check check (status in ('draft', 'pending_review', 'published', 'paused', 'removed'));
alter table listings add column approved_at timestamptz;
alter table listings add column review_reason text;
update listings set approved_at = coalesce(published_at, now()) where published_at is not null;

-- Când poate fi sunat proprietarul pentru apelul video de verificare (PV-01).
alter table identity_checks add column call_pref text;

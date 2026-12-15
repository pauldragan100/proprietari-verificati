-- Căutare fără diacritice (PV-26): „Bucuresti” găsește „București”.
create or replace function pv_fold(t text) returns text language sql immutable parallel safe as
$$ select translate(lower(coalesce(t, '')), 'ăâîșşțţáéíóúü', 'aaissttaeiouu') $$;

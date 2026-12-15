#!/usr/bin/env bash
# Aduce toate datele de pe Render (GET /api/migrare cu MIGRATION_TOKEN) și înlocuiește conținutul bazei locale.
# Înainte face un backup al bazei locale. Totul într-o singură tranzacție: dacă ceva nu merge, nu se schimbă nimic.
set -euo pipefail
set -a; . /etc/pv/bootstrap.env; set +a
RENDER_URL="${RENDER_URL:-https://proprietari-verificati.onrender.com}"
[ -n "${MIGRATION_TOKEN:-}" ] || { echo "MIGRATION_TOKEN lipsește"; exit 1; }
F=/var/lib/pv/import.sql
trap 'rm -f "$F"' EXIT
echo "descarc datele de pe Render…"
# Serviciul gratuit poate dormi: primele încercări îl trezesc.
curl -fsS --retry 5 --retry-delay 30 --retry-all-errors --max-time 1800 \
  -H "Authorization: Bearer $MIGRATION_TOKEN" "$RENDER_URL/api/migrare" -o "$F"
[ "$(tail -n 1 "$F")" = "-- gata" ] || { echo "export incomplet; nu schimb nimic"; exit 1; }
echo "descărcat: $(du -h "$F" | cut -f1)"
bash /opt/pv/repo/deploy/oracle/backup.sh || true
sudo -u postgres psql -q -v ON_ERROR_STOP=1 --single-transaction -d proprietari < "$F"
date -Is > /var/lib/pv/imported
echo "date importate: $(sudo -u postgres psql -tAd proprietari -c 'select count(*) from users') utilizatori, $(sudo -u postgres psql -tAd proprietari -c 'select count(*) from listings') anunțuri"

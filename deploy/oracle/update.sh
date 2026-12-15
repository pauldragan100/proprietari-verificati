#!/usr/bin/env bash
# Rulează la fiecare 2 minute (pv-update.timer): dacă pe GitHub e un commit nou pe main, îl construiește
# într-un dosar separat și trece pe el doar dacă build-ul reușește și site-ul răspunde; altfel revine.
# Tot aici: o nouă mutare a datelor de pe Render când crește numărul din deploy/oracle/RESYNC.
set -euo pipefail
FIRST=0; [ "${1:-}" = "--first-run" ] && FIRST=1
exec 9>/var/lib/pv/update.lock
flock -n 9 || { echo "altă actualizare rulează deja"; exit 0; }
set -a; . /etc/pv/bootstrap.env; set +a
BRANCH="${BRANCH:-main}"
REPO=/opt/pv/repo

# Când actualizarea automată eșuează, ultimele rânduri din jurnal ajung în Render (citibile fără SSH).
report_failure() {
  local rc=$?
  [ "$rc" = 0 ] || [ -z "${MIGRATION_TOKEN:-}" ] || [ -n "${PV_FROM_SETUP:-}" ] && return 0
  journalctl -u pv-update -u pv-web -n 150 --no-pager 2>/dev/null | curl -fsS --max-time 60 -X POST --data-binary @- \
    -H "Authorization: Bearer $MIGRATION_TOKEN" "${RENDER_URL:-https://proprietari-verificati.onrender.com}/api/migrare?ce=jurnal" >/dev/null 2>&1 || true
}
trap report_failure EXIT

as_pv() { runuser -u pv -- bash -c "set -a; . /etc/pv/app.env; set +a; export HOME=/home/pv; $1"; }
git_pv() { runuser -u pv -- git -C "$REPO" "$@"; }
healthy() {
  for _ in $(seq 1 60); do
    curl -fsS -o /dev/null --max-time 10 http://127.0.0.1:3000/ && return 0
    sleep 5
  done
  return 1
}

git_pv fetch -q origin "$BRANCH"
NEW="$(git_pv rev-parse FETCH_HEAD)"
if [ "$(git_pv rev-parse HEAD)" != "$NEW" ]; then
  git_pv reset -q --hard "$NEW"
  # Scriptul însuși s-a putut schimba: îl pornim din nou, în versiunea nouă.
  if [ -z "${PV_REEXEC:-}" ]; then flock -u 9; PV_REEXEC=1 exec bash "$REPO/deploy/oracle/update.sh" "$@"; fi
fi

CUR="$(basename "$(readlink /opt/pv/current 2>/dev/null || echo none)")"
if [ "$CUR" != "$NEW" ]; then
  # Un commit care nu s-a putut construi nu se reîncearcă la fiecare 2 minute; se așteaptă următorul commit.
  [ -f "/var/lib/pv/failed-$NEW" ] && [ "$FIRST" = 0 ] && exit 0
  echo "=== versiune nouă $NEW (era $CUR) $(date -Is) ==="
  REL="/opt/pv/releases/$NEW"
  rm -rf "$REL"
  runuser -u pv -- mkdir -p "$REL"
  git_pv archive "$NEW" | runuser -u pv -- tar -x -C "$REL"
  if ! as_pv "cd '$REL' && NODE_OPTIONS=--max-old-space-size=3072 npm ci --include=dev --no-audit --no-fund && npm run build"; then
    echo "build eșuat pentru $NEW; rămâne versiunea $CUR"
    rm -rf "$REL"
    touch "/var/lib/pv/failed-$NEW"
    exit 1
  fi
  ln -sfn "$REL" /opt/pv/current.tmp && mv -T /opt/pv/current.tmp /opt/pv/current
  systemctl enable pv-web >/dev/null 2>&1
  systemctl restart pv-web
  if healthy; then
    echo "site pornit pe $NEW"
    # Păstrăm versiunea curentă și pe cea dinainte (pentru revenire).
    ls -1dt /opt/pv/releases/*/ | grep -v "$NEW" | tail -n +2 | xargs -r rm -rf
  elif [ "$CUR" != "none" ] && [ -d "/opt/pv/releases/$CUR" ]; then
    echo "site-ul nu răspunde pe $NEW; revin la $CUR"
    ln -sfn "/opt/pv/releases/$CUR" /opt/pv/current.tmp && mv -T /opt/pv/current.tmp /opt/pv/current
    systemctl restart pv-web
    exit 1
  else
    echo "site-ul nu răspunde (vezi: journalctl -u pv-web)"; exit 1
  fi
fi

# Prima instalare: datele de pe Render (o singură dată; schema o creează migrațiile la pornirea site-ului).
if [ "$FIRST" = 1 ] && [ -n "${MIGRATION_TOKEN:-}" ] && [ ! -f /var/lib/pv/imported ]; then
  systemctl stop pv-web
  as_pv "cd /opt/pv/current && npm run db:migrate:prod"
  bash "$REPO/deploy/oracle/import.sh"
  cat "$REPO/deploy/oracle/RESYNC" > /var/lib/pv/resync-done 2>/dev/null || true
  systemctl start pv-web
  healthy || { echo "site-ul nu pornește după import (vezi: journalctl -u pv-web)"; exit 1; }
fi

# Mutare din nou a datelor, la cerere (doar cât timp Render mai merge și MIGRATION_TOKEN e valabil).
WANT="$(cat "$REPO/deploy/oracle/RESYNC" 2>/dev/null || echo 0)"
DONE="$(cat /var/lib/pv/resync-done 2>/dev/null || echo 0)"
if [ -n "${MIGRATION_TOKEN:-}" ] && [ "$WANT" -gt "$DONE" ] 2>/dev/null; then
  echo "=== mutare din nou a datelor ($DONE → $WANT) $(date -Is) ==="
  systemctl stop pv-web
  if bash "$REPO/deploy/oracle/import.sh"; then echo "$WANT" > /var/lib/pv/resync-done; fi
  systemctl start pv-web
fi

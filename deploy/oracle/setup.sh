#!/usr/bin/env bash
# Instalează Proprietari Verificați pe un server Ubuntu 24.04 (Oracle Cloud Always Free).
# Rulează singur la crearea serverului (cloud-init, vezi deploy/oracle/README.md) și se poate rula din nou fără grijă.
#
# Ce face: Node 22, Postgres local cu backup zilnic, Caddy (HTTPS automat), aplicația din GitHub (main),
# actualizare automată la fiecare commit nou, sarcinile orare (cron) și, o singură dată, mutarea
# datelor și a variabilelor de pe Render (prin /api/migrare, cu MIGRATION_TOKEN).
#
# Setările vin din /etc/pv/bootstrap.env:
#   MIGRATION_TOKEN=...      (același ca în Render; fără el pornește cu o bază goală)
#   DOMAIN=...               (opțional; implicit <ip-cu-liniuțe>.sslip.io)
#   RENDER_URL=...           (opțional; implicit https://proprietari-verificati.onrender.com)
set -euo pipefail
exec > >(tee -a /var/log/pv-setup.log) 2>&1
echo "=== setup pornit $(date -Is) ==="

# Jurnalul ajunge și în Render (POST /api/migrare?ce=jurnal), ca să poată fi citit fără SSH.
report() {
  local rc=$?
  echo "=== setup încheiat cu codul $rc $(date -Is) ==="
  [ -n "${MIGRATION_TOKEN:-}" ] || return 0
  tail -c 60000 /var/log/pv-setup.log | curl -fsS --max-time 60 -X POST --data-binary @- \
    -H "Authorization: Bearer $MIGRATION_TOKEN" "${RENDER_URL:-https://proprietari-verificati.onrender.com}/api/migrare?ce=jurnal" >/dev/null 2>&1 || true
}
trap report EXIT

[ "$(id -u)" = 0 ] || { echo "rulează ca root"; exit 1; }
export DEBIAN_FRONTEND=noninteractive
mkdir -p /etc/pv /var/lib/pv /var/backups/pv /opt/pv/releases
touch /etc/pv/bootstrap.env
set -a; . /etc/pv/bootstrap.env; set +a
REPO_URL="${REPO_URL:-https://github.com/pauldragan100/proprietari-verificati.git}"
BRANCH="${BRANCH:-main}"
RENDER_URL="${RENDER_URL:-https://proprietari-verificati.onrender.com}"

# --- memorie de rezervă (build-ul Next.js nu încape în 1 GB) ---
if [ "$(awk '/MemTotal/ {print $2}' /proc/meminfo)" -lt 3000000 ] && ! swapon --show | grep -q /swapfile; then
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q /swapfile /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# --- pachete ---
apt-get update -y
apt-get install -y ca-certificates curl git jq postgresql caddy iptables-persistent unattended-upgrades
if ! node -v 2>/dev/null | grep -q '^v22'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

# --- firewall local (imaginile Oracle blochează tot în afară de SSH) ---
for p in 80 443; do
  iptables -C INPUT -p tcp --dport $p -j ACCEPT 2>/dev/null || iptables -I INPUT -p tcp --dport $p -j ACCEPT
done
netfilter-persistent save

# --- utilizatorul aplicației ---
id pv >/dev/null 2>&1 || useradd --system --create-home --home-dir /home/pv --shell /usr/sbin/nologin pv
chown -R pv:pv /opt/pv

# --- domeniul ---
if [ -z "${DOMAIN:-}" ]; then
  IP="$(curl -fsS https://checkip.amazonaws.com | tr -d '[:space:]')"
  DOMAIN="${IP//./-}.sslip.io"
  echo "DOMAIN=$DOMAIN" >> /etc/pv/bootstrap.env
fi
echo "domeniu: $DOMAIN"

# --- Caddy (HTTPS automat; arată un mesaj cât timp aplicația se instalează) ---
cat > /etc/caddy/Caddyfile <<EOF
$DOMAIN {
	encode zstd gzip
	reverse_proxy 127.0.0.1:3000
	# Doar erorile lui Caddy (aplicația oprită sau încă în instalare); erorile aplicației trec neschimbate.
	handle_errors {
		header Content-Type "text/plain; charset=utf-8"
		respond "Site-ul se pregătește. Revino în câteva minute." 503
	}
}
EOF
systemctl enable --now caddy
systemctl reload caddy || systemctl restart caddy

# --- Postgres ---
systemctl enable --now postgresql
if [ ! -f /etc/pv/db.pass ]; then
  (umask 077; openssl rand -hex 24 > /etc/pv/db.pass)
fi
DBPASS="$(cat /etc/pv/db.pass)"
sudo -u postgres psql -v ON_ERROR_STOP=1 -q <<EOF
DO \$\$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'pv') THEN CREATE ROLE pv LOGIN PASSWORD '$DBPASS';
  ELSE ALTER ROLE pv PASSWORD '$DBPASS'; END IF;
END \$\$;
EOF
sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='proprietari'" | grep -q 1 || sudo -u postgres createdb -O pv proprietari

# --- variabilele de mediu ale aplicației ---
if [ ! -f /etc/pv/app.env ]; then
  ENVJSON='{}'
  if [ -n "${MIGRATION_TOKEN:-}" ]; then
    ENVJSON="$(curl -fsS --retry 5 --retry-delay 30 --retry-all-errors --max-time 120 -H "Authorization: Bearer $MIGRATION_TOKEN" "$RENDER_URL/api/migrare?ce=env")" \
      || { echo "nu am putut citi variabilele de pe Render"; ENVJSON='{}'; }
  fi
  (
    umask 027
    {
      echo "NODE_ENV=production"
      echo "PORT=3000"
      echo "DATABASE_URL=postgres://pv:$DBPASS@127.0.0.1:5432/proprietari"
      echo "SITE_URL=https://$DOMAIN"
      # Între apostrofuri nu se interpretează nimic, nici de systemd, nici de bash (care citește fișierul la build).
      echo "$ENVJSON" | node -e '
        const env = JSON.parse(require("fs").readFileSync(0, "utf8"));
        for (const [k, v] of Object.entries(env)) {
          if (!/^[A-Z0-9_]+$/.test(k) || /[\x27\n\r]/.test(v)) { console.error("sar peste " + k); continue; }
          console.log(k + "=\x27" + v + "\x27");
        }'
    } > /etc/pv/app.env.new
  )
  grep -q '^SESSION_PASSWORD=' /etc/pv/app.env.new || echo "SESSION_PASSWORD=$(openssl rand -hex 32)" >> /etc/pv/app.env.new
  grep -q '^CRON_SECRET=' /etc/pv/app.env.new || echo "CRON_SECRET=$(openssl rand -hex 32)" >> /etc/pv/app.env.new
  chown root:pv /etc/pv/app.env.new && chmod 640 /etc/pv/app.env.new
  mv /etc/pv/app.env.new /etc/pv/app.env
fi

# --- codul ---
if [ ! -d /opt/pv/repo/.git ]; then
  sudo -u pv git clone --branch "$BRANCH" "$REPO_URL" /opt/pv/repo
fi

# --- serviciile systemd ---
cat > /etc/systemd/system/pv-web.service <<'EOF'
[Unit]
Description=Proprietari Verificati (Next.js)
After=network-online.target postgresql.service
Wants=network-online.target
Requires=postgresql.service

[Service]
User=pv
Group=pv
WorkingDirectory=/opt/pv/current
EnvironmentFile=/etc/pv/app.env
ExecStartPre=/usr/bin/npm run db:migrate:prod
ExecStart=/opt/pv/current/node_modules/.bin/next start -H 127.0.0.1 -p 3000
Restart=always
RestartSec=5
TimeoutStartSec=600
NoNewPrivileges=true
ProtectSystem=full
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/pv-update.service <<'EOF'
[Unit]
Description=Proprietari Verificati: actualizare din GitHub
After=network-online.target

[Service]
Type=oneshot
ExecStart=/bin/bash /opt/pv/repo/deploy/oracle/update.sh
EOF
cat > /etc/systemd/system/pv-update.timer <<'EOF'
[Unit]
Description=Verifică GitHub la fiecare 2 minute

[Timer]
OnBootSec=2min
OnUnitInactiveSec=2min

[Install]
WantedBy=timers.target
EOF

cat > /etc/systemd/system/pv-cron.service <<'EOF'
[Unit]
Description=Proprietari Verificati: sarcini orare (remindere, ștergeri programate)

[Service]
Type=oneshot
EnvironmentFile=/etc/pv/app.env
ExecStart=/bin/sh -c 'curl -fsS --max-time 120 -H "Authorization: Bearer $CRON_SECRET" http://127.0.0.1:3000/api/cron/vizionari'
EOF
cat > /etc/systemd/system/pv-cron.timer <<'EOF'
[Unit]
Description=Sarcini orare la minutul 7

[Timer]
OnCalendar=*-*-* *:07:00
Persistent=true

[Install]
WantedBy=timers.target
EOF

cat > /etc/systemd/system/pv-backup.service <<'EOF'
[Unit]
Description=Proprietari Verificati: backup zilnic al bazei de date

[Service]
Type=oneshot
ExecStart=/bin/bash /opt/pv/repo/deploy/oracle/backup.sh
EOF
cat > /etc/systemd/system/pv-backup.timer <<'EOF'
[Unit]
Description=Backup zilnic la 03:15 (ora serverului, UTC)

[Timer]
OnCalendar=*-*-* 03:15:00
Persistent=true

[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload

# --- prima versiune a aplicației + datele de pe Render ---
PV_FROM_SETUP=1 bash /opt/pv/repo/deploy/oracle/update.sh --first-run

systemctl enable --now pv-update.timer pv-cron.timer pv-backup.timer
touch /var/lib/pv/setup-ok
systemctl disable --now pv-setup.timer >/dev/null 2>&1 || true
echo "=== setup terminat $(date -Is): https://$DOMAIN ==="

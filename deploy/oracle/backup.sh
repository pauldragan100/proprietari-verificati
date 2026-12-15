#!/usr/bin/env bash
# Backup al bazei de date în /var/backups/pv (zilnic prin pv-backup.timer și înainte de fiecare import).
# Se păstrează 14 zile. Restaurare: sudo -u postgres pg_restore --clean --if-exists -d proprietari <fișier>
set -euo pipefail
D=/var/backups/pv
mkdir -p "$D"; chmod 700 "$D"
F="$D/proprietari-$(date +%F-%H%M).dump"
sudo -u postgres pg_dump -Fc proprietari > "$F.tmp"
mv "$F.tmp" "$F"; chmod 600 "$F"
find "$D" -name 'proprietari-*.dump' -mtime +14 -delete
echo "backup: $F ($(du -h "$F" | cut -f1))"

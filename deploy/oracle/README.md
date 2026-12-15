# Server propriu pe Oracle Cloud (Always Free)

Ubuntu 24.04 pe o mașină Always Free (Ampere A1 sau AMD E2.1.Micro), în Frankfurt.
Totul se instalează singur din `setup.sh`, pornit de cloud-init la crearea serverului (`cloud-init.sh.example`).

| Ce | Unde |
|---|---|
| Aplicația (Next.js, port 3000 local) | `pv-web.service`, cod în `/opt/pv/current` → `/opt/pv/releases/<commit>` |
| HTTPS | Caddy, `/etc/caddy/Caddyfile`; domeniul implicit e `<ip-cu-liniuțe>.sslip.io` |
| Baza de date | Postgres 16 local, baza `proprietari`, rolul `pv` (parola în `/etc/pv/db.pass`) |
| Variabile de mediu | `/etc/pv/app.env` (aduse o dată de pe Render prin `/api/migrare?ce=env`) |
| Actualizare din GitHub | `pv-update.timer`, la 2 minute: build nou, trece pe el doar dacă pornește; altfel revine |
| Sarcini orare (`/api/cron/vizionari`) | `pv-cron.timer`, la minutul 7 |
| Backup | `pv-backup.timer`, zilnic 03:15 UTC, `/var/backups/pv`, 14 zile |
| Jurnale | `/var/log/pv-setup.log`, `journalctl -u pv-web -u pv-update` |

## Datele de pe Render

Baza gratuită Render nu acceptă conexiuni din afară, așa că datele trec prin aplicație:
`GET /api/migrare` (deschis doar cu `MIGRATION_TOKEN` setat în Render) dă un script SQL cu `COPY`,
dintr-o fotografie consistentă a bazei. `import.sh` îl încarcă într-o singură tranzacție, după un backup.

Pentru o nouă mutare a datelor (de exemplu chiar înainte de a opri Render), crește numărul din `RESYNC`
și fă commit pe `main`: serverul oprește site-ul, importă din nou și îl repornește.

După mutare: golește `MIGRATION_TOKEN` în Render și scoate-l din `/etc/pv/bootstrap.env`.

## Domeniu propriu

Adaugă `DOMAIN=exemplu.ro` în `/etc/pv/bootstrap.env`, pune domeniul în Caddyfile și `SITE_URL` în `app.env`,
apoi `systemctl reload caddy && systemctl restart pv-web`.

# Proprietari Verificați

Platformă de anunțuri imobiliare unde publică **doar proprietarii verificați** (identitate + extras de carte funciară).
Apartamente și case de vânzare și de închiriat în toată România (județ + localitate; sectoare în București). Gratuit la lansare.
Site în română (implicit) și engleză: selectorul RO / EN din antet salvează limba în cookie-ul `lang` și în `users.locale`.
Textele stau în cod ca perechi `L("română", "English")` (`src/lib/i18n.ts`, `getL()` pe server, `useL()` în componentele client).

## Ce face etapa 1

- Conturi pentru proprietari și cumpărători (e-mail + parolă, sesiune criptată în cookie).
- Proprietar: confirmare identitate (manuală până la integrarea KYC), adăugare locuință cu extras CF (PDF din MyEterra),
  declarații (fără contract de intermediere, acordul coproprietarilor).
- Verificare: regula de decizie (`src/lib/verification.ts`) aprobă automat doar când totul se potrivește; orice caz neclar
  merge la revizuire umană. AI-ul nu respinge singur. Extrasul se șterge după decizie.
- Panou de revizuire (`/admin`): extrase CF, identități, anunțuri semnalate automat, raportări „agent / comision”.
- Anunțuri: doar pentru proprietăți verificate, 3–12 poze, filtru de limbaj de agenție, detecție de poze duplicate între conturi,
  maxim 3 anunțuri active.
- Căutare publică cu filtre (zonă, camere, preț) și pagina anunțului cu insigna „Proprietar verificat”.

## Etapa 2 (AI și mesagerie)

- AI-ul (Claude, `src/lib/ai.ts`) citește extrasul CF în fundal: proprietari, cote, sarcini, număr CF, dată, observații.
  Rezultatul apare în panoul de revizuire. Implicit nu aprobă singur nimic; cu `AI_AUTO_APPROVE=true` aprobă cazurile perfecte.
- Asistent AI pentru descrierea anunțului, din notițele proprietarului (max 20 de propuneri pe zi pe cont).
- Mesagerie internă cumpărător–proprietar: reguli care blochează mesajele de agent („am clienți”, „colaborare”, „comision”),
  maxim 10 conversații noi pe zi pe cumpărător, iar AI-ul reține mesajele suspecte pentru revizuire (destinatarul nu le vede).
- Fără `ANTHROPIC_API_KEY` totul funcționează, doar fără AI: cazurile merg la om, asistentul de descriere e ascuns.

## Design și funcții din simulare (14 dec 2026)

- Paleta bleumarin + auriu, font Plus Jakarta Sans.
- Vânzare și închiriere (`listings.mode`; la închiriere prețul e chiria lunară).
- Favorite (inimioara de pe card, pagina `/favorite`).
- Hartă OpenStreetMap pe pagina de căutare, cu poziții aproximative pe sector (adresa exactă nu apare).
- Alerte pe e-mail (`/alerte`): la prima publicare a unui anunț, cei cu alerte potrivite primesc un e-mail prin
  Resend. Trebuie setate `RESEND_API_KEY` și `EMAIL_FROM` (ex. `Proprietari Verificați <alerte@domeniul-tau.ro>`);
  fără ele alertele se salvează, dar nu se trimite nimic.

## Programări automate pentru vizionări (14 dec 2026)

- **Proprietarul** își setează programul la fiecare anunț (`/proprietar/anunt/[id]/vizionari`): ore pe zile ale săptămânii
  (până la 2 intervale pe zi), durata vizionării, pauză, preaviz, zile libere, confirmare automată sau manuală.
- **Cumpărătorul / chiriașul** alege singur ziua și ora din anunț; nu se pot suprapune două vizionări ale aceluiași
  proprietar (blocare în tranzacție). Poate muta sau anula; proprietarul poate accepta, refuza sau anula.
- **Open house**: o zi și o oră, cu limită opțională de vizitatori. Cei care au salvat anunțul la favorite sunt anunțați.
- **Traseu** (`/vizionari/traseu`): până la 6 locuințe în aceeași zi; alegem ordinea cu cel mai puțin drum
  (toate ordinile posibile, `src/lib/route-plan.ts`) și orele libere ale fiecăruia, cu timp de deplasare între ele.
  Se programează toate deodată sau niciuna.
- **Adresa exactă** se vede doar după confirmare. Coordonatele se iau din adresă cu Nominatim (OpenStreetMap, gratuit),
  timpii cu mașina cu OSRM (serverul demo, gratuit); dacă nu răspund, estimăm din distanță.
  Variabile opționale: `GEOCODER_URL`, `OSRM_URL` (`off` = doar estimare).
- **Notificări** în aplicație (clopoțelul), plus e-mail când e configurat Resend. Reamintiri cu o zi și cu 2 ore înainte,
  trimise de `/api/cron/vizionari`, apelat din oră în oră de `.github/workflows/remindere.yml`
  (opțional `CRON_SECRET` în Render + secret cu același nume în GitHub). Fișier `.ics` pentru calendar.

## Etapele următoare

1. La beta: KYC automat (Veriff) și SMS pentru telefon.
2. Hartă, notificări pe e-mail pentru mesaje noi.
3. Instrumentul intern de prospectare (varianta A: omul găsește anunțul, AI-ul scrie mesajul).

## Rulare locală

```bash
cp .env.example .env.local   # completează DATABASE_URL, SESSION_PASSWORD, ADMIN_EMAILS
npm install
npm run db:migrate
npm run dev
```

Contul creat cu un e-mail din `ADMIN_EMAILS` primește rolul de administrator.

Teste: `npm test` (reguli de verificare și potrivirea numelor).

## Găzduire

`render.yaml` descrie site-ul și baza de date pe Render, în Frankfurt.

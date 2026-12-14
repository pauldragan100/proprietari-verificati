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

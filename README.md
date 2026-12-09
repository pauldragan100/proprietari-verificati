# Proprietari Verificați

Platformă de anunțuri imobiliare unde publică **doar proprietarii verificați** (identitate + extras de carte funciară).
MVP: apartamente și case de vânzare în București și Ilfov. Gratuit la lansare.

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

## Etapele următoare

1. Citirea AI a extrasului CF (Claude) în `src/lib/ai.ts`.
2. KYC automat (Veriff) în locul confirmării manuale.
3. SMS pentru telefon, mesagerie internă cu filtru anti-agenți, hartă.
4. Instrumentul intern de prospectare (varianta A: omul găsește anunțul, AI-ul scrie mesajul).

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

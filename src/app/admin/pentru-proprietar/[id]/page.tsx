import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { Badge, Card, Field, inputCls, btnCls } from "@/components/ui";
import { ActionForm, Submit } from "@/components/form";
import { LocationFormFields } from "@/components/location-fields";
import { PhotoInput } from "@/components/photo-input";
import { getStaged, stagedDuplicates, stagedPhotos } from "@/lib/staged";
import { EXTRA_LABELS, pricePerM2, type ExtraFields } from "@/lib/listing-facts";
import { portalFor } from "@/lib/portals";
import { formatPrice } from "@/lib/text";
import { CONSENT_METHODS, EXTRACT_STATUS, stagedProblems } from "@/lib/staged-rules";
import { cancelStaged, deleteStaged, fillStagedFromText, inviteStaged, publishStaged, saveStaged, stagedListingStatus } from "@/app/actions/staged";
import { aiConfigured } from "@/lib/ai";

export const metadata = { title: "Anunț pentru proprietar" };

const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Bucharest" });
const ymd = (d: Date | null) => (d ? new Date(d).toLocaleDateString("sv-SE", { timeZone: "Europe/Bucharest" }) : "");

export default async function Page({ params, searchParams }: PageProps<"/admin/pentru-proprietar/[id]">) {
  await requireUser(["admin"]);
  const { id } = await params;
  const { publicat, completat, t, eroare } = await searchParams;
  const s = await getStaged(id);
  if (!s) notFound();
  const photos = await stagedPhotos(id);
  const [listing] = s.listingId
    ? await sql<{ id: string; status: string; awaitingOwner: boolean; ownerName: string }[]>`
        select l.id, l.status, l.awaiting_owner, u.full_name as owner_name from listings l join users u on u.id = l.owner_id where l.id = ${s.listingId}`
    : [];
  const [claimer] = s.claimedBy ? await sql<{ id: string; fullName: string; email: string }[]>`select id, full_name, email from users where id = ${s.claimedBy}` : [];
  const problems = stagedProblems(s, s.listingId ? Math.max(photos.length, 3) : photos.length);
  const open = s.status === "draft" || s.status === "invited";
  const duplicates = await stagedDuplicates(s);
  const e: ExtraFields = s.extra ?? {};
  const ppm = pricePerM2(s.priceEur, s.areaM2);
  const ND = <span className="text-ink-400">Nedisponibil</span>;
  const val = (v: unknown) => (v == null || v === "" || (Array.isArray(v) && v.length === 0) ? ND : Array.isArray(v) ? v.join(", ") : String(v));
  const extracted: [string, React.ReactNode][] = [
    ["Portal", portalFor(s.sourceUrl).label],
    ["Data extragerii", s.extractedAt ? new Date(s.extractedAt).toLocaleString("ro-RO", { timeZone: "Europe/Bucharest" }) : ND],
    ["Titlu", val(s.title)],
    ["Tip / tranzacție", `${s.kind === "casa" ? "casă" : "apartament"} · ${s.mode === "inchiriere" ? "închiriere" : "vânzare"}`],
    ["Preț", s.priceEur ? formatPrice(s.priceEur, s.mode, "ro") : val(e.originalPrice)],
    ["Preț pe m² (calculat)", ppm ? `${ppm} €/m²${s.mode === "inchiriere" ? " pe lună" : ""}` : ND],
    ["Camere", val(s.rooms)],
    ["Suprafață utilă", s.areaM2 ? `${Number(s.areaM2)} m²` : ND],
    ["Etaj", val(s.floor)],
    ["An construcție", val(s.yearBuilt)],
    ["Județ / localitate / sector", val([s.county, s.locality !== s.county ? s.locality : null, s.sector].filter(Boolean).join(", "))],
    ...(Object.keys(EXTRA_LABELS) as (keyof ExtraFields)[])
      .filter((k) => k !== "photoUrls")
      .map((k) => [EXTRA_LABELS[k], val(e[k])] as [string, React.ReactNode]),
    ["Poze", `${s.listingId ? "pe anunț" : photos.length}${e.photoUrls?.length ? ` (în pagina sursă: ${e.photoUrls.length})` : ""}`],
  ];
  const editableContent = open && !s.listingId;

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link href="/admin/pentru-proprietar" className="text-sm underline">← Anunțuri pentru proprietari</Link>
        <h1 className="text-[26px] font-extrabold tracking-[-0.01em]">{s.title || "Anunț pentru proprietar"}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-600">
          <Badge tone={s.status === "claimed" ? "green" : s.status === "cancelled" ? "red" : s.status === "invited" ? "amber" : "stone"}>
            {{ draft: "în lucru", invited: "link trimis", claimed: "preluat de proprietar", cancelled: "anulat" }[s.status]}
          </Badge>
          {listing && (
            <Badge tone={listing.status === "published" ? "green" : "stone"}>
              anunț {listing.status === "published" ? "publicat" : listing.status}{listing.awaitingOwner ? ", în curs de verificare" : ", proprietar verificat"}
            </Badge>
          )}
          {s.sourceUrl && <a href={s.sourceUrl} target="_blank" rel="noreferrer noopener" className="break-all underline">{s.sourceUrl}</a>}
        </div>
        {s.extractStatus && <Badge tone={EXTRACT_STATUS[s.extractStatus].tone}>{EXTRACT_STATUS[s.extractStatus].t}</Badge>}
        {s.importNote && <p className="rounded-xl bg-ink-50 px-3 py-2 text-sm text-ink-700">{s.importNote}</p>}
      </div>

      {publicat === "1" && listing && (
        <p role="status" className="rounded-xl border border-gold-200 bg-gold-50 px-4 py-3 text-sm font-bold text-navy-700">
          Anunțul e publicat cu eticheta „Adăugat de echipă, în curs de verificare”. Mesajele cumpărătorilor vin în contul tău până îl preia proprietarul.{" "}
          <Link href={`/anunturi/${listing.id}`} className="underline">Vezi anunțul</Link>
        </p>
      )}

      {(completat === "ai" || completat === "reguli") && (
        <p role="status" className="rounded-xl border border-gold-200 bg-gold-50 px-4 py-3 text-sm font-bold text-navy-700">
          {completat === "ai"
            ? "Am completat câmpurile din textul lipit, cu AI. Verifică fiecare câmp (mai ales prețul, zona și descrierea) înainte să publici."
            : "Cheia AI nu e setată încă, așa că am completat doar ce am găsit cu reguli simple (preț în euro, camere, suprafață, etaj, zonă, telefon). Verifică și completează restul."}
        </p>
      )}

      {e.sellerType === "agentie" && (
        <Card className="border-red-200 bg-red-50 text-sm text-red-900">
          Anunțul sursă pare publicat de o agenție{e.agencyName ? ` (${e.agencyName})` : ""}. Pe platformă publicăm doar cu acordul
          proprietarului, nu al agentului: vorbește direct cu proprietarul înainte să publici.
        </Card>
      )}

      {duplicates.length > 0 && (
        <Card className="space-y-1 border-amber-200 bg-amber-50 text-sm text-amber-900">
          <b>Posibile dubluri:</b>
          <ul className="list-disc pl-5">
            {duplicates.map((d) => (
              <li key={d.href}>{d.why}: <Link href={d.href} className="underline">{d.title || "(fără titlu)"}</Link></li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Date extrase</h2>
          {(s.listingId || photos.length > 0) && (
            <a href={`/api/admin/pregatite/${s.id}/poze`} className="text-sm underline">Descarcă pozele (ZIP)</a>
          )}
        </div>
        <p className="text-xs text-ink-600">Ce nu apare în sursă rămâne „Nedisponibil”; nu completăm nimic din presupuneri. Corectezi mai jos.</p>
        <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
          {extracted.map(([k, v]) => (
            <div key={k} className="flex gap-2 border-b border-ink-100 py-1">
              <dt className="w-44 shrink-0 text-ink-600">{k}</dt>
              <dd className="min-w-0 break-words">{v}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {editableContent && (
        <Card className="space-y-3">
          <h2 className="text-lg font-semibold">Completează din textul anunțului</h2>
          <p className="text-sm text-ink-600">
            Pe telefon: deschide anunțul proprietarului, ține apăsat pe text → Selectează tot → Copiază, apoi lipește aici.
            {aiConfigured() ? " Îl citește AI-ul și completează câmpurile de mai jos." : " Fără cheia AI completăm doar prețul, camerele, suprafața, etajul și zona."}
            {" "}Câmpurile găsite înlocuiesc ce e scris acum; restul rămân.
          </p>
          <ActionForm action={fillStagedFromText}>
            <input type="hidden" name="id" value={s.id} />
            <textarea name="pasted" rows={6} maxLength={20000} required className={inputCls} placeholder="Lipește aici textul copiat din anunț" />
            <Submit>Completează câmpurile</Submit>
          </ActionForm>
        </Card>
      )}

      {claimer && (
        <Card className="space-y-1 text-sm">
          <p>
            Preluat de <Link href={`/admin/utilizator/${claimer.id}`} className="font-bold underline">{claimer.fullName}</Link> ({claimer.email}) pe{" "}
            {s.claimedAt && new Date(s.claimedAt).toLocaleString("ro-RO", { timeZone: "Europe/Bucharest" })}.
          </p>
          <p className="text-ink-600">Extrasul CF și identitatea lui sunt acum în coada obișnuită din <Link href="/admin" className="underline">Revizuire</Link>. Eticheta „în curs de verificare” dispare singură după aprobare.</p>
        </Card>
      )}

      {open && problems.length > 0 && (
        <Card className="border-amber-200 bg-amber-50 text-sm text-amber-900">
          <b>Mai lipsesc înainte de publicare sau de trimiterea linkului:</b> {problems.join("; ")}.
        </Card>
      )}

      {open && (
        <ActionForm key={typeof t === "string" ? t : "form"} action={saveStaged} encType="multipart/form-data" className="space-y-6">
          <input type="hidden" name="id" value={s.id} />
          <Card className="space-y-4">
            <h2 className="text-lg font-semibold">1. Acordul proprietarului</h2>
            <p className="text-sm text-ink-600">Rămâne ca dovadă în caz de reclamație. Notează exact ce a acceptat (ex. „pregătiți și publicați anunțul, preț 650 €/lună, pozele de pe imobiliare.ro”).</p>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Nume proprietar"><input name="ownerName" defaultValue={s.ownerName ?? ""} className={inputCls} /></Field>
              <Field label="Telefon"><input name="ownerPhone" type="tel" defaultValue={s.ownerPhone ?? ""} placeholder="07xxxxxxxx" className={inputCls} /></Field>
              <Field label="E-mail (opțional)" hint="Dacă e setat Resend, îi trimitem și linkul."><input name="ownerEmail" type="email" defaultValue={s.ownerEmail ?? ""} className={inputCls} /></Field>
              <Field label="Data acordului"><input name="consentOn" type="date" defaultValue={ymd(s.consentOn) || today()} max={today()} className={inputCls} /></Field>
              <Field label="Cum și-a dat acordul">
                <select name="consentMethod" defaultValue={s.consentMethod ?? "telefon"} className={inputCls}>
                  {Object.entries(CONSENT_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Ce a acceptat proprietarul"><textarea name="consentNote" rows={2} defaultValue={s.consentNote ?? ""} className={inputCls} /></Field>
          </Card>

          <Card className="space-y-4">
            <h2 className="text-lg font-semibold">2. Locuința</h2>
            {editableContent ? (
              <>
                <Field label="Tip locuință">
                  <select name="kind" defaultValue={s.kind} className={inputCls}>
                    <option value="apartament">Apartament</option>
                    <option value="casa">Casă</option>
                  </select>
                </Field>
                <LocationFormFields county={s.county} sector={s.sector} locality={s.locality} />
              </>
            ) : (
              <p className="text-sm text-ink-600">Tipul și zona se schimbă din anunțul publicat.</p>
            )}
            <Field label="Adresa completă" hint="Nu apare în anunț; o folosim la verificare și la vizionări.">
              <input name="address" defaultValue={s.address ?? ""} className={inputCls} placeholder="Str. Exemplu nr. 10, bl. A2, sc. 1, ap. 14" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Numărul cărții funciare (dacă îl știi)" hint="Proprietarul îl poate completa și el."><input name="cfNumber" defaultValue={s.cfNumber ?? ""} className={inputCls} /></Field>
              <Field label="UAT (opțional)"><input name="cfUat" defaultValue={s.cfUat ?? ""} className={inputCls} /></Field>
            </div>
            <Field label="Extras CF (opțional)" hint={s.hasExtract ? `Atașat: ${s.extractFilename}. Încarcă altul doar ca să-l înlocuiești.` : "Dacă îl ai deja din MyEterra; altfel îl încarcă proprietarul."}>
              <input name="extract" type="file" accept="application/pdf" className="block text-sm" />
            </Field>
          </Card>

          <Card className="space-y-4">
            <h2 className="text-lg font-semibold">3. Anunțul</h2>
            {editableContent ? (
              <>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Tip anunț">
                    <select name="mode" defaultValue={s.mode} className={inputCls}>
                      <option value="vanzare">Vânzare</option>
                      <option value="inchiriere">Închiriere</option>
                    </select>
                  </Field>
                  <Field label="Preț / chirie lunară (EUR)"><input name="priceEur" type="number" inputMode="numeric" defaultValue={s.priceEur ?? ""} className={inputCls} /></Field>
                  <Field label="Camere"><input name="rooms" type="number" min={1} max={10} defaultValue={s.rooms ?? ""} className={inputCls} /></Field>
                  <Field label="Suprafață utilă (m²)"><input name="areaM2" type="number" step="0.01" defaultValue={s.areaM2 ? Number(s.areaM2) : ""} className={inputCls} /></Field>
                  <Field label="Etaj"><input name="floor" defaultValue={s.floor ?? ""} className={inputCls} placeholder="3/8" /></Field>
                  <Field label="An construcție"><input name="yearBuilt" type="number" defaultValue={s.yearBuilt ?? ""} className={inputCls} /></Field>
                </div>
                <Field label="Titlu (10–100 de caractere)"><input name="title" maxLength={100} defaultValue={s.title ?? ""} className={inputCls} /></Field>
                <Field label="Descriere (minim 80 de caractere)" hint="Scoate telefoane, linkuri și formulări de agenție: altfel anunțul apare cu semnale.">
                  <textarea name="description" rows={10} defaultValue={s.description ?? ""} className={inputCls} />
                </Field>
                <div className="space-y-2">
                  <p className="text-[13px] font-bold text-ink-600">Fotografii ({photos.length}, minim 3, maxim 12)</p>
                  {photos.length > 0 && (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {photos.map((p, i) => (
                        <div key={p.id} className="space-y-1 rounded-xl border border-ink-200 p-2 text-xs">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={`/api/foto-pregatita/${p.id}?m=1`} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" />
                          <label className="flex items-center gap-1"><input type="radio" name="cover" value={p.id} defaultChecked={i === 0} /> copertă</label>
                          <label className="flex items-center gap-1"><input type="checkbox" name="removePhoto" value={p.id} /> șterge</label>
                        </div>
                      ))}
                    </div>
                  )}
                  <label className="flex cursor-pointer flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-ink-300 bg-white p-5 text-center hover:border-navy-700">
                    <b>Adaugă poze din telefon</b>
                    <span className="text-xs text-ink-600">
                      Poți alege mai multe deodată din galerie (până la 12 în total). Le micșorăm automat. Pozele salvate din anunțul de pe alt site
                      pot avea watermark: dacă da, cere-i proprietarului pozele originale.
                    </span>
                    <div className="w-full max-w-full overflow-hidden"><PhotoInput max={Math.max(1, 12 - photos.length)} /></div>
                  </label>
                  <p className="text-xs text-ink-600">După ce alegi pozele, apasă „Salvează” mai jos.</p>
                </div>
              </>
            ) : listing ? (
              <p className="text-sm">
                Anunțul e creat: <Link href={`/anunturi/${listing.id}`} className="underline">vezi anunțul</Link>
                {!s.claimedAt && <> · <Link href={`/proprietar/anunt/${listing.id}/editare`} className="underline">modifică textul, prețul sau pozele</Link></>}
              </p>
            ) : null}
          </Card>
          <Submit>Salvează</Submit>
        </ActionForm>
      )}

      {open && !s.listingId && (
        <Card className="space-y-3">
          <h2 className="text-lg font-semibold">4. Publică acum</h2>
          <p className="text-sm text-ink-600">
            Anunțul apare imediat, sub contul tău, cu eticheta „Adăugat de echipă, în curs de verificare” și fără insigna „Proprietar verificat”.
            Mesajele și cererile de vizionare vin la tine până când proprietarul preia anunțul.
          </p>
          <ActionForm action={publishStaged}>
            <input type="hidden" name="id" value={s.id} />
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="confirm" className="mt-1" />
              <span>Proprietarul a fost de acord să publicăm anunțul acum, cu datele de mai sus.</span>
            </label>
            <Submit variant="accent">Publică cu eticheta „în curs de verificare”</Submit>
          </ActionForm>
        </Card>
      )}

      {listing && !s.claimedAt && listing.status !== "removed" && (
        <Card className="flex flex-wrap items-center gap-2">
          <span className="flex-1 text-sm">Anunțul publicat de echipă</span>
          <form action={stagedListingStatus} className="flex gap-2">
            <input type="hidden" name="id" value={s.id} />
            {listing.status === "published" ? (
              <button name="status" value="paused" className={btnCls("ghost")}>Pune pe pauză</button>
            ) : (
              <button name="status" value="published" className={btnCls("ghost")}>Publică din nou</button>
            )}
          </form>
        </Card>
      )}

      {open && (
        <Card className="space-y-3">
          <h2 className="text-lg font-semibold">5. Linkul pentru proprietar</h2>
          <p className="text-sm text-ink-600">
            Proprietarul deschide linkul, își face cont, verifică anunțul, încarcă extrasul CF (dacă nu l-ai atașat tu) și cere apelul de
            identitate. {s.status === "invited" && s.invitedAt && `Ultimul link generat: ${new Date(s.invitedAt).toLocaleString("ro-RO", { timeZone: "Europe/Bucharest" })}. Un link nou îl oprește pe cel vechi.`}
          </p>
          <ActionForm action={inviteStaged}>
            <input type="hidden" name="id" value={s.id} />
            <Submit>{s.status === "invited" ? "Generează alt link" : "Generează linkul"}</Submit>
          </ActionForm>
        </Card>
      )}

      {s.status !== "claimed" && (
        <form action={deleteStaged} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="id" value={s.id} />
          {eroare === "confirma" && <span className="text-sm font-semibold text-red-700">Bifează confirmarea.</span>}
          <label className="flex items-center gap-2 text-sm text-ink-600">
            <input type="checkbox" name="confirm" /> Șterge definitiv din istoric (și anunțul de pe site, dacă e publicat de echipă)
          </label>
          <button className={btnCls("ghost")}>Șterge definitiv</button>
        </form>
      )}

      {s.status !== "claimed" && s.status !== "cancelled" && (
        <form action={cancelStaged} className="flex flex-wrap items-center gap-3 border-t border-ink-200 pt-5">
          <input type="hidden" name="id" value={s.id} />
          <span className="text-sm text-ink-600">Proprietarul s-a răzgândit? Anularea scoate anunțul de pe site și șterge pozele, extrasul și datele de contact.</span>
          <button className={btnCls("danger")}>Anulează</button>
        </form>
      )}
    </div>
  );
}

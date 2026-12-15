import Link from "next/link";
import { notFound } from "next/navigation";
import { CONSENT_METHODS } from "@/lib/staged-rules";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { Badge, Card, inputCls } from "@/components/ui";
import { StatusBadge } from "@/components/badges";
import { placeText } from "@/lib/ro-geo";
import { decideOwnershipCheck, rerunAi } from "@/app/actions/admin";
import { aiConfigured } from "@/lib/ai";
import { hasConflicts, ownershipConflicts } from "@/lib/owner";
import { namesMatch } from "@/lib/text";

type Case = {
  id: string;
  status: string;
  aiFlags: string[];
  aiResult: Record<string, unknown> | null;
  isCoOwner: boolean;
  coOwnerNames: string | null;
  noAgencyContract: boolean;
  createdAt: Date;
  fullName: string;
  email: string;
  phone: string | null;
  identityStatus: string | null;
  identityName: string | null;
  kind: string;
  address: string;
  county: string;
  locality: string | null;
  sector: string | null;
  cfNumber: string;
  cfUat: string | null;
};

export default async function Page({ params, searchParams }: PageProps<"/admin/caz/[id]">) {
  await requireUser(["admin"]);
  const { id } = await params;
  const { eroare } = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [c] = await sql<Case[]>`
    select oc.id, oc.status, oc.ai_flags, oc.ai_result, oc.is_co_owner, oc.co_owner_names, oc.no_agency_contract, oc.created_at,
           u.full_name, u.email, u.phone, ic.status as identity_status, ic.verified_name as identity_name,
           p.kind, p.address, p.county, p.locality, p.sector, p.cf_number, p.cf_uat
    from ownership_checks oc
    join users u on u.id = oc.user_id
    join properties p on p.id = oc.property_id
    left join lateral (select * from identity_checks i where i.user_id = u.id order by created_at desc limit 1) ic on true
    where oc.id = ${id}`;
  if (!c) notFound();
  const docs = await sql<{ id: string; filename: string; sizeBytes: number }[]>`
    select id, filename, size_bytes from documents where ownership_check_id = ${id}`;
  // Anunț pregătit de echipă pentru această locuință: acordul dat la telefon, de comparat cu persoana din apel.
  const [staged] = await sql<{ id: string; ownerName: string | null; consentOn: Date | null; consentMethod: string | null; consentNote: string | null }[]>`
    select s.id, s.owner_name, s.consent_on, s.consent_method, s.consent_note from staged_listings s
    join listings l on l.id = s.listing_id join ownership_checks oc on oc.property_id = l.property_id
    where oc.id = ${id} limit 1`;
  const open = c.status === "submitted" || c.status === "manual_review";
  const conflicts = await ownershipConflicts(c.id);
  const conflict = hasConflicts(conflicts);
  const nameDiffers = c.identityName ? !namesMatch(c.identityName, c.fullName) : false;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">Caz: {c.fullName}</h1>
          <StatusBadge status={c.status} />
        </div>
        <div className="flex flex-wrap gap-1">{c.aiFlags.map((f) => <Badge key={f} tone="amber">{f}</Badge>)}</div>

        {(conflict || nameDiffers) && (
          <div className="space-y-2 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900" role="alert">
            <p className="font-bold">Semnale de impersonare: verifică înainte să aprobi.</p>
            {conflicts.sameCf.length > 0 && (
              <div>
                <p>Aceeași carte funciară ({c.cfNumber}, {c.county}) apare și la alte conturi:</p>
                <ul className="list-disc pl-5">
                  {conflicts.sameCf.map((o, i) => (
                    <li key={i}>{o.fullName} · {o.email} · {({ submitted: "trimis", manual_review: "în revizuire", approved: "verificat", rejected: "respins" } as Record<string, string>)[o.status ?? ""] ?? "fără verificare"}</li>
                  ))}
                </ul>
              </div>
            )}
            {conflicts.sameDocument > 0 && <p>Exact același PDF a fost folosit de alt cont ({conflicts.sameDocument} caz/cazuri).</p>}
            {conflicts.deletedAccounts > 0 && <p>Același CF sau PDF a apărut la {conflicts.deletedAccounts} cont(uri) șters(e) între timp.</p>}
            {nameDiffers && <p>Numele declarat „{c.identityName}” nu corespunde numelui contului „{c.fullName}”.</p>}
            <p>Extrasul CF „pentru informare” îl poate cere oricine. Doar extrasul nu dovedește că persoana e proprietarul.</p>
          </div>
        )}

        {staged && (
          <Card className="space-y-1 text-sm">
            <h2 className="font-semibold">Anunț pregătit de echipă</h2>
            <p>
              Acord de la <b>{staged.ownerName}</b> {staged.consentMethod ? CONSENT_METHODS[staged.consentMethod as keyof typeof CONSENT_METHODS] : ""}
              {staged.consentOn && `, pe ${new Date(staged.consentOn).toLocaleDateString("ro-RO", { timeZone: "Europe/Bucharest" })}`}
              {staged.consentNote && `: „${staged.consentNote}”`}. <Link href={`/admin/pentru-proprietar/${staged.id}`} className="underline">Detalii</Link>
            </p>
            <p className="text-ink-600">Verifică că persoana din cont e aceeași cu care ai vorbit și că apare în extras.</p>
          </Card>
        )}

        <Card className="space-y-3 text-sm">
          <h2 className="font-semibold">Ce verifici în extras</h2>
          <ol className="list-decimal space-y-1 pl-5 text-ink-700">
            <li>Partea a II-a: <strong>{c.identityName ?? c.fullName}</strong> apare printre proprietari?</li>
            <li>Numărul CF din extras e <strong>{c.cfNumber}</strong>{c.cfUat ? ` (UAT ${c.cfUat})` : ""}?</li>
            <li>Adresa din extras corespunde cu: <strong>{c.address}</strong>?</li>
            <li>Data emiterii: în ultimele 30 de zile?</li>
            <li>Partea a III-a: ipoteci, sechestre, litigii? (nu blochează, dar notează)</li>
            <li>Semnătura electronică ANCPI e validă? Deschide PDF-ul întâi în vizualizatorul browserului; pentru semnătură, descarcă-l și deschide-l în Adobe Reader cu JavaScript dezactivat (Preferințe → JavaScript).</li>
            <li>Dacă e neclar, poți comanda tu extrasul din MyEterra (20 lei) pentru comparație.</li>
          </ol>
        </Card>

        <AiPanel result={c.aiResult} caseId={c.id} open={open && docs.length > 0} />

        {docs.length > 0 ? (
          docs.map((d) => (
            <div key={d.id} className="space-y-2">
              <a href={`/api/documente/${d.id}`} target="_blank" rel="noreferrer" className="text-sm font-medium text-navy-700 underline">
                Deschide {d.filename} ({Math.round(d.sizeBytes / 1024)} KB) într-o filă nouă
              </a>
              <iframe src={`/api/documente/${d.id}`} className="h-[70vh] w-full rounded-lg border border-ink-200 bg-white" title="Extras CF" />
            </div>
          ))
        ) : (
          <p className="text-sm text-ink-600">Documentul a fost șters după decizie.</p>
        )}

      </div>

      <aside className="space-y-4">
        <Card className="space-y-1 text-sm">
          <p><span className="text-ink-500">Cont:</span> {c.fullName}</p>
          <p><span className="text-ink-500">E-mail:</span> {c.email}</p>
          <p><span className="text-ink-500">Telefon:</span> {c.phone ?? "–"}</p>
          <p><span className="text-ink-500">Nume din buletin:</span> {c.identityName ?? "netrimis"} {c.identityStatus && <StatusBadge status={c.identityStatus} />}</p>
          <p><span className="text-ink-500">Locuință:</span> {c.kind}, {placeText(c, "ro")}</p>
          <p><span className="text-ink-500">Coproprietari:</span> {c.isCoOwner ? c.coOwnerNames : "nu"}</p>
          <p><span className="text-ink-500">Fără contract de intermediere:</span> {c.noAgencyContract ? "declarat" : "nu"}</p>
        </Card>

        {open && (
          <Card>
            <form action={decideOwnershipCheck} className="space-y-3">
              <input type="hidden" name="id" value={c.id} />
              {eroare === "motiv" && <p className="text-sm text-red-700">Scrie motivul respingerii; proprietarul îl vede.</p>}
              {eroare === "conflict" && <p className="text-sm font-semibold text-red-700">Bifează că ai lămurit semnalele de impersonare înainte să aprobi.</p>}
              {eroare === "dovada" && <p className="text-sm font-semibold text-red-700">Scrie cum ai verificat actul de identitate (minim 10 caractere).</p>}
              {c.identityStatus === "pending" && (
                <div className="space-y-2 rounded-lg bg-ink-50 p-3">
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" name="approveIdentity" className="mt-1" />
                    <span>Am văzut actul de identitate al persoanei (apel video cu actul în mână) și confirm identitatea ({c.identityName})</span>
                  </label>
                  <input name="identityEvidence" aria-label="Cum ai verificat actul" placeholder="ex. apel video 15 dec, act văzut, nume identic" className={inputCls} />
                  <p className="text-xs text-ink-500">Fără această bifă, identitatea rămâne neconfirmată și proprietarul nu poate publica. Nu nota seria sau CNP-ul.</p>
                </div>
              )}
              {conflict && (
                <label className="flex items-start gap-2 text-sm text-red-900">
                  <input type="checkbox" name="confirmConflict" className="mt-1" />
                  <span>Am lămurit de ce același CF / document apare la alt cont (ex. coproprietar confirmat)</span>
                </label>
              )}
              <textarea name="reason" rows={3} className={inputCls} placeholder="Motivul (obligatoriu la respingere; îl vede proprietarul)" />
              <div className="flex gap-2">
                <button name="decision" value="approved" className="rounded-xl font-bold bg-navy-700 px-4 py-2 text-sm font-medium text-white">
                  Verificat
                </button>
                <button name="decision" value="rejected" className="rounded-xl font-bold bg-red-700 px-4 py-2 text-sm font-medium text-white">
                  Respins
                </button>
              </div>
              <p className="text-xs text-ink-500">După decizie, extrasul se șterge automat. Păstrăm doar rezultatul, numărul CF și data.</p>
            </form>
          </Card>
        )}
      </aside>
    </div>
  );
}

type Analysis = {
  owners?: string[];
  ownershipShares?: string[];
  encumbrances?: string[];
  cfNumber?: string | null;
  uat?: string | null;
  address?: string | null;
  issuedOn?: string | null;
  isLandRegistryExtract?: boolean;
  signatureMentioned?: boolean;
  concerns?: string[];
};

function AiPanel({ result, caseId, open }: { result: Record<string, unknown> | null; caseId: string; open: boolean }) {
  const a = (result?.analysis ?? null) as Analysis | null;
  return (
    <Card className="space-y-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">Ce a citit AI-ul</h2>
        {open && aiConfigured() && (
          <form action={rerunAi}>
            <input type="hidden" name="id" value={caseId} />
            <button className="rounded-xl font-bold border border-ink-300 px-3 py-1 text-xs">Citește din nou</button>
          </form>
        )}
      </div>
      {!aiConfigured() && <p className="text-ink-600">AI-ul nu e configurat (lipsește ANTHROPIC_API_KEY). Verifici manual.</p>}
      {aiConfigured() && !a && <p className="text-ink-600">Încă nicio citire (rulează în fundal, câteva zeci de secunde) sau citirea a eșuat.</p>}
      {a && (
        <dl className="grid grid-cols-[160px_1fr] gap-x-3 gap-y-1">
          <dt className="text-ink-500">Extras CF valid ca formă</dt><dd>{a.isLandRegistryExtract ? "da" : "NU"}</dd>
          <dt className="text-ink-500">Nr. CF / UAT</dt><dd>{a.cfNumber ?? "–"} {a.uat ? `· ${a.uat}` : ""}</dd>
          <dt className="text-ink-500">Adresa</dt><dd>{a.address ?? "–"}</dd>
          <dt className="text-ink-500">Emis la</dt><dd>{a.issuedOn ?? "–"}</dd>
          <dt className="text-ink-500">Proprietari</dt>
          <dd>{(a.owners ?? []).map((o, i) => <div key={i}>{o}{a.ownershipShares?.[i] ? ` (${a.ownershipShares[i]})` : ""}</div>)}</dd>
          <dt className="text-ink-500">Sarcini</dt><dd>{a.encumbrances?.length ? a.encumbrances.join("; ") : "niciuna"}</dd>
          <dt className="text-ink-500">Semnătură menționată</dt><dd>{a.signatureMentioned ? "da" : "nu"}</dd>
          <dt className="text-ink-500">Observații</dt><dd>{a.concerns?.length ? a.concerns.join("; ") : "–"}</dd>
        </dl>
      )}
      <p className="text-xs text-ink-500">AI-ul doar citește și semnalează. Decizia e a ta; semnătura electronică o verifici în Adobe Reader, cu JavaScript dezactivat.</p>
    </Card>
  );
}

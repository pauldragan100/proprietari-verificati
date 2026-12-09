import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { Badge, Card, StatusBadge, inputCls } from "@/components/ui";
import { decideOwnershipCheck } from "@/app/actions/admin";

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
  sector: string;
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
           p.kind, p.address, p.sector, p.cf_number, p.cf_uat
    from ownership_checks oc
    join users u on u.id = oc.user_id
    join properties p on p.id = oc.property_id
    left join lateral (select * from identity_checks i where i.user_id = u.id order by created_at desc limit 1) ic on true
    where oc.id = ${id}`;
  if (!c) notFound();
  const docs = await sql<{ id: string; filename: string; sizeBytes: number }[]>`
    select id, filename, size_bytes from documents where ownership_check_id = ${id}`;
  const open = c.status === "submitted" || c.status === "manual_review";

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold">Caz: {c.fullName}</h1>
          <StatusBadge status={c.status} />
        </div>
        <div className="flex flex-wrap gap-1">{c.aiFlags.map((f) => <Badge key={f} tone="amber">{f}</Badge>)}</div>

        <Card className="space-y-3 text-sm">
          <h2 className="font-semibold">Ce verifici în extras</h2>
          <ol className="list-decimal space-y-1 pl-5 text-stone-700">
            <li>Partea a II-a: <strong>{c.identityName ?? c.fullName}</strong> apare printre proprietari?</li>
            <li>Numărul CF din extras e <strong>{c.cfNumber}</strong>{c.cfUat ? ` (UAT ${c.cfUat})` : ""}?</li>
            <li>Adresa din extras corespunde cu: <strong>{c.address}</strong>?</li>
            <li>Data emiterii: în ultimele 30 de zile?</li>
            <li>Partea a III-a: ipoteci, sechestre, litigii? (nu blochează, dar notează)</li>
            <li>Semnătura electronică ANCPI e validă (deschide PDF-ul în Adobe Reader)?</li>
            <li>Dacă e neclar, poți comanda tu extrasul din MyEterra (20 lei) pentru comparație.</li>
          </ol>
        </Card>

        {docs.length > 0 ? (
          docs.map((d) => (
            <div key={d.id} className="space-y-2">
              <a href={`/api/documente/${d.id}`} target="_blank" rel="noreferrer" className="text-sm font-medium text-emerald-800 underline">
                Deschide {d.filename} ({Math.round(d.sizeBytes / 1024)} KB) într-o filă nouă
              </a>
              <iframe src={`/api/documente/${d.id}`} className="h-[70vh] w-full rounded-lg border border-stone-200 bg-white" title="Extras CF" />
            </div>
          ))
        ) : (
          <p className="text-sm text-stone-600">Documentul a fost șters după decizie.</p>
        )}

        {c.aiResult && (
          <Card>
            <h2 className="mb-2 font-semibold">Ce a citit AI-ul</h2>
            <pre className="overflow-x-auto text-xs">{JSON.stringify(c.aiResult, null, 2)}</pre>
          </Card>
        )}
      </div>

      <aside className="space-y-4">
        <Card className="space-y-1 text-sm">
          <p><span className="text-stone-500">Cont:</span> {c.fullName}</p>
          <p><span className="text-stone-500">E-mail:</span> {c.email}</p>
          <p><span className="text-stone-500">Telefon:</span> {c.phone ?? "–"}</p>
          <p><span className="text-stone-500">Nume din buletin:</span> {c.identityName ?? "netrimis"} {c.identityStatus && <StatusBadge status={c.identityStatus} />}</p>
          <p><span className="text-stone-500">Locuință:</span> {c.kind}, {c.sector}</p>
          <p><span className="text-stone-500">Coproprietari:</span> {c.isCoOwner ? c.coOwnerNames : "nu"}</p>
          <p><span className="text-stone-500">Fără contract de intermediere:</span> {c.noAgencyContract ? "declarat" : "nu"}</p>
        </Card>

        {open && (
          <Card>
            <form action={decideOwnershipCheck} className="space-y-3">
              <input type="hidden" name="id" value={c.id} />
              {eroare === "motiv" && <p className="text-sm text-red-700">Scrie motivul respingerii; proprietarul îl vede.</p>}
              {c.identityStatus === "pending" && (
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" name="approveIdentity" defaultChecked className="mt-1" />
                  <span>Confirmă și identitatea ({c.identityName})</span>
                </label>
              )}
              <textarea name="reason" rows={3} className={inputCls} placeholder="Motivul (obligatoriu la respingere; îl vede proprietarul)" />
              <div className="flex gap-2">
                <button name="decision" value="approved" className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white">
                  Verificat
                </button>
                <button name="decision" value="rejected" className="rounded-md bg-red-700 px-4 py-2 text-sm font-medium text-white">
                  Respins
                </button>
              </div>
              <p className="text-xs text-stone-500">După decizie, extrasul se șterge automat. Păstrăm doar rezultatul, numărul CF și data.</p>
            </form>
          </Card>
        )}
      </aside>
    </div>
  );
}

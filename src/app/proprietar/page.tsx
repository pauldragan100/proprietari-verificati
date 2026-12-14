import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { latestIdentity, ownerListings, ownerProperties } from "@/lib/owner";
import { setListingStatus } from "@/app/actions/owner";
import { Badge, btnCls, Card, CheckIcon, StatusBadge, VerifiedBadge } from "@/components/ui";
import { OwnerSteps } from "@/components/owner-steps";
import { formatPrice, MAX_ACTIVE_LISTINGS } from "@/lib/text";

export const metadata = { title: "Contul meu" };

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: React.ReactNode }) {
  return (
    <li className="flex gap-4">
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
          done ? "bg-gold-100 text-gold-700" : "bg-navy-700 text-white"
        }`}
      >
        {done ? "✓" : n}
      </span>
      <div className="flex-1 space-y-1 pb-2">
        <p className="font-medium">{title}</p>
        <div className="text-sm text-ink-600">{children}</div>
      </div>
    </li>
  );
}

export default async function Page({ searchParams }: PageProps<"/proprietar">) {
  const { trimis } = await searchParams;
  const user = await requireUser(["owner", "admin"]);
  const [identity, properties, listings] = await Promise.all([
    latestIdentity(user.id),
    ownerProperties(user.id),
    ownerListings(user.id),
  ]);
  const idOk = identity?.status === "approved";
  const verifiedProps = properties.filter((p) => p.checkStatus === "approved");
  const active = listings.filter((l) => l.status === "published").length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[30px] font-extrabold tracking-[-0.01em]">Bună, {user.fullName.split(" ")[0]}</h1>
        {idOk && verifiedProps.length > 0 && <VerifiedBadge />}
      </div>

      {trimis === "1" && (
        <div className="rounded-[20px] border border-gold-200 bg-gold-50 p-7 text-center">
          <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-gold-100 text-navy-700">
            <CheckIcon className="h-8 w-8" />
          </span>
          <h2 className="mb-1.5 mt-3.5 text-[26px] font-extrabold">Locuința a fost trimisă spre verificare</h2>
          <p className="mb-5 text-ink-600">Un coleg confirmă extrasul, de obicei în mai puțin de 24 de ore. Apoi creezi anunțul.</p>
          <div className="mx-auto flex max-w-[420px] flex-col gap-3 text-left text-[15px]">
            <div className="flex gap-2.5"><b className="text-navy-700">✓</b>Extrasul de carte funciară primit</div>
            <div className="flex gap-2.5"><b className="text-gold-600">●</b>AI-ul citește extrasul CF</div>
            <div className="flex gap-2.5 text-ink-600"><b>○</b>Confirmare finală de la echipă</div>
            <div className="flex gap-2.5 text-ink-600"><b>○</b>Creezi anunțul și primește insigna aurie</div>
          </div>
        </div>
      )}
      <OwnerSteps
        current={!idOk && !identity ? 1 : properties.length === 0 ? 2 : verifiedProps.length === 0 ? 3 : 4}
        done={[
          ...(idOk ? [1] : []),
          ...(properties.length > 0 ? [2] : []),
          ...(verifiedProps.length > 0 ? [3] : []),
          ...(active > 0 ? [4] : []),
        ]}
      />
      <Card>
        <h2 className="mb-4 text-lg font-bold">Ce urmează</h2>
        <ol className="space-y-3">
          <Step n={1} title="Identitatea ta" done={idOk}>
            {!identity && (
              <Link href="/proprietar/identitate" className="font-medium text-navy-700 underline">
                Confirmă-ți identitatea
              </Link>
            )}
            {identity?.status === "pending" && <>Trimisă, o verificăm. <StatusBadge status="pending" /></>}
            {identity?.status === "declined" && (
              <>
                Respinsă{identity.note ? `: ${identity.note}` : ""}.{" "}
                <Link href="/proprietar/identitate" className="underline">Trimite din nou</Link>
              </>
            )}
            {idOk && <>Verificată pe numele {identity!.verifiedName}.</>}
          </Step>
          <Step n={2} title="Locuința și extrasul CF" done={properties.length > 0}>
            {properties.length === 0 ? (
              <Link href="/proprietar/proprietate/noua" className="font-medium text-navy-700 underline">
                Adaugă locuința și extrasul de carte funciară
              </Link>
            ) : (
              <>Trimis. Vezi mai jos fiecare locuință.</>
            )}
          </Step>
          <Step n={3} title="Verificarea noastră" done={verifiedProps.length > 0}>
            {verifiedProps.length > 0
              ? "Proprietate verificată."
              : "Un coleg verifică extrasul, de obicei în mai puțin de 24 de ore."}
          </Step>
          <Step n={4} title="Anunțul publicat" done={active > 0}>
            Poți avea maxim {MAX_ACTIVE_LISTINGS} anunțuri active.
          </Step>
        </ol>
      </Card>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">Locuințele mele</h2>
          <Link href="/proprietar/proprietate/noua" className="text-sm font-medium text-navy-700 underline">
            Adaugă o locuință
          </Link>
        </div>
        {properties.length === 0 && <p className="text-sm text-ink-600">Nicio locuință adăugată încă.</p>}
        <div className="grid gap-3 md:grid-cols-2">
          {properties.map((p) => (
            <Card key={p.id} className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium capitalize">{p.kind}, {p.sector}</p>
                  <p className="text-sm text-ink-600">{p.address}</p>
                  <p className="text-xs text-ink-500">CF {p.cfNumber}</p>
                </div>
                {p.checkStatus && <StatusBadge status={p.checkStatus} />}
              </div>
              {(p.checkStatus === "manual_review" || p.checkStatus === "submitted") && (
                <p className="text-sm text-ink-600">Un coleg verifică extrasul, de obicei în mai puțin de 24 de ore.</p>
              )}
              {p.checkStatus === "rejected" && p.decisionReason && (
                <p className="text-sm text-red-800">Motiv: {p.decisionReason}</p>
              )}
              {p.checkStatus === "approved" && (
                idOk ? (
                  <Link
                    href={`/proprietar/anunt/nou?proprietate=${p.id}`}
                    className={btnCls("primary", "min-h-10 text-sm")}
                  >
                    Creează anunțul
                  </Link>
                ) : (
                  <p className="text-sm text-ink-600">Poți crea anunțul după ce îți verificăm identitatea.</p>
                )
              )}
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">Anunțurile mele</h2>
        {listings.length === 0 && <p className="text-sm text-ink-600">Niciun anunț încă.</p>}
        <div className="space-y-3">
          {listings.map((l) => (
            <Card key={l.id} className="flex flex-wrap items-center gap-4">
              {l.coverId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/foto/${l.coverId}`} alt="" className="h-16 w-24 rounded-xl object-cover" />
              ) : (
                <div className="h-16 w-24 rounded-xl bg-ink-100" />
              )}
              <div className="min-w-0 flex-1">
                <Link href={`/anunturi/${l.id}`} className="font-medium hover:underline">{l.title}</Link>
                <p className="text-sm text-ink-600">
                  {formatPrice(l.priceEur, l.mode)} · {l.rooms} camere · {Number(l.areaM2)} m² · {l.photoCount} poze
                </p>
                {l.flags.length > 0 && (
                  <p className="text-xs text-amber-800">În verificare de către un coleg înainte de publicare.</p>
                )}
              </div>
              <StatusBadge status={l.status} />
              <form action={setListingStatus} className="flex gap-2">
                <input type="hidden" name="id" value={l.id} />
                {l.status !== "published" ? (
                  <button
                    name="status"
                    value="published"
                    disabled={l.flags.length > 0 || active >= MAX_ACTIVE_LISTINGS}
                    className={btnCls("primary", "min-h-10 text-sm")}
                  >
                    Publică
                  </button>
                ) : (
                  <button name="status" value="paused" className={btnCls("ghost", "min-h-10 text-sm")}>
                    Pune pe pauză
                  </button>
                )}
              </form>
            </Card>
          ))}
        </div>
        {active >= MAX_ACTIVE_LISTINGS && <Badge tone="amber">Ai atins limita de {MAX_ACTIVE_LISTINGS} anunțuri active.</Badge>}
      </section>
    </div>
  );
}

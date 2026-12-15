import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { latestIdentity, ownerListings, ownerProperties } from "@/lib/owner";
import { setListingStatus } from "@/app/actions/owner";
import { Badge, btnCls, Card, CheckIcon } from "@/components/ui";
import { StatusBadge, VerifiedBadge } from "@/components/badges";
import { OwnerSteps } from "@/components/owner-steps";
import { formatPrice, MAX_ACTIVE_LISTINGS } from "@/lib/text";
import { getLocale, titleMeta } from "@/lib/locale";
import { makeL } from "@/lib/i18n";
import { placeText } from "@/lib/ro-geo";

export function generateMetadata() {
  return titleMeta("Contul meu", "My account");
}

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
  const { trimis, eroare, preluat } = await searchParams;
  const user = await requireUser(["owner", "admin"]);
  const [identity, properties, listings] = await Promise.all([
    latestIdentity(user.id),
    ownerProperties(user.id),
    ownerListings(user.id),
  ]);
  const idOk = identity?.status === "approved";
  const verifiedProps = properties.filter((p) => p.checkStatus === "approved");
  const active = listings.filter((l) => l.status === "published" || l.status === "pending_review").length;
  const locale = await getLocale();
  const L = makeL(locale);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[30px] font-extrabold tracking-[-0.01em]">{L("Bună", "Hi")}, {user.fullName.split(" ")[0]}</h1>
        {idOk && verifiedProps.length > 0 && <VerifiedBadge />}
        <Link href="/cont" className="ml-auto text-sm text-navy-700 underline">{L("Datele contului", "Account details")}</Link>
      </div>

      {typeof eroare === "string" && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {eroare === "limita"
            ? L(`Poți avea cel mult ${MAX_ACTIVE_LISTINGS} anunțuri active.`, `You can have at most ${MAX_ACTIVE_LISTINGS} active listings.`)
            : eroare === "dublura"
              ? L("Ai deja un anunț activ pentru această locuință (același tip: vânzare sau închiriere).", "You already have an active listing for this home (same type: sale or rent).")
              : L("Identitatea sau locuința nu sunt încă verificate.", "Your identity or home is not verified yet.")}
        </p>
      )}

      {preluat === "1" && (
        <p role="status" className="rounded-xl border border-gold-200 bg-gold-50 px-4 py-3 text-sm font-bold text-navy-700">
          {L(
            "Anunțul e acum în contul tău. Verificăm extrasul CF și te sunăm pentru confirmarea identității; după aceea anunțul primește insigna „Proprietar verificat”.",
            "The listing is now in your account. We are checking the land register extract and will call you to confirm your identity; after that the listing gets the “Verified owner” badge.",
          )}
        </p>
      )}
      {trimis === "1" && (
        <div className="rounded-[20px] border border-gold-200 bg-gold-50 p-7 text-center">
          <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-gold-100 text-navy-700">
            <CheckIcon className="h-8 w-8" />
          </span>
          <h2 className="mb-1.5 mt-3.5 text-[26px] font-extrabold">{L("Locuința a fost trimisă spre verificare", "Your home has been sent for verification")}</h2>
          <p className="mb-5 text-ink-600">{L("Un coleg confirmă extrasul, de obicei în mai puțin de 24 de ore. Apoi creezi anunțul.", "A colleague confirms the extract, usually within 24 hours. Then you create the listing.")}</p>
          <div className="mx-auto flex max-w-[420px] flex-col gap-3 text-left text-[15px]">
            <div className="flex gap-2.5"><b className="text-navy-700">✓</b>{L("Extrasul de carte funciară primit", "Land register extract received")}</div>
            <div className="flex gap-2.5"><b className="text-gold-600">●</b>{L("Verificăm extrasul CF", "We are checking the extract")}</div>
            <div className="flex gap-2.5 text-ink-600"><b>○</b>{L("Confirmare finală de la echipă", "Final confirmation from the team")}</div>
            <div className="flex gap-2.5 text-ink-600"><b>○</b>{L("Creezi anunțul și primește insigna aurie", "You create the listing and it gets the gold badge")}</div>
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
        <h2 className="mb-4 text-lg font-bold">{L("Ce urmează", "What’s next")}</h2>
        <ol className="space-y-3">
          <Step n={1} title={L("Identitatea ta", "Your identity")} done={idOk}>
            {!identity && (
              <Link href="/proprietar/identitate" className="font-medium text-navy-700 underline">
                {L("Confirmă-ți identitatea", "Confirm your identity")}
              </Link>
            )}
            {identity?.status === "pending" && <>{L("Trimisă, o verificăm.", "Sent, we are checking it.")} <StatusBadge status="pending" /></>}
            {identity?.status === "declined" && (
              <>
                {L("Respinsă", "Declined")}{identity.note ? `: ${identity.note}` : ""}.{" "}
                <Link href="/proprietar/identitate" className="underline">{L("Trimite din nou", "Send again")}</Link>
              </>
            )}
            {idOk && <>{L("Verificată pe numele", "Verified in the name of")} {identity!.verifiedName}.</>}
          </Step>
          <Step n={2} title={L("Locuința și extrasul CF", "Home and land register extract")} done={properties.length > 0}>
            {properties.length === 0 ? (
              <Link href="/proprietar/proprietate/noua" className="font-medium text-navy-700 underline">
                {L("Adaugă locuința și extrasul de carte funciară", "Add your home and the land register extract")}
              </Link>
            ) : (
              <>{L("Trimis. Vezi mai jos fiecare locuință.", "Sent. See each home below.")}</>
            )}
          </Step>
          <Step n={3} title={L("Verificarea noastră", "Our check")} done={verifiedProps.length > 0}>
            {verifiedProps.length > 0
              ? L("Proprietate verificată.", "Property verified.")
              : L("Un coleg verifică extrasul, de obicei în mai puțin de 24 de ore.", "A colleague checks the extract, usually within 24 hours.")}
          </Step>
          <Step n={4} title={L("Anunțul publicat", "Listing published")} done={active > 0}>
            {L(`Poți avea maxim ${MAX_ACTIVE_LISTINGS} anunțuri active.`, `You can have up to ${MAX_ACTIVE_LISTINGS} active listings.`)}
          </Step>
        </ol>
      </Card>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">{L("Locuințele mele", "My homes")}</h2>
          <Link href="/proprietar/proprietate/noua" className="text-sm font-medium text-navy-700 underline">
            {L("Adaugă o locuință", "Add a home")}
          </Link>
        </div>
        {properties.length === 0 && <p className="text-sm text-ink-600">{L("Nicio locuință adăugată încă.", "No homes added yet.")}</p>}
        <div className="grid gap-3 md:grid-cols-2">
          {properties.map((p) => (
            <Card key={p.id} className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{p.kind === "casa" ? L("Casă", "House") : L("Apartament", "Flat")}, {placeText(p, locale)}</p>
                  <p className="text-sm text-ink-600">{p.address}</p>
                  <p className="text-xs text-ink-500">CF {p.cfNumber}</p>
                </div>
                {p.checkStatus && <StatusBadge status={p.checkStatus} />}
              </div>
              {(p.checkStatus === "manual_review" || p.checkStatus === "submitted") && (
                <p className="text-sm text-ink-600">{L("Un coleg verifică extrasul, de obicei în mai puțin de 24 de ore.", "A colleague checks the extract, usually within 24 hours.")}</p>
              )}
              {p.checkStatus === "rejected" && p.decisionReason && (
                <p className="text-sm text-red-800">{L("Motiv", "Reason")}: {p.decisionReason}</p>
              )}
              {p.checkStatus === "approved" && (
                idOk ? (
                  <Link
                    href={`/proprietar/anunt/nou?proprietate=${p.id}`}
                    className={btnCls("primary", "min-h-10 text-sm")}
                  >
                    {L("Creează anunțul", "Create the listing")}
                  </Link>
                ) : (
                  <p className="text-sm text-ink-600">{L("Poți crea anunțul după ce îți verificăm identitatea.", "You can create the listing once we have verified your identity.")}</p>
                )
              )}
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">{L("Anunțurile mele", "My listings")}</h2>
        {listings.length === 0 && <p className="text-sm text-ink-600">{L("Niciun anunț încă.", "No listings yet.")}</p>}
        <div className="space-y-3">
          {listings.map((l) => (
            <Card key={l.id} className="flex flex-wrap items-center gap-4">
              {l.coverId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/foto/${l.coverId}?m=1`} alt="" className="h-16 w-24 rounded-xl object-cover" />
              ) : (
                <div className="h-16 w-24 rounded-xl bg-ink-100" />
              )}
              <div className="min-w-0 flex-1">
                <Link href={`/anunturi/${l.id}`} className="font-medium hover:underline">{l.title}</Link>
                <p className="text-sm text-ink-600">
                  {formatPrice(l.priceEur, l.mode, locale)} · {l.rooms} {L("camere", "rooms")} · {Number(l.areaM2)} m² · {l.photoCount} {L("poze", "photos")}
                </p>
                {l.status === "pending_review" && (
                  <p className="text-xs text-amber-800">{L("Un coleg verifică anunțul înainte de publicare (de obicei în 24 de ore).", "A colleague checks the listing before it goes live (usually within 24 hours).")}</p>
                )}
              </div>
              <StatusBadge status={l.status} />
              <Link href={`/proprietar/anunt/${l.id}/editare`} className={btnCls("ghost", "min-h-10 text-sm")}>
                {L("Modifică", "Edit")}
              </Link>
              <Link href={`/proprietar/anunt/${l.id}/vizionari`} className={btnCls("ghost", "min-h-10 text-sm")}>
                {L("Vizionări", "Viewings")}
              </Link>
              <Link href={`/proprietar/anunt/${l.id}/asistent`} className={btnCls("ghost", "min-h-10 text-sm")}>
                {L("Răspunsuri automate", "Auto-replies")}
              </Link>
              <form action={setListingStatus} className="flex gap-2">
                <input type="hidden" name="id" value={l.id} />
                {l.status === "pending_review" ? null : l.status !== "published" ? (
                  <button
                    name="status"
                    value="published"
                    disabled={active >= MAX_ACTIVE_LISTINGS}
                    className={btnCls("primary", "min-h-10 text-sm")}
                  >
                    {L("Publică", "Publish")}
                  </button>
                ) : (
                  <button name="status" value="paused" className={btnCls("ghost", "min-h-10 text-sm")}>
                    {L("Pune pe pauză", "Pause")}
                  </button>
                )}
              </form>
            </Card>
          ))}
        </div>
        {active >= MAX_ACTIVE_LISTINGS && <Badge tone="amber">{L(`Ai atins limita de ${MAX_ACTIVE_LISTINGS} anunțuri active.`, `You have reached the limit of ${MAX_ACTIVE_LISTINGS} active listings.`)}</Badge>}
      </section>
    </div>
  );
}

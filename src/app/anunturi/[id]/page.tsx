import { notFound } from "next/navigation";
import Link from "next/link";
import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { formatEur } from "@/lib/text";
import { ActionForm, Submit } from "@/components/form";
import { Card, StatusBadge, VerifiedBadge, inputCls } from "@/components/ui";
import { reportListing } from "@/app/actions/reports";
import { startConversation } from "@/app/actions/messages";

type Detail = {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  priceEur: number;
  rooms: number;
  areaM2: string;
  floor: string | null;
  yearBuilt: number | null;
  status: string;
  sector: string | null;
  kind: string;
  ownerFirstName: string;
  publishedAt: Date | null;
};

export default async function Page({ params }: PageProps<"/anunturi/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const user = await getCurrentUser();
  const [l] = await sql<Detail[]>`
    select l.id, l.owner_id, l.title, l.description, l.price_eur, l.rooms, l.area_m2, l.floor, l.year_built,
           l.status, p.sector, p.kind, split_part(u.full_name, ' ', 1) as owner_first_name, l.published_at
    from listings l join properties p on p.id = l.property_id join users u on u.id = l.owner_id
    where l.id = ${id}`;
  if (!l) notFound();
  const isOwner = user?.id === l.ownerId;
  if (l.status !== "published" && !isOwner && user?.role !== "admin") notFound();
  const photos = await sql<{ id: string }[]>`select id from listing_photos where listing_id = ${id} order by position`;
  const [conv] = user && !isOwner
    ? await sql<{ id: string }[]>`select id from conversations where listing_id = ${id} and buyer_id = ${user.id}`
    : [];
  const existingConversation = conv?.id ?? null;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        {l.status !== "published" && (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Previzualizare: anunțul nu e public. <StatusBadge status={l.status} />
          </p>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          {photos.map((p, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={p.id}
              src={`/api/foto/${p.id}`}
              alt={`Fotografia ${i + 1}`}
              className={`w-full rounded-lg object-cover ${i === 0 ? "aspect-[16/10] sm:col-span-2" : "aspect-[4/3]"}`}
            />
          ))}
        </div>
        <div className="space-y-2">
          <VerifiedBadge />
          <h1 className="text-2xl font-semibold">{l.title}</h1>
          <p className="text-stone-600 capitalize">{l.kind} · {l.sector}</p>
        </div>
        <dl className="grid grid-cols-2 gap-3 rounded-xl border border-stone-200 bg-white p-4 text-sm sm:grid-cols-4">
          <div><dt className="text-stone-500">Camere</dt><dd className="font-medium">{l.rooms}</dd></div>
          <div><dt className="text-stone-500">Suprafață utilă</dt><dd className="font-medium">{Number(l.areaM2)} m²</dd></div>
          {l.floor && <div><dt className="text-stone-500">Etaj</dt><dd className="font-medium">{l.floor}</dd></div>}
          {l.yearBuilt && <div><dt className="text-stone-500">An construcție</dt><dd className="font-medium">{l.yearBuilt}</dd></div>}
        </dl>
        <div className="whitespace-pre-line leading-relaxed text-stone-800">{l.description}</div>
      </div>

      <aside className="space-y-4">
        <Card className="space-y-3">
          <p className="text-3xl font-semibold">{formatEur(l.priceEur)}</p>
          <p className="text-sm text-stone-600">
            {formatEur(Math.round(l.priceEur / Number(l.areaM2)))} / m²
          </p>
          <div className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-900">
            Vânzător: <strong>{l.ownerFirstName}</strong>, proprietar verificat. Identitatea și extrasul de carte funciară
            au fost verificate de noi. Nu se plătește comision.
          </div>
          {isOwner ? (
            <p className="text-sm text-stone-600">Acesta e anunțul tău. Mesajele cumpărătorilor apar în <Link href="/mesaje" className="underline">Mesaje</Link>.</p>
          ) : existingConversation ? (
            <Link href={`/mesaje/${existingConversation}`} className="block rounded-md bg-emerald-700 px-4 py-2 text-center text-sm font-medium text-white">
              Continuă conversația
            </Link>
          ) : user ? (
            <ActionForm action={startConversation} className="space-y-2">
              <input type="hidden" name="listingId" value={l.id} />
              <textarea name="body" rows={4} required className={inputCls} defaultValue={`Bună ziua, ${l.ownerFirstName}! Sunt interesat de apartament. Se poate programa o vizionare?`} />
              <Submit>Scrie-i proprietarului</Submit>
              <p className="text-xs text-stone-500">Telefonul tău nu e afișat. Agenții nu au voie să contacteze proprietarii.</p>
            </ActionForm>
          ) : (
            <Link href={`/cont/inregistrare?rol=buyer`} className="block rounded-md bg-emerald-700 px-4 py-2 text-center text-sm font-medium text-white">
              Fă-ți cont ca să-i scrii proprietarului
            </Link>
          )}
        </Card>
        <Card className="space-y-2 text-sm">
          <p className="font-medium">Siguranță</p>
          <p className="text-stone-600">Nu plătiți avans înainte de semnarea la notar. Cereți extrasul de carte funciară actualizat înainte de antecontract.</p>
        </Card>
        {!isOwner && (
          <details className="rounded-xl border border-stone-200 bg-white p-4 text-sm">
            <summary className="cursor-pointer font-medium">Mi s-a cerut comision / e agent</summary>
            <ActionForm action={reportListing} className="mt-3 space-y-3">
              <input type="hidden" name="listingId" value={l.id} />
              <select name="reason" className={inputCls} defaultValue="">
                <option value="" disabled>Motivul</option>
                <option value="agent">Vânzătorul e agent / intermediar</option>
                <option value="comision">Mi s-a cerut comision sau taxă</option>
                <option value="frauda">Pare înșelătorie</option>
                <option value="altul">Altceva</option>
              </select>
              <textarea name="details" rows={3} className={inputCls} placeholder="Ce s-a întâmplat (opțional)" />
              <Submit variant="ghost">Trimite raportarea</Submit>
            </ActionForm>
          </details>
        )}
      </aside>
    </div>
  );
}

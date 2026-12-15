import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getLocale, titleMeta } from "@/lib/locale";
import { INTL_LOCALE, makeL } from "@/lib/i18n";
import { aiConfigured } from "@/lib/ai";
import { FAQ_MAX_CHARS } from "@/lib/agent-rules";
import { ActionForm, Submit } from "@/components/form";
import { Card, inputCls } from "@/components/ui";
import { saveListingAssistant } from "@/app/actions/assistant-owner";

export function generateMetadata() {
  return titleMeta("Asistentul tău virtual", "Your virtual assistant");
}

export default async function Page({ params }: PageProps<"/proprietar/anunt/[id]/asistent">) {
  const user = await requireUser(["owner", "admin"]);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [l] = await sql<{ id: string; title: string; enabled: boolean | null; faq: string | null }[]>`
    select l.id, l.title, la.enabled, la.faq from listings l left join listing_assistant la on la.listing_id = l.id
    where l.id = ${id} and l.owner_id = ${user.id} and l.status <> 'removed'`;
  if (!l) notFound();
  const locale = await getLocale();
  const L = makeL(locale);
  const recent = await sql<{ conversationId: string; body: string; createdAt: Date }[]>`
    select m.conversation_id, m.body, m.created_at from messages m join conversations c on c.id = m.conversation_id
    where c.listing_id = ${id} and m.auto_reply order by m.created_at desc limit 10`;
  const fmt = new Intl.DateTimeFormat(INTL_LOCALE[locale], { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Bucharest" });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href="/proprietar" className="text-sm font-semibold text-ink-600 no-underline hover:text-navy-700">← {L("Contul meu", "My account")}</Link>
        <h1 className="mt-2 text-[28px] font-extrabold tracking-[-0.01em]">{L("Răspunsuri automate", "Automatic replies")}</h1>
        <p className="text-ink-600">{l.title}</p>
      </div>

      <Card className="space-y-3">
        <h2 className="text-lg font-bold">{L("Ce face asistentul", "What the assistant does")}</h2>
        <ul className="list-disc space-y-1 pl-5 text-[15px] text-ink-700">
          <li>{L("Răspunde în locul tău la întrebările repetitive („mai e disponibil?”, „la ce etaj e?”, „se acceptă animale?”), doar din datele anunțului și din notițele de mai jos.", "Answers repetitive questions for you (“is it still available?”, “which floor?”, “are pets allowed?”), only from the listing and the notes below.")}</li>
          <li>{L("Îi trimite pe cumpărători să-și aleagă singuri o oră de vizionare din programul tău.", "Sends buyers to pick a viewing time from your schedule themselves.")}</li>
          <li>{L("Tot ce ține de preț, oferte, contract sau ce nu știe sigur îți trimite ție, cu notificare.", "Anything about price, offers, the contract or that it is not sure about is passed on to you, with a notification.")}</li>
          <li>{L("Nu dă niciodată adresa, telefonul sau alte date de contact și nu promite reduceri. Mesajele lui apar marcate „răspuns automat”.", "It never gives out your address, phone or other contact details and never promises discounts. Its messages are marked “automatic reply”.")}</li>
          <li>{L("Dacă scrii tu în conversație, se oprește acolo o oră, ca să nu vă suprapuneți.", "If you write in a conversation yourself, it stays quiet there for an hour so you don’t talk over each other.")}</li>
        </ul>
        {!aiConfigured() && (
          <p className="rounded-xl bg-gold-50 px-4 py-3 text-sm text-gold-900">{L("Asistentul AI nu e încă activ pe platformă. Poți salva setările acum; pornește singur când e gata.", "The AI assistant is not active on the platform yet. You can save your settings now; it starts by itself when ready.")}</p>
        )}
      </Card>

      <Card>
        <ActionForm action={saveListingAssistant}>
          <input type="hidden" name="listingId" value={l.id} />
          <label className="flex items-center gap-3 text-[15px] font-bold">
            <input type="checkbox" name="enabled" defaultChecked={Boolean(l.enabled)} className="h-5 w-5 accent-navy-700" />
            {L("Pornește răspunsurile automate la acest anunț", "Turn on automatic replies for this listing")}
          </label>
          <label className="block space-y-1.5">
            <span className="text-[13px] font-bold text-ink-600">{L("Ce ar mai trebui să știe asistentul (opțional)", "What else the assistant should know (optional)")}</span>
            <textarea
              name="faq"
              rows={8}
              maxLength={FAQ_MAX_CHARS}
              defaultValue={l.faq ?? ""}
              className={inputCls}
              placeholder={L(
                "De ex.: Animalele de companie sunt acceptate (doar pisici). Locul de parcare din curte e inclus. Întreținerea iarna e ~450 lei. Apartamentul e liber de la 1 februarie. Se vinde mobilat.",
                "E.g.: Pets are welcome (cats only). The parking spot in the yard is included. Winter maintenance is about 450 lei. Free from 1 February. Sold furnished.",
              )}
            />
            <span className="block text-xs text-ink-500">{L("Fără telefon, e-mail sau adresă: nu sunt acceptate aici.", "No phone, e-mail or address: they are not accepted here.")}</span>
          </label>
          <Submit>{L("Salvează", "Save")}</Submit>
        </ActionForm>
      </Card>

      {recent.length > 0 && (
        <Card className="space-y-3">
          <h2 className="text-lg font-bold">{L("Ultimele răspunsuri automate", "Latest automatic replies")}</h2>
          {recent.map((r, i) => (
            <Link key={i} href={`/mesaje/${r.conversationId}`} className="block rounded-xl border border-ink-200 px-4 py-3 text-sm text-ink-800 no-underline hover:border-navy-700">
              <span className="text-xs text-ink-500">{fmt.format(new Date(r.createdAt))}</span>
              <span className="mt-0.5 line-clamp-2 block">{r.body}</span>
            </Link>
          ))}
        </Card>
      )}
    </div>
  );
}

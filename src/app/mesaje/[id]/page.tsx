import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ActionForm, Submit } from "@/components/form";
import { inputCls } from "@/components/ui";
import { reportMessage, sendMessage } from "@/app/actions/messages";
import { getLocale } from "@/lib/locale";
import { INTL_LOCALE, makeL } from "@/lib/i18n";

type Msg = { id: string; senderId: string; body: string; status: string; createdAt: Date; autoReply: boolean; moderation: { contact?: string[]; payment?: string[] } | null };

export default async function Page({ params, searchParams }: PageProps<"/mesaje/[id]">) {
  const { retinut } = await searchParams;
  const user = await requireUser();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [c] = await sql<{ id: string; buyerId: string; ownerId: string; listingId: string; title: string; buyerName: string; ownerName: string }[]>`
    select c.id, c.buyer_id, c.owner_id, c.listing_id, l.title,
           split_part(b.full_name, ' ', 1) as buyer_name, split_part(o.full_name, ' ', 1) as owner_name
    from conversations c join listings l on l.id = c.listing_id
    join users b on b.id = c.buyer_id join users o on o.id = c.owner_id
    where c.id = ${id}`;
  if (!c || (c.buyerId !== user.id && c.ownerId !== user.id)) notFound();
  const isBuyer = c.buyerId === user.id;

  // Mesajele reținute la moderare le vede doar expeditorul (marcate), nu și destinatarul.
  const msgs = await sql<Msg[]>`
    select id, sender_id, body, status, created_at, auto_reply, moderation from messages
    where conversation_id = ${id} and (status = 'visible' or (status = 'held' and sender_id = ${user.id}))
    order by created_at`;
  const readCol = isBuyer ? sql`buyer_read_at` : sql`owner_read_at`;
  await sql`update conversations set ${readCol} = now() where id = ${id}`;
  const locale = await getLocale();
  const L = makeL(locale);
  const risky = msgs.some((m) => m.senderId !== user.id && m.moderation?.contact?.length);
  const fmt = new Intl.DateTimeFormat(INTL_LOCALE[locale], { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Bucharest" });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <Link href="/mesaje" className="text-sm text-ink-500 hover:underline">← {L("Mesaje", "Messages")}</Link>
        <h1 className="text-xl font-semibold">
          <Link href={`/anunturi/${c.listingId}`} className="hover:underline">{c.title}</Link>
        </h1>
        <p className="text-sm text-ink-600">
          {L("Cu", "With")} {isBuyer ? `${c.ownerName}, ${L("proprietar verificat", "verified owner")}` : `${c.buyerName}, ${L("cumpărător", "buyer")}`}
        </p>
      </div>
      {retinut === "1" && (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {L(
            "Mesajul pomenește bani sau plăți, așa că îl verificăm înainte să ajungă la destinatar.",
            "Your message mentions money or payments, so we check it before it reaches the other person.",
          )}
        </p>
      )}
      {risky && (
        <p role="note" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <b>{L("Atenție:", "Careful:")}</b>{" "}
          {L(
            "celălalt utilizator ți-a dat date de contact în afara platformei. Nu plăti avans, garanție sau „rezervare” înainte de a vedea locuința și de a semna la notar sau un contract. Dacă ți se cer bani, raportează mesajul.",
            "the other user shared contact details outside the platform. Do not pay a deposit or “reservation” before seeing the home and signing at a notary or a contract. If you are asked for money, report the message.",
          )}
        </p>
      )}
      <div className="space-y-2 rounded-xl border border-ink-200 bg-white p-4">
        {msgs.map((m) => {
          const mine = m.senderId === user.id;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${mine ? "bg-navy-700 text-white" : "bg-ink-100 text-ink-900"}`}>
                {m.autoReply && (
                  <p className={`mb-1 text-[11px] font-bold uppercase tracking-wide ${mine ? "text-gold-200" : "text-gold-700"}`}>
                    {L("Răspuns automat · asistentul virtual al proprietarului", "Automatic reply · the owner’s virtual assistant")}
                  </p>
                )}
                <p className="whitespace-pre-line">{m.body}</p>
                <p className={`mt-1 text-[11px] ${mine ? "text-gold-100" : "text-ink-500"}`}>
                  {fmt.format(new Date(m.createdAt))}
                  {m.status === "held" && ` · ${L("în verificare, încă nelivrat", "being checked, not delivered yet")}`}
                </p>
                {!mine && (
                  <form action={reportMessage} className="mt-1">
                    <input type="hidden" name="id" value={m.id} />
                    <button className="text-[11px] font-semibold text-ink-600 underline">{L("Raportează mesajul", "Report message")}</button>
                  </form>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <ActionForm action={sendMessage} className="space-y-2" resetOnOk>
        <input type="hidden" name="conversationId" value={c.id} />
        <textarea name="body" rows={3} required className={inputCls} placeholder={L("Scrie un mesaj…", "Write a message…")} />
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-ink-500">{L("Nu trimiteți bani înainte de notar. Raportați orice cerere de comision.", "Never send money before the notary. Report any request for commission.")}</p>
          <Submit>{L("Trimite", "Send")}</Submit>
        </div>
      </ActionForm>
    </div>
  );
}

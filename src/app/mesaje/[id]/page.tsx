import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ActionForm, Submit } from "@/components/form";
import { inputCls } from "@/components/ui";
import { sendMessage } from "@/app/actions/messages";

type Msg = { id: string; senderId: string; body: string; status: string; createdAt: Date };

export default async function Page({ params }: PageProps<"/mesaje/[id]">) {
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
    select id, sender_id, body, status, created_at from messages
    where conversation_id = ${id} and (status = 'visible' or (status = 'held' and sender_id = ${user.id}))
    order by created_at`;
  const readCol = isBuyer ? sql`buyer_read_at` : sql`owner_read_at`;
  await sql`update conversations set ${readCol} = now() where id = ${id}`;
  const fmt = new Intl.DateTimeFormat("ro-RO", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Bucharest" });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <Link href="/mesaje" className="text-sm text-stone-500 hover:underline">← Mesaje</Link>
        <h1 className="text-xl font-semibold">
          <Link href={`/anunturi/${c.listingId}`} className="hover:underline">{c.title}</Link>
        </h1>
        <p className="text-sm text-stone-600">Cu {isBuyer ? `${c.ownerName}, proprietar verificat` : `${c.buyerName}, cumpărător`}</p>
      </div>
      <div className="space-y-2 rounded-xl border border-stone-200 bg-white p-4">
        {msgs.map((m) => {
          const mine = m.senderId === user.id;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${mine ? "bg-emerald-700 text-white" : "bg-stone-100 text-stone-900"}`}>
                <p className="whitespace-pre-line">{m.body}</p>
                <p className={`mt-1 text-[11px] ${mine ? "text-emerald-100" : "text-stone-500"}`}>
                  {fmt.format(new Date(m.createdAt))}
                  {m.status === "held" && " · în verificare, încă nelivrat"}
                </p>
              </div>
            </div>
          );
        })}
      </div>
      <ActionForm action={sendMessage} className="space-y-2" resetOnOk>
        <input type="hidden" name="conversationId" value={c.id} />
        <textarea name="body" rows={3} required className={inputCls} placeholder="Scrie un mesaj…" />
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-stone-500">Nu trimiteți bani înainte de notar. Raportați orice cerere de comision.</p>
          <Submit>Trimite</Submit>
        </div>
      </ActionForm>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { askAssistant } from "@/app/actions/assistant";
import { bookSlot, joinOpenHouse } from "@/app/actions/viewings";
import type { ChatCard, ChatItem, ChatProposal } from "@/lib/agent";
import { ActionForm, Submit } from "./form";
import { btnCls, inputCls } from "./ui";
import { useL } from "./locale-provider";

const PLACEHOLDER = "/img/placeholder.jpg";

export function AssistantChat({
  initialId,
  initialItems,
  loggedIn,
  maxChars,
}: {
  initialId: string | null;
  initialItems: ChatItem[];
  loggedIn: boolean;
  maxChars: number;
}) {
  const L = useL();
  const [chatId, setChatId] = useState<string | null>(initialId);
  const [items, setItems] = useState<ChatItem[]>(initialItems);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const [pending, start] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [items, pending]);

  const examples = [
    L("2 camere lângă Unirii, sub 500 € pe lună, cu parcare", "2-room flat near Unirii, under €500 a month, with parking"),
    L("Casă în Cluj sub 250.000 €, cu curte", "House in Cluj under €250,000, with a garden"),
    L("Garsonieră de cumpărat în Sector 6, până în 70.000 €", "Studio to buy in Sector 6, up to €70,000"),
  ];

  function send(value: string) {
    const v = value.trim();
    if (v.length < 2 || pending) return;
    setError(null);
    setItems((x) => [...x, { role: "user", text: v }]);
    setText("");
    start(async () => {
      const r = await askAssistant({ chatId, text: v });
      if (r.error) {
        setError(r.error);
        if (r.full) setFull(true);
        // Mesajul nu a ajuns la asistent: îl punem înapoi în căsuță.
        setItems((x) => x.slice(0, -1));
        setText(v);
        return;
      }
      if (r.chatId) setChatId(r.chatId);
      if (r.item) setItems((x) => [...x, r.item!]);
    });
  }

  function reset() {
    setChatId(null);
    setItems([]);
    setError(null);
    setFull(false);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-h-[320px] space-y-4 rounded-[20px] border border-ink-200 bg-white p-4 sm:p-6" aria-live="polite">
        {items.length === 0 && (
          <div className="space-y-3">
            <Bubble role="assistant">
              {L(
                "Bună! Sunt agentul virtual al platformei. Spune-mi ce cauți, cu vorbele tale, și îți găsesc locuințe de la proprietari verificați. Pot să-ți răspund la întrebări despre anunțuri și să-ți propun o oră de vizionare.",
                "Hi! I am the platform’s virtual agent. Tell me what you are looking for, in your own words, and I will find homes from verified owners. I can answer questions about listings and suggest a viewing time.",
              )}
            </Bubble>
            <div className="flex flex-wrap gap-2 pl-1">
              {examples.map((e) => (
                <button key={e} type="button" onClick={() => send(e)} className="rounded-full border border-ink-300 bg-white px-3 py-1.5 text-left text-sm text-ink-800 hover:border-navy-700">
                  {e}
                </button>
              ))}
            </div>
          </div>
        )}
        {items.map((it, i) => (
          <div key={i} className="space-y-3">
            <Bubble role={it.role}>{it.text}</Bubble>
            {it.cards && it.cards.length > 0 && (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
                {it.cards.map((c) => <MiniCard key={c.id} c={c} />)}
              </div>
            )}
            {it.proposals?.map((p, j) => <ProposalCard key={j} p={p} loggedIn={loggedIn} />)}
          </div>
        ))}
        {pending && (
          <Bubble role="assistant">
            <span className="inline-flex items-center gap-2 text-ink-600">
              <span className="h-2 w-2 animate-pulse rounded-full bg-navy-700" />
              {L("Caut în anunțuri…", "Searching listings…")}
            </span>
          </Bubble>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>
      )}

      {full ? (
        <button type="button" onClick={reset} className={btnCls("primary")}>{L("Pornește o conversație nouă", "Start a new conversation")}</button>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(text);
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <label className="sr-only" htmlFor="asistent-text">{L("Mesajul tău", "Your message")}</label>
          <textarea
            id="asistent-text"
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, maxChars))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(text);
              }
            }}
            rows={2}
            placeholder={L("De ex.: 3 camere în Iași, sub 120.000 €, cu balcon", "E.g.: 3-room flat in Iași, under €120,000, with a balcony")}
            className={`${inputCls} resize-none`}
          />
          <button type="submit" disabled={pending || text.trim().length < 2} className={btnCls("primary", "sm:w-36")}>
            {pending ? L("Se gândește…", "Thinking…") : L("Trimite", "Send")}
          </button>
        </form>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-500">
        <span>
          {L(
            "Răspunsurile sunt generate de AI și pot conține greșeli; verifică detaliile în anunț. Nu scrie date personale. Conversația se păstrează 30 de zile.",
            "Answers are generated by AI and may contain mistakes; check the details in the listing. Do not share personal data. The conversation is kept for 30 days.",
          )}
        </span>
        {items.length > 0 && !full && (
          <button type="button" onClick={reset} className="font-semibold text-navy-700 underline">{L("Conversație nouă", "New conversation")}</button>
        )}
      </div>
    </div>
  );
}

function Bubble({ role, children }: { role: "user" | "assistant"; children: React.ReactNode }) {
  const mine = role === "user";
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[85%] whitespace-pre-line rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed ${mine ? "bg-navy-700 text-white" : "bg-ink-100 text-ink-900"}`}>
        {children}
      </div>
    </div>
  );
}

function MiniCard({ c }: { c: ChatCard }) {
  const L = useL();
  return (
    <Link href={`/anunturi/${c.id}`} className="group flex flex-col overflow-hidden rounded-2xl border border-ink-200 bg-white text-ink-900 no-underline shadow-[0_6px_18px_rgba(14,26,51,.06)] hover:shadow-[0_14px_36px_rgba(14,26,51,.12)]">
      <div className="relative aspect-[4/3] bg-ink-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={c.cover ?? PLACEHOLDER} alt="" loading="lazy" className="h-full w-full object-cover" />
        <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-bold ${c.verified ? "bg-gold-400 text-navy-900" : "bg-white text-ink-700"}`}>
          {c.verified ? `✓ ${L("Proprietar verificat", "Verified owner")}` : L("În curs de verificare", "Being verified")}
        </span>
      </div>
      <div className="space-y-0.5 p-3">
        <div className="text-[17px] font-extrabold">{c.price}</div>
        <div className="line-clamp-2 text-sm font-semibold">{c.title}</div>
        <div className="text-xs text-ink-600">{c.specs}</div>
        <div className="text-xs text-ink-600">{c.place}</div>
      </div>
    </Link>
  );
}

function ProposalCard({ p, loggedIn }: { p: ChatProposal; loggedIn: boolean }) {
  const L = useL();
  return (
    <div className="rounded-2xl border border-gold-200 bg-gold-50 p-4">
      <div className="text-sm font-bold text-gold-800">{p.kind === "open_house" ? L("Open house", "Open house") : L("Vizionare propusă", "Suggested viewing")}</div>
      <div className="mt-1 text-[17px] font-extrabold text-ink-900">{p.label}</div>
      <div className="text-sm text-ink-700">{p.title}</div>
      {loggedIn ? (
        <ActionForm action={p.kind === "open_house" ? joinOpenHouse : bookSlot} className="mt-3 flex flex-col gap-2">
          <input type="hidden" name="listingId" value={p.listingId} />
          {p.start != null && <input type="hidden" name="start" value={String(p.start)} />}
          {p.openHouseId && <input type="hidden" name="openHouseId" value={p.openHouseId} />}
          <Submit>{p.kind === "open_house" ? L("Confirmă înscrierea", "Confirm sign-up") : L("Confirmă vizionarea", "Confirm the viewing")}</Submit>
          <p className="text-xs text-ink-600">{L("Adresa exactă o primești în pagina Vizionări după ce vizionarea e confirmată.", "You get the exact address on the Viewings page once the viewing is confirmed.")}</p>
        </ActionForm>
      ) : (
        <Link href={`/cont/inregistrare?rol=buyer&next=${encodeURIComponent("/asistent")}`} className={btnCls("primary", "mt-3 w-full text-center")}>
          {L("Fă-ți cont gratuit ca să confirmi", "Create a free account to confirm")}
        </Link>
      )}
    </div>
  );
}

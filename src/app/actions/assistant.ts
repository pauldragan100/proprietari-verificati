"use server";

import { sql } from "@/lib/db";
import { audit, getCurrentUser } from "@/lib/auth";
import { getL, getLocale } from "@/lib/locale";
import { clientIp, hit, limited } from "@/lib/rate-limit";
import { runAssistantTurn, type ChatItem } from "@/lib/agent";
import { loadChat, visitorKey } from "@/lib/assistant-chat";
import { CHAT_LIMITS, CHAT_MAX_CHARS, CHAT_MAX_TURNS } from "@/lib/agent-rules";
import { aiConfigured } from "@/lib/ai";

export type AskResult = { chatId?: string; item?: ChatItem; error?: string; full?: boolean };

/** Un mesaj către agentul imobiliar virtual. */
export async function askAssistant(input: { chatId: string | null; text: string }): Promise<AskResult> {
  const L = await getL();
  const locale = await getLocale();
  const text = String(input.text ?? "").trim();
  if (text.length < 2) return { error: L("Scrie ce cauți.", "Tell me what you are looking for.") };
  if (text.length > CHAT_MAX_CHARS) return { error: L(`Mesajul are maxim ${CHAT_MAX_CHARS} de caractere.`, `Messages can have at most ${CHAT_MAX_CHARS} characters.`) };
  if (!aiConfigured()) return { error: L("Asistentul virtual nu e încă activ. Între timp, folosește căutarea.", "The virtual assistant is not active yet. Meanwhile, please use the search.") };

  const user = await getCurrentUser();
  const vkey = user ? await visitorKey(false) : await visitorKey(true);
  const ip = await clientIp();

  // Limite anti-abuz și de cost: pe cont sau, fără cont, pe IP.
  const key = user ? `u:${user.id}` : `ip:${ip}`;
  const perHour = user ? CHAT_LIMITS.userPerHour : CHAT_LIMITS.anonPerHour;
  const perDay = user ? CHAT_LIMITS.userPerDay : CHAT_LIMITS.anonPerDay;
  if ((await limited("asistent", [{ key, limit: perHour }], 60)) || (await limited("asistent", [{ key, limit: perDay }], 60 * 24)))
    return { error: L("Ai trimis multe mesaje într-un timp scurt. Mai încearcă puțin mai târziu.", "You have sent a lot of messages in a short time. Please try again a bit later.") };

  const chat = input.chatId ? await loadChat(input.chatId, user?.id ?? null, vkey) : null;
  if (chat && chat.turns >= CHAT_MAX_TURNS)
    return { full: true, error: L("Conversația a ajuns la limită. Pornește una nouă.", "This conversation has reached its limit. Please start a new one.") };
  await hit("asistent", [key]);

  const r = await runAssistantTurn({ history: chat?.history ?? [], text, userId: user?.id ?? null, locale });
  if (!r.ok) {
    const msg = {
      no_ai: L("Asistentul virtual nu e încă activ.", "The virtual assistant is not active yet."),
      budget: L("Asistentul a avut mulți vizitatori azi și s-a oprit până mâine. Folosește între timp căutarea.", "The assistant has had many visitors today and is paused until tomorrow. Please use the search meanwhile."),
      refusal: L("Nu te pot ajuta cu asta. Te pot ajuta să găsești o locuință sau să programezi o vizionare.", "I can’t help with that. I can help you find a home or book a viewing."),
      error: L("Ceva n-a mers. Încearcă din nou peste un minut.", "Something went wrong. Please try again in a minute."),
    }[r.reason];
    return { error: msg };
  }
  const userItem: ChatItem = { role: "user", text };
  const display = [...(chat?.display ?? []), userItem, r.item];
  let chatId = chat?.id;
  if (chat) {
    // Scriem doar dacă nimeni n-a scris între timp în aceeași conversație (de ex. două ferestre deschise).
    const [u] = await sql<{ id: string }[]>`
      update assistant_chats set history = ${sql.json(r.history as never)}, display = ${sql.json(display as never)},
        turns = turns + 1, updated_at = now(), user_id = coalesce(user_id, ${user?.id ?? null})
      where id = ${chat.id} and turns = ${chat.turns} returning id`;
    if (!u) return { error: L("Conversația s-a schimbat în altă fereastră. Reîncarcă pagina.", "The conversation changed in another window. Please reload the page.") };
  } else {
    [{ id: chatId }] = await sql<{ id: string }[]>`
      insert into assistant_chats (user_id, visitor_key, locale, history, display, turns)
      values (${user?.id ?? null}, ${user ? null : vkey}, ${locale}, ${sql.json(r.history as never)}, ${sql.json(display as never)}, 1)
      returning id`;
    await audit(user?.id ?? null, "asistent.conversatie", chatId);
  }
  return { chatId, item: r.item };
}

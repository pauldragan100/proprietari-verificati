import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { getL, titleMeta } from "@/lib/locale";
import { latestChat } from "@/lib/assistant-chat";
import { aiConfigured } from "@/lib/ai";
import { CHAT_MAX_CHARS, CHAT_MAX_TURNS } from "@/lib/agent-rules";
import { AssistantChat } from "@/components/assistant-chat";
import { btnCls } from "@/components/ui";

export function generateMetadata() {
  return titleMeta("Agentul virtual: spune ce cauți", "Virtual agent: tell us what you need");
}

export default async function Page() {
  const L = await getL();
  const user = await getCurrentUser();
  const chat = aiConfigured() ? await latestChat(user?.id ?? null) : null;
  const resume = chat && chat.turns < CHAT_MAX_TURNS ? chat : null;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-gold-700">{L("Nou · agent imobiliar virtual", "New · virtual real-estate agent")}</p>
        <h1 className="mt-1 text-[30px] font-extrabold leading-tight tracking-[-0.01em]">
          {L("Spune ce cauți, găsim noi anunțurile potrivite", "Tell us what you need, we find the right listings")}
        </h1>
        <p className="mt-2 text-ink-600">
          {L(
            "Scrie liber, ca unui prieten: zona, bugetul, câte camere, ce e important pentru tine. Agentul caută doar printre proprietarii de pe platformă, fără comision, și îți poate propune o oră de vizionare din calendarul proprietarului.",
            "Write freely, as you would to a friend: area, budget, rooms, what matters to you. The agent only searches owners on this platform, with no commission, and can suggest a viewing time from the owner’s calendar.",
          )}
        </p>
      </div>
      {aiConfigured() ? (
        <AssistantChat
          initialId={resume?.id ?? null}
          initialItems={resume?.display ?? []}
          loggedIn={Boolean(user)}
          maxChars={CHAT_MAX_CHARS}
        />
      ) : (
        <div className="rounded-[20px] border-[1.5px] border-dashed border-ink-300 p-8 text-center">
          <h2 className="mb-2 text-xl font-bold">{L("Agentul virtual pornește în curând", "The virtual agent is coming soon")}</h2>
          <p className="mb-4 text-ink-600">{L("Până atunci, găsești toate anunțurile în căutare.", "Until then, you can find every listing in the search.")}</p>
          <Link href="/anunturi" className={btnCls("primary")}>{L("Caută locuințe", "Search homes")}</Link>
        </div>
      )}
    </div>
  );
}

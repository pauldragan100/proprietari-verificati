import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listConversations } from "@/lib/messages";
import { Card } from "@/components/ui";

export const metadata = { title: "Mesaje" };

export default async function Page() {
  const user = await requireUser();
  const conversations = await listConversations(user.id);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">Mesaje</h1>
      {conversations.length === 0 && (
        <p className="text-sm text-ink-600">
          Nicio conversație încă. {user.role === "buyer" && <Link href="/anunturi" className="underline">Caută o locuință</Link>}
        </p>
      )}
      {conversations.map((c) => (
        <Link key={c.id} href={`/mesaje/${c.id}`} className="block">
          <Card className={`flex items-center gap-3 hover:border-gold-300 ${c.unread ? "border-gold-400" : ""}`}>
            <div className="min-w-0 flex-1">
              <p className={`truncate ${c.unread ? "font-semibold" : "font-medium"}`}>{c.listingTitle}</p>
              <p className="text-sm text-ink-600">
                {c.role === "buyer" ? `Proprietar: ${c.otherName}` : `Cumpărător: ${c.otherName}`}
              </p>
            </div>
            {c.unread && <span className="h-2.5 w-2.5 rounded-full bg-navy-700" aria-label="necitit" />}
          </Card>
        </Link>
      ))}
    </div>
  );
}

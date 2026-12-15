import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { Card } from "@/components/ui";

export const metadata = { title: "Utilizatori" };

export default async function Page({ searchParams }: PageProps<"/admin/utilizatori">) {
  await requireUser(["admin"]);
  const { q } = await searchParams;
  const term = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const rows = term.length >= 2
    ? await sql<{ id: string; fullName: string; email: string; role: string; status: string }[]>`
        select id, full_name, email, role, status from users
        where full_name ilike ${"%" + term + "%"} or email ilike ${"%" + term + "%"} or phone like ${"%" + term.replace(/\D/g, "") + "%"}
        order by created_at desc limit 50`
    : [];
  return (
    <div className="space-y-4">
      <Link href="/admin" className="text-sm underline">← Revizuire</Link>
      <h1 className="text-2xl font-extrabold">Utilizatori</h1>
      <form className="flex max-w-md gap-2">
        <input name="q" defaultValue={term} aria-label="Caută" className="min-h-11 flex-1 rounded-xl border border-ink-300 px-3 text-sm" />
        <button className="rounded-xl bg-navy-700 px-4 text-sm font-bold text-white">Caută</button>
      </form>
      {rows.map((u) => (
        <Card key={u.id}>
          <Link href={`/admin/utilizator/${u.id}`} className="font-bold underline">{u.fullName}</Link> · {u.email} · {u.role} · {u.status}
        </Card>
      ))}
      {term && rows.length === 0 && <p className="text-sm text-ink-600">Niciun rezultat.</p>}
    </div>
  );
}

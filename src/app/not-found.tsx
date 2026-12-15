import Link from "next/link";
import { btnCls } from "@/components/ui";
import { getL } from "@/lib/locale";

export default async function NotFound() {
  const L = await getL();
  return (
    <div className="mx-auto max-w-md space-y-4 py-16 text-center">
      <h1 className="text-[28px] font-extrabold">{L("Pagina nu există", "Page not found")}</h1>
      <p className="text-ink-600">{L("Anunțul a fost poate retras sau linkul e greșit.", "The listing may have been withdrawn, or the link is wrong.")}</p>
      <Link href="/anunturi" className={btnCls("primary")}>{L("Vezi anunțurile", "See listings")}</Link>
    </div>
  );
}

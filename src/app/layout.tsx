import type { Metadata } from "next";
import Link from "next/link";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { getCurrentUser } from "@/lib/auth";
import { logout } from "./actions/auth";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/site";
import { unreadCount } from "@/lib/messages";
import { favoriteCount } from "@/lib/listings";
import { btnCls } from "@/components/ui";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description: SITE_TAGLINE,
};

const navLink = "rounded-lg px-2 py-3 text-[15px] font-semibold text-ink-900 no-underline hover:text-navy-700";

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5 py-2 text-[19px] font-extrabold text-ink-900 no-underline">
      <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-navy-700">
        <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.4}>
          <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
        </svg>
      </span>
      <span>
        Proprietari<span className="text-gold-600">Verificați</span>
      </span>
    </Link>
  );
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const user = await getCurrentUser();
  const [unread, favs] = user ? await Promise.all([unreadCount(user.id), favoriteCount(user.id)]) : [0, 0];
  const isOwner = user && user.role !== "buyer";
  return (
    <html lang="ro" className={`h-full antialiased ${jakarta.variable}`}>
      <body className="flex min-h-full flex-col font-sans">
        <header className="border-b border-ink-200 bg-white">
          <div className="mx-auto flex min-h-[72px] max-w-[1200px] flex-wrap items-center justify-between gap-3 px-6">
            <Logo />
            <nav aria-label="Meniu" className="flex flex-wrap items-center gap-1.5">
              <Link href="/anunturi" className={navLink}>Cumpără</Link>
              <Link href="/anunturi?tip=inchiriere" className={navLink}>Închiriază</Link>
              <Link href="/#cum" className={navLink}>Cum funcționează</Link>
              {user?.role === "admin" && <Link href="/admin" className={navLink}>Revizuire</Link>}
              <Link href="/favorite" className={navLink}>
                Favorite{favs > 0 && ` (${favs})`}
              </Link>
              {user && (
                <Link href="/mesaje" className={navLink}>
                  Mesaje
                  {unread > 0 && (
                    <span className="ml-1 rounded-full bg-gold-400 px-1.5 py-0.5 text-xs font-bold text-gold-900">{unread}</span>
                  )}
                </Link>
              )}
              {isOwner && <Link href="/proprietar" className={navLink}>Contul meu</Link>}
              {user ? (
                <form action={logout}>
                  <button className={`${navLink} cursor-pointer`} title={user.fullName}>Ieșire</button>
                </form>
              ) : (
                <Link href="/cont/autentificare" className={navLink}>Intră în cont</Link>
              )}
            </nav>
            <Link href={isOwner ? "/proprietar/proprietate/noua" : "/cont/inregistrare?rol=owner"} className={btnCls("accent")}>
              <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
                <path d="M12 5v14M5 12h14" />
              </svg>
              Adaugă anunț gratuit
            </Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1200px] flex-1 px-6 pb-16 pt-8">{children}</main>
        <footer className="bg-navy-900 py-10 text-[#B8C2D6]">
          <div className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-6 px-6 text-sm">
            <div>
              <b className="text-[17px] text-white">{SITE_NAME}</b>
              <div className="mt-1.5">Locuințe în București și Ilfov, direct de la proprietari.</div>
              <div className="mt-1.5">Nu plătiți niciodată avansuri înainte de notar.</div>
            </div>
            <div className="flex flex-wrap gap-5">
              <Link href="/termeni" className="text-[#B8C2D6] hover:text-white">Termeni</Link>
              <Link href="/confidentialitate" className="text-[#B8C2D6] hover:text-white">Confidențialitate</Link>
              <Link href="/#cum" className="text-[#B8C2D6] hover:text-white">Cum verificăm</Link>
              <span>© {new Date().getFullYear()} {SITE_NAME}</span>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}

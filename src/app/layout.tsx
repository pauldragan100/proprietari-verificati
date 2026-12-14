import type { Metadata } from "next";
import Link from "next/link";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { getCurrentUser } from "@/lib/auth";
import { logout } from "./actions/auth";
import { Suspense } from "react";
import { SITE_NAME, SITE_NAME_EN, SITE_TAGLINE, SITE_TAGLINE_EN } from "@/lib/site";
import { getL, getLocale } from "@/lib/locale";
import { makeL } from "@/lib/i18n";
import { LocaleProvider } from "@/components/locale-provider";
import { LangSwitch } from "@/components/lang-switch";
import { unreadCount } from "@/lib/messages";
import { unreadNotifications } from "@/lib/notifications";
import { favoriteCount } from "@/lib/listings";
import { btnCls } from "@/components/ui";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const L = await getL();
  return {
    title: { default: L(SITE_NAME, SITE_NAME_EN), template: `%s · ${L(SITE_NAME, SITE_NAME_EN)}` },
    description: L(SITE_TAGLINE, SITE_TAGLINE_EN),
  };
}

const navLink = "rounded-lg px-2 py-3 text-[15px] font-semibold text-ink-900 no-underline hover:text-navy-700";

function Logo({ en }: { en: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5 py-2 text-[19px] font-extrabold text-ink-900 no-underline">
      <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-navy-700">
        <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.4}>
          <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
        </svg>
      </span>
      {en ? (
        <span>
          Verified<span className="text-gold-600">Owners</span>
        </span>
      ) : (
        <span>
          Proprietari<span className="text-gold-600">Verificați</span>
        </span>
      )}
    </Link>
  );
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const user = await getCurrentUser();
  const [unread, favs, notes] = user ? await Promise.all([unreadCount(user.id), favoriteCount(user.id), unreadNotifications(user.id)]) : [0, 0, 0];
  const isOwner = user && user.role !== "buyer";
  const locale = await getLocale();
  const L = makeL(locale);
  return (
    <html lang={locale} className={`h-full antialiased ${jakarta.variable}`}>
      <body className="flex min-h-full flex-col font-sans">
        <LocaleProvider locale={locale}>
        <header className="border-b border-ink-200 bg-white">
          <div className="mx-auto flex min-h-[72px] max-w-[1200px] flex-wrap items-center justify-between gap-3 px-6">
            <Logo en={locale === "en"} />
            <nav aria-label="Meniu" className="flex flex-wrap items-center gap-1.5">
              <Link href="/anunturi" className={navLink}>{L("Cumpără", "Buy")}</Link>
              <Link href="/anunturi?tip=inchiriere" className={navLink}>{L("Închiriază", "Rent")}</Link>
              <Link href="/#cum" className={navLink}>{L("Cum funcționează", "How it works")}</Link>
              {user?.role === "admin" && <Link href="/admin" className={navLink}>{L("Revizuire", "Review")}</Link>}
              <Link href="/favorite" className={navLink}>
                {L("Favorite", "Favourites")}{favs > 0 && ` (${favs})`}
              </Link>
              {user && (
                <Link href="/mesaje" className={navLink}>
                  {L("Mesaje", "Messages")}
                  {unread > 0 && (
                    <span className="ml-1 rounded-full bg-gold-400 px-1.5 py-0.5 text-xs font-bold text-gold-900">{unread}</span>
                  )}
                </Link>
              )}
              {user && <Link href="/vizionari" className={navLink}>{L("Vizionări", "Viewings")}</Link>}
              {user && (
                <Link href="/notificari" className={`${navLink} relative`} aria-label={L(`Notificări${notes ? ` (${notes} noi)` : ""}`, `Notifications${notes ? ` (${notes} new)` : ""}`)}>
                  <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} className="inline">
                    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0" />
                  </svg>
                  {notes > 0 && (
                    <span className="ml-0.5 rounded-full bg-gold-400 px-1.5 py-0.5 text-xs font-bold text-gold-900">{notes}</span>
                  )}
                </Link>
              )}
              {isOwner && <Link href="/proprietar" className={navLink}>{L("Contul meu", "My account")}</Link>}
              {user ? (
                <form action={logout}>
                  <button className={`${navLink} cursor-pointer`} title={user.fullName}>{L("Ieșire", "Log out")}</button>
                </form>
              ) : (
                <Link href="/cont/autentificare" className={navLink}>{L("Intră în cont", "Log in")}</Link>
              )}
            </nav>
            <div className="flex items-center gap-2.5">
            <Suspense fallback={null}>
              <LangSwitch />
            </Suspense>
            <Link href={isOwner ? "/proprietar/proprietate/noua" : "/cont/inregistrare?rol=owner"} className={btnCls("accent")}>
              <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
                <path d="M12 5v14M5 12h14" />
              </svg>
              {L("Adaugă anunț gratuit", "List your home for free")}
            </Link>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1200px] flex-1 px-6 pb-16 pt-8">{children}</main>
        <footer className="bg-navy-900 py-10 text-[#B8C2D6]">
          <div className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-6 px-6 text-sm">
            <div>
              <b className="text-[17px] text-white">{L(SITE_NAME, SITE_NAME_EN)}</b>
              <div className="mt-1.5">{L("Locuințe în toată România, direct de la proprietari.", "Homes all over Romania, straight from the owners.")}</div>
              <div className="mt-1.5">{L("Nu plătiți niciodată avansuri înainte de notar.", "Never pay a deposit before signing at the notary.")}</div>
            </div>
            <div className="flex flex-wrap gap-5">
              <Link href="/termeni" className="text-[#B8C2D6] hover:text-white">{L("Termeni", "Terms")}</Link>
              <Link href="/confidentialitate" className="text-[#B8C2D6] hover:text-white">{L("Confidențialitate", "Privacy")}</Link>
              <Link href="/#cum" className="text-[#B8C2D6] hover:text-white">{L("Cum verificăm", "How we verify")}</Link>
              <span>© {new Date().getFullYear()} {L(SITE_NAME, SITE_NAME_EN)}</span>
            </div>
          </div>
        </footer>
        </LocaleProvider>
      </body>
    </html>
  );
}

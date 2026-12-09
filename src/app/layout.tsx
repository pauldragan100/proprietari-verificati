import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { getCurrentUser } from "@/lib/auth";
import { logout } from "./actions/auth";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/site";
import { unreadCount } from "@/lib/messages";

export const metadata: Metadata = {
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description: SITE_TAGLINE,
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const user = await getCurrentUser();
  const unread = user ? await unreadCount(user.id) : 0;
  return (
    <html lang="ro" className="h-full antialiased">
      <body className="flex min-h-full flex-col font-sans">
        <header className="border-b border-stone-200 bg-white">
          <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 text-sm">
            <Link href="/" className="text-base font-semibold text-emerald-800">
              {SITE_NAME}
            </Link>
            <Link href="/anunturi" className="text-stone-700 hover:text-stone-950">
              Anunțuri
            </Link>
            <div className="ml-auto flex items-center gap-4">
              {user?.role === "admin" && (
                <Link href="/admin" className="text-stone-700 hover:text-stone-950">
                  Revizuire
                </Link>
              )}
              {user ? (
                <>
                  <Link href="/mesaje" className="text-stone-700 hover:text-stone-950">
                    Mesaje{unread > 0 && <span className="ml-1 rounded-full bg-emerald-700 px-1.5 py-0.5 text-xs text-white">{unread}</span>}
                  </Link>
                  {user.role !== "buyer" && (
                    <Link href="/proprietar" className="text-stone-700 hover:text-stone-950">
                      Contul meu
                    </Link>
                  )}
                  <span className="hidden text-stone-500 sm:inline">{user.fullName}</span>
                  <form action={logout}>
                    <button className="text-stone-700 hover:text-stone-950">Ieșire</button>
                  </form>
                </>
              ) : (
                <>
                  <Link href="/cont/autentificare" className="text-stone-700 hover:text-stone-950">
                    Intră în cont
                  </Link>
                  <Link
                    href="/cont/inregistrare?rol=owner"
                    className="rounded-md bg-emerald-700 px-3 py-1.5 font-medium text-white hover:bg-emerald-800"
                  >
                    Vinde fără agent
                  </Link>
                </>
              )}
            </div>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
        <footer className="border-t border-stone-200 bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap gap-x-6 gap-y-2 px-4 py-6 text-xs text-stone-500">
            <span>© {new Date().getFullYear()} {SITE_NAME}</span>
            <Link href="/termeni" className="hover:text-stone-800">Termeni și condiții</Link>
            <Link href="/confidentialitate" className="hover:text-stone-800">Confidențialitate</Link>
            <span>Nu plătiți niciodată avansuri înainte de notar.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}

import "server-only";
import { cookies } from "next/headers";
import { getIronSession } from "iron-session";

export type SessionData = {
  userId?: string;
  /** users.session_version la momentul autentificării; altă valoare în DB = sesiune revocată (PV-07). */
  v?: number;
  /** Parola a fost corectă, dar contul de administrator mai cere codul 2FA. */
  pending2fa?: { userId: string; next: string; at: number };
};

const password = process.env.SESSION_PASSWORD;
if (!password || password.length < 32) {
  throw new Error("SESSION_PASSWORD trebuie să aibă minim 32 de caractere");
}

export async function getSession() {
  return getIronSession<SessionData>(await cookies(), {
    password: password!,
    cookieName: "pv_session",
    ttl: 60 * 60 * 24 * 14,
    cookieOptions: {
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      sameSite: "lax",
      path: "/",
    },
  });
}

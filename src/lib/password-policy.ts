import "server-only";
import { createHash } from "node:crypto";
import type { Translate } from "./i18n";

const COMMON = ["parola", "password", "qwerty", "123456", "azerty", "romania", "bucuresti", "iloveyou", "admin", "letmein"];

/** Motivul pentru care o parolă nu e acceptată, sau null (PV-21). */
export async function passwordProblem(pw: string, L: Translate, context: string[] = []): Promise<string | null> {
  if (pw.length < 10) return L("Parola trebuie să aibă minim 10 caractere.", "The password needs at least 10 characters.");
  // bcrypt folosește doar primii 72 de octeți: o limită clară evită parole care „par” diferite.
  if (Buffer.byteLength(pw, "utf8") > 72) return L("Parola poate avea cel mult 72 de caractere (fără diacritice).", "The password can have at most 72 characters.");
  const lower = pw.toLowerCase();
  if (new Set(lower).size < 5) return L("Parola e prea simplă: folosește mai multe caractere diferite.", "The password is too simple: use more different characters.");
  if (COMMON.some((w) => lower.includes(w)) && lower.replace(/[^a-z]/g, "").length <= 10)
    return L("Parola e prea ușor de ghicit.", "The password is too easy to guess.");
  for (const c of context.map((x) => x.toLowerCase()).filter((x) => x.length >= 4))
    if (lower.includes(c)) return L("Parola nu trebuie să conțină numele sau e-mailul tău.", "The password must not contain your name or e-mail.");
  if (await pwned(pw)) return L("Această parolă apare în scurgeri de date publice. Alege alta.", "This password appears in public data breaches. Choose another one.");
  return null;
}

/** Verificare k-anonimă la Have I Been Pwned: pleacă doar primele 5 caractere din SHA-1. Fără răspuns → acceptă. */
async function pwned(pw: string): Promise<boolean> {
  if (process.env.HIBP_CHECK === "off") return false;
  const h = createHash("sha1").update(pw).digest("hex").toUpperCase();
  try {
    const r = await fetch(`https://api.pwnedpasswords.com/range/${h.slice(0, 5)}`, {
      headers: { "Add-Padding": "true" },
      signal: AbortSignal.timeout(2500),
    });
    if (!r.ok) return false;
    const body = await r.text();
    return body.split("\n").some((l) => {
      const [suffix, count] = l.trim().split(":");
      return suffix === h.slice(5) && Number(count) > 0;
    });
  } catch {
    return false;
  }
}

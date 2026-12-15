/**
 * O cale internă sigură pentru redirect după autentificare sau schimbarea limbii (PV-17).
 * Acceptă doar căi relative la site, fără „//”, „\” sau caractere de control.
 */
export function safePath(raw: unknown, fallback = "/"): string {
  const p = typeof raw === "string" ? raw : "";
  if (!p.startsWith("/") || p.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(p)) return fallback;
  try {
    const u = new URL(p, "https://pv.invalid");
    if (u.origin !== "https://pv.invalid") return fallback;
    return u.pathname + u.search + u.hash;
  } catch {
    return fallback;
  }
}

import "server-only";

/**
 * Trimite un e-mail prin Resend (https://resend.com), dacă e configurat RESEND_API_KEY.
 * Fără cheie nu trimite nimic și întoarce „skipped”, iar restul site-ului merge normal.
 */
export async function sendEmail(m: { to: string; subject: string; text: string }): Promise<"sent" | "skipped" | "failed"> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return "skipped";
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [m.to], subject: m.subject, text: m.text }),
    });
    if (!r.ok) console.error("e-mail eșuat", r.status, await r.text().catch(() => ""));
    return r.ok ? "sent" : "failed";
  } catch (e) {
    console.error("e-mail eșuat", e);
    return "failed";
  }
}

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

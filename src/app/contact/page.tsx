import { getCurrentUser } from "@/lib/auth";
import { ActionForm, Submit } from "@/components/form";
import { Card, Field, inputCls } from "@/components/ui";
import { sendContact } from "@/app/actions/contact";
import { OperatorBlock } from "@/components/legal/operator";
import { getL, getLocale, titleMeta } from "@/lib/locale";

export function generateMetadata() {
  return titleMeta("Contact", "Contact");
}

export default async function Page({ searchParams }: PageProps<"/contact">) {
  const { tip } = await searchParams;
  const user = await getCurrentUser();
  const L = await getL();
  const en = (await getLocale()) === "en";
  const kind = typeof tip === "string" && ["general", "gdpr", "contestatie", "frauda"].includes(tip) ? tip : "general";
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="text-[28px] font-extrabold tracking-[-0.01em]">{L("Contact", "Contact")}</h1>
      <OperatorBlock en={en} />
      <Card>
        <ActionForm action={sendContact} resetOnOk>
          <Field label={L("Nume", "Name")}>
            <input name="name" required defaultValue={user?.fullName} autoComplete="name" className={inputCls} />
          </Field>
          <Field label="E-mail">
            <input name="email" type="email" required defaultValue={user?.email} autoComplete="email" className={inputCls} />
          </Field>
          <Field label={L("Despre ce e vorba", "What is it about")}>
            <select name="kind" defaultValue={kind} className={inputCls}>
              <option value="general">{L("Întrebare", "Question")}</option>
              <option value="frauda">{L("Sesizare de fraudă sau anunț fals", "Fraud or fake listing report")}</option>
              <option value="contestatie">{L("Contestație (cont suspendat, anunț sau verificare respinsă)", "Appeal (suspended account, rejected listing or check)")}</option>
              <option value="gdpr">{L("Cerere GDPR (acces, rectificare, ștergere, opoziție)", "GDPR request (access, rectification, erasure, objection)")}</option>
            </select>
          </Field>
          <Field label={L("Mesaj", "Message")}>
            <textarea name="body" required minLength={10} maxLength={5000} rows={6} className={inputCls} />
          </Field>
          <div aria-hidden className="hidden">
            <input name="website" tabIndex={-1} autoComplete="off" />
          </div>
          <Submit>{L("Trimite", "Send")}</Submit>
        </ActionForm>
      </Card>
    </div>
  );
}

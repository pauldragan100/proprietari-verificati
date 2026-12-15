import { CONTACT_EMAIL, OPERATOR } from "@/lib/site";

/** Datele operatorului; dacă nu sunt încă setate, spune asta deschis, fără să inventeze nimic. */
export function OperatorBlock({ en = false }: { en?: boolean }) {
  if (!OPERATOR.name)
    return (
      <p className="rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-900">
        {en
          ? "The operator's legal details (name, registration number, address) are being completed. Until then, the platform runs as a closed beta. Contact us through the contact form."
          : "Datele juridice ale operatorului (denumire, CUI, sediu) sunt în curs de completare. Până atunci platforma funcționează ca beta închis. Ne poți scrie prin formularul de contact."}
      </p>
    );
  return (
    <p>
      <b>{OPERATOR.name}</b>
      {OPERATOR.id && <>, {en ? "registration no." : "CUI"} {OPERATOR.id}</>}
      {OPERATOR.address && <>, {en ? "registered office" : "sediul"}: {OPERATOR.address}</>}
      {CONTACT_EMAIL && <>, e-mail: {CONTACT_EMAIL}</>}.
    </p>
  );
}

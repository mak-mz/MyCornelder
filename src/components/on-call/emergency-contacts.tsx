import { Phone } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { type EmergencyContact, telHref } from "@/modules/oncall/contacts";

/** Emergency numbers as tap-to-call rows. */
export async function EmergencyContacts({
  contacts,
}: {
  contacts: readonly EmergencyContact[];
}) {
  const t = await getTranslations("onCall");
  if (contacts.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("noContacts")}</p>;
  }
  return (
    <ul className="divide-border divide-y">
      {contacts.map((contact) => (
        <li key={`${contact.label}-${contact.phone}`}>
          <a
            href={telHref(contact.phone)}
            aria-label={t("call", { label: contact.label })}
            className="hover:bg-surface-muted -mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-2.5 text-sm"
          >
            <span className="font-medium">{contact.label}</span>
            <span className="text-primary inline-flex items-center gap-1.5 font-semibold tabular-nums">
              <Phone className="size-3.5" aria-hidden="true" />
              {contact.phone}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

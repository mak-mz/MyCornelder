import { ExternalLink, Mail, Moon, Phone, Sun } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { cn } from "@/lib/utils";
import { telHref } from "@/modules/oncall/contacts";
import type { RosterTable as Table, RosterTableRow } from "@/modules/oncall/pdf-table";

/** How many rows below share this row's value (merged cells, as in the PDF). */
function spans<T>(rows: readonly T[], key: (row: T) => string): number[] {
  return rows.map((row, index) => {
    if (index > 0 && key(rows[index - 1] as T) === key(row) && key(row)) return 0;
    let span = 1;
    while (index + span < rows.length && key(rows[index + span] as T) === key(row))
      span += 1;
    return span;
  });
}

function PhoneLink({ phone, label }: { phone: string | null; label: string }) {
  if (!phone) return <span className="text-muted-foreground">—</span>;
  return (
    <a
      href={telHref(phone)}
      aria-label={label}
      className="text-primary inline-flex items-center gap-1 font-medium whitespace-nowrap tabular-nums hover:underline"
    >
      <Phone className="size-3" aria-hidden="true" />
      {phone}
    </a>
  );
}

function EmailLink({ email, label }: { email: string | null; label: string }) {
  if (!email) return <span className="text-muted-foreground">—</span>;
  return (
    <a
      href={`mailto:${email}`}
      aria-label={label}
      className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs whitespace-nowrap"
    >
      <Mail className="size-3 shrink-0" aria-hidden="true" />
      {email}
    </a>
  );
}

/** Day (07h/19h) and night (19h/07h) shifts look different at a glance. */
function Shift({ shift }: { shift: string }) {
  if (!shift) return null;
  const night = /^(1[89]|2\d)h/i.test(shift);
  const Icon = night ? Moon : Sun;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        night ? "bg-sidebar text-white" : "bg-warning-soft text-warning",
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      {shift}
    </span>
  );
}

const CELL = "border-border border-b px-3 py-2 align-top";

/**
 * The weekly on-call table read from the emailed PDF: one block per section
 * (SOA, SEGA, maintenance…), then the support and emergency numbers.
 */
export async function RosterTable({ table }: { table: Table }) {
  const t = await getTranslations("onCall.table");
  const headers = [
    t("date"),
    t("shift"),
    t("name"),
    t("phone"),
    t("altPhone"),
    t("email"),
  ];

  return (
    <div className="border-border bg-surface overflow-hidden rounded-lg border">
      <div className="bg-sidebar flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 text-white">
        <p className="font-semibold">{table.title}</p>
        {table.week ? (
          <p className="text-accent text-sm font-semibold">
            {t("weekNumber", { week: table.week })}
          </p>
        ) : null}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-sm">
          <thead>
            <tr className="bg-surface-muted text-muted-foreground text-left text-xs">
              {headers.map((header) => (
                <th key={header} scope="col" className={cn(CELL, "font-medium")}>
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          {table.sections.map((section, sectionIndex) => (
            <SectionRows key={`${section.title}-${sectionIndex}`} {...section} t={t} />
          ))}
        </table>
      </div>
      {table.contacts.length > 0 ? <ContactRows table={table} t={t} /> : null}
    </div>
  );
}

type T = Awaited<ReturnType<typeof getTranslations<"onCall.table">>>;

function SectionRows({
  title,
  rows,
  t,
}: {
  title: string | null;
  rows: RosterTableRow[];
  t: T;
}) {
  const dateSpans = spans(rows, (row) => row.date);
  return (
    <tbody>
      {title ? (
        <tr>
          <th
            scope="colgroup"
            colSpan={6}
            className="bg-accent/10 text-primary border-border border-b px-3 py-2 text-left text-xs font-semibold tracking-wide"
          >
            {title}
          </th>
        </tr>
      ) : null}
      {rows.map((row, index) => (
        <tr
          key={`${row.date}-${row.shift}-${row.name}-${index}`}
          className="hover:bg-surface-muted/60"
        >
          {dateSpans[index] ? (
            <th
              scope="row"
              rowSpan={dateSpans[index]}
              className={cn(CELL, "text-left font-medium whitespace-nowrap")}
            >
              {row.date}
            </th>
          ) : null}
          <td className={CELL}>
            <Shift shift={row.shift} />
          </td>
          <td className={cn(CELL, "font-medium whitespace-nowrap")}>{row.name}</td>
          <td className={CELL}>
            <PhoneLink phone={row.phone} label={t("call", { name: row.name })} />
          </td>
          <td className={CELL}>
            <PhoneLink phone={row.altPhone} label={t("call", { name: row.name })} />
          </td>
          <td className={CELL}>
            <EmailLink email={row.email} label={t("write", { name: row.name })} />
          </td>
        </tr>
      ))}
    </tbody>
  );
}

function ContactRows({ table, t }: { table: Table; t: T }) {
  const groupSpans = spans(table.contacts, (contact) => contact.group ?? "");
  return (
    <div className="border-border border-t">
      <p className="bg-accent/10 text-primary px-3 py-2 text-xs font-semibold tracking-wide">
        {t("support")}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-sm">
          <thead>
            <tr className="bg-surface-muted text-muted-foreground text-left text-xs">
              {[t("group"), t("service"), t("phone"), t("note"), t("email")].map(
                (header) => (
                  <th key={header} scope="col" className={cn(CELL, "font-medium")}>
                    {header}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {table.contacts.map((contact, index) => (
              <tr key={`${contact.group}-${contact.label}-${index}`}>
                {groupSpans[index] ? (
                  <th
                    scope="row"
                    rowSpan={groupSpans[index]}
                    className={cn(CELL, "text-left font-semibold whitespace-nowrap")}
                  >
                    {contact.group ?? ""}
                  </th>
                ) : null}
                <td className={cn(CELL, "font-medium")}>{contact.label}</td>
                <td className={CELL}>
                  <PhoneLink
                    phone={contact.phone}
                    label={t("call", { name: contact.label })}
                  />
                </td>
                <td className={CELL}>
                  {contact.note && contact.noteUrl?.startsWith("https://") ? (
                    <a
                      href={contact.noteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary inline-flex items-center gap-1 hover:underline"
                    >
                      {contact.note}
                      <ExternalLink className="size-3" aria-hidden="true" />
                    </a>
                  ) : (
                    (contact.note ?? <span className="text-muted-foreground">—</span>)
                  )}
                </td>
                <td className={CELL}>
                  <EmailLink
                    email={contact.email}
                    label={t("write", { name: contact.label })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

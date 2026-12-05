import { Globe, Mail, MapPin, Phone, QrCode, Type } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import type { Locale } from "@/i18n/request";
import { readableTextOn } from "@/modules/cards/colour";
import { fieldsFor } from "@/modules/cards/privacy";
import type { ResolvedField } from "@/modules/cards/resolve";
import type { PublicCard } from "@/modules/cards/view";

export interface PublicCardLabels {
  saveContact: string;
  language: string;
  ownerNotice: string;
  qrPng: string;
  qrSvg: string;
  walletHint: string;
  company: string;
}

interface PublicCardViewProps {
  card: PublicCard;
  locale: Locale;
  labels: PublicCardLabels;
  isOwner: boolean;
  /** Off in the holder's preview, where the switch would leave the page. */
  showLanguageSwitch?: boolean;
}

/** Shown in the header rather than in the list below. */
const HEADER_SOURCES: ReadonlySet<ResolvedField["source"]> = new Set([
  "profile.displayName",
  "profile.firstName",
  "profile.lastName",
  "profile.jobTitle",
  "department.name",
]);

const LANGUAGES: readonly { locale: Locale; label: string }[] = [
  { locale: "pt", label: "PT" },
  { locale: "en", label: "EN" },
];

function headerValue(
  card: PublicCard,
  source: ResolvedField["source"],
): string | undefined {
  return card.fields.find((field) => field.source === source)?.value;
}

function FieldIcon({ field }: { field: ResolvedField }) {
  const props = { className: "size-5", "aria-hidden": true } as const;
  if (field.type === "phone") return <Phone {...props} />;
  if (field.type === "email") return <Mail {...props} />;
  if (field.type === "url") return <Globe {...props} />;
  if (field.source === "profile.phoneExt") return <Phone {...props} />;
  return field.source === "location.name" ? <MapPin {...props} /> : <Type {...props} />;
}

/** Links are built only from values `resolveCard` has already checked by type. */
function fieldHref(field: ResolvedField): string | undefined {
  if (field.type === "phone") return `tel:${field.value.replace(/[^\d+]/g, "")}`;
  if (field.type === "email") return `mailto:${field.value}`;
  if (field.type === "url" && field.value.startsWith("https://")) return field.value;
  return undefined;
}

/** `https://www.cornelder.co.mz/` reads as `www.cornelder.co.mz`. */
function displayUrl(url: string): string {
  return url.replace(/^https:\/\//, "").replace(/\/$/, "");
}

interface FieldRowProps {
  field: ResolvedField;
  accent: string;
}

function FieldRow({ field, accent }: FieldRowProps) {
  const href = fieldHref(field);
  const value: ReactNode = href ? (
    <a
      href={href}
      className="break-all underline-offset-4 hover:underline"
      {...(field.type === "url" ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {field.type === "url" ? displayUrl(field.value) : field.value}
    </a>
  ) : (
    <span className="break-words">{field.value}</span>
  );
  return (
    <li className="flex items-start gap-3 py-3">
      <span style={{ color: accent }} className="mt-0.5 shrink-0">
        <FieldIcon field={field} />
      </span>
      <div className="min-w-0">
        <p className="text-xs opacity-70">{field.label}</p>
        <p className="text-base">{value}</p>
      </div>
    </li>
  );
}

interface OwnerBarProps {
  card: PublicCard;
  labels: PublicCardLabels;
}

function OwnerBar({ card, labels }: OwnerBarProps) {
  const qrBase = `/api/cards/${card.slug}`;
  return (
    <aside className="border-border bg-muted text-foreground mt-6 rounded-lg border p-4 text-sm">
      <p className="font-medium">{labels.ownerNotice}</p>
      <div className="mt-3 flex flex-wrap gap-4">
        <a className="inline-flex items-center gap-2 underline" href={`${qrBase}/qr.png`}>
          <QrCode className="size-4" aria-hidden="true" />
          {labels.qrPng}
        </a>
        <a className="inline-flex items-center gap-2 underline" href={`${qrBase}/qr.svg`}>
          <QrCode className="size-4" aria-hidden="true" />
          {labels.qrSvg}
        </a>
      </div>
      <p className="text-muted-foreground mt-3">{labels.walletHint}</p>
    </aside>
  );
}

interface LanguageSwitchProps {
  locale: Locale;
  label: string;
}

function LanguageSwitch({ locale, label }: LanguageSwitchProps) {
  return (
    <nav aria-label={label} className="flex gap-1 text-sm">
      {LANGUAGES.map((option) => (
        <Link
          key={option.locale}
          href={`?lang=${option.locale}`}
          aria-current={option.locale === locale ? "true" : undefined}
          className={cn(
            "rounded px-2 py-1",
            option.locale === locale
              ? "font-semibold underline underline-offset-4"
              : "opacity-80",
          )}
        >
          {option.label}
        </Link>
      ))}
    </nav>
  );
}

/** The public business card, in the colours of its template. */
export function PublicCardView({
  card,
  locale,
  labels,
  isOwner,
  showLanguageSwitch = true,
}: PublicCardViewProps) {
  const { brand } = card;
  const name = headerValue(card, "profile.displayName") ?? card.names.firstName;
  const title = headerValue(card, "profile.jobTitle");
  const department = headerValue(card, "department.name");
  const rows = fieldsFor(card.fields, "web").filter(
    (field) => !HEADER_SOURCES.has(field.source),
  );
  const onPrimary = readableTextOn(brand.primaryColor);
  const rounded = brand.corner === "rounded";
  const photo = card.photoKey
    ? `/c/${card.slug}/photo?v=${encodeURIComponent(card.photoKey)}`
    : null;

  return (
    <div
      className="mx-auto w-full max-w-md px-4 py-6 sm:py-10"
      style={
        brand.font === "fira-sans" ? { fontFamily: "var(--font-fira-sans)" } : undefined
      }
    >
      <article
        className={cn(
          "overflow-hidden shadow-lg",
          rounded ? "rounded-2xl" : "rounded-none",
        )}
        style={{ backgroundColor: brand.backgroundColor, color: brand.textColor }}
      >
        <header
          style={{ backgroundColor: brand.primaryColor, color: onPrimary }}
          className="px-6 pt-5 pb-16"
        >
          <div className="flex items-center justify-between gap-4">
            <Image
              src="/brand/logo-white.png"
              alt={labels.company}
              width={144}
              height={36}
              priority
            />
            {showLanguageSwitch ? (
              <LanguageSwitch locale={locale} label={labels.language} />
            ) : null}
          </div>
        </header>
        <div style={{ backgroundColor: brand.accentColor }} className="h-1" />

        <div className="-mt-14 px-6 pb-6">
          <Avatar name={name} src={photo} size="2xl" className="ring-4 ring-white" />
          <h1 className="mt-4 text-2xl leading-tight font-semibold">{name}</h1>
          {title ? <p className="mt-1 text-base">{title}</p> : null}
          {department ? (
            <p className="mt-1 text-sm font-medium" style={{ color: brand.primaryColor }}>
              {department}
            </p>
          ) : null}

          <a
            href={`/c/${card.slug}/vcard?lang=${locale}`}
            className={cn(
              "mt-6 flex w-full items-center justify-center px-4 py-3 text-base font-semibold",
              rounded ? "rounded-lg" : "rounded-none",
            )}
            style={{ backgroundColor: brand.primaryColor, color: onPrimary }}
          >
            {labels.saveContact}
          </a>

          {rows.length > 0 ? (
            <ul className="mt-4 divide-y divide-current/10">
              {rows.map((field) => (
                <FieldRow key={field.key} field={field} accent={brand.accentColor} />
              ))}
            </ul>
          ) : null}
        </div>
      </article>

      {isOwner ? <OwnerBar card={card} labels={labels} /> : null}

      <p className="text-muted-foreground mt-6 text-center text-xs">{labels.company}</p>
    </div>
  );
}

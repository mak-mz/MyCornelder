import type { Locale } from "@/i18n/request";
import { readableTextOn } from "@/modules/cards/colour";
import { fieldsFor } from "@/modules/cards/privacy";
import type { PublicCard } from "@/modules/cards/view";

interface WalletPassPreviewProps {
  card: PublicCard;
  locale: Locale;
  /** The card's QR code; the real passes carry the same code. */
  qrSrc: string;
}

/** Google Wallet shows only the first few rows without expanding the pass. */
const GOOGLE_VISIBLE_ROWS = 4;

function displayName(card: PublicCard): string {
  return (
    card.fields.find((field) => field.source === "profile.displayName")?.value ??
    card.names.firstName
  );
}

/**
 * An approximation of the Apple and Google passes in the template's wallet
 * colours, so the holder sees which fields go where. The real passes are
 * drawn by the phone (Phases 5–6).
 */
export function WalletPassPreview({ card, locale, qrSrc }: WalletPassPreviewProps) {
  const { apple, google } = card.wallet;
  const name = displayName(card);
  const front = fieldsFor(card.fields, "appleFront").filter(
    (field) => field.source !== "profile.displayName",
  );
  const googleRows = fieldsFor(card.fields, "google")
    .filter((field) => field.source !== "profile.displayName")
    .slice(0, GOOGLE_VISIBLE_ROWS);

  return (
    <div className="grid gap-6 sm:grid-cols-2">
      <figure className="space-y-2">
        <div
          className="mx-auto w-full max-w-xs space-y-4 rounded-2xl p-5 shadow-lg"
          style={{ backgroundColor: apple.backgroundColor, color: apple.foregroundColor }}
        >
          <p className="text-sm font-semibold">Cornelder</p>
          <p className="text-xl leading-tight font-semibold">{name}</p>
          {front.map((field) => (
            <div key={field.key}>
              <p className="text-[11px] uppercase" style={{ color: apple.labelColor }}>
                {field.label}
              </p>
              <p className="text-sm">{field.value}</p>
            </div>
          ))}
          <div className="mx-auto w-32 rounded-md bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- QR from our own route */}
            <img src={qrSrc} alt="" className="size-full" />
          </div>
        </div>
        <figcaption className="text-muted-foreground text-center text-xs">
          Apple Wallet
        </figcaption>
      </figure>

      <figure className="space-y-2">
        <div className="mx-auto w-full max-w-xs overflow-hidden rounded-2xl bg-white shadow-lg">
          <div
            className="space-y-3 p-5"
            style={{
              backgroundColor: google.backgroundColor,
              color: readableTextOn(google.backgroundColor),
            }}
          >
            <p className="text-sm font-medium">{google.cardTitle[locale]}</p>
            <p className="text-xl leading-tight font-semibold">{name}</p>
          </div>
          <dl className="space-y-2 p-5 text-sm text-[#1F140F]">
            {googleRows.map((field) => (
              <div key={field.key}>
                <dt className="text-[11px] opacity-70">{field.label}</dt>
                <dd className="break-all">{field.value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <figcaption className="text-muted-foreground text-center text-xs">
          Google Wallet
        </figcaption>
      </figure>
    </div>
  );
}

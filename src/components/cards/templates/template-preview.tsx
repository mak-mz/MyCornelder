"use client";

import { useTranslations } from "next-intl";
import QRCode from "qrcode";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import type { Locale } from "@/i18n/request";
import type { CardQr } from "@/modules/cards/schemas";
import { type TemplateDraft, sampleRecord } from "@/modules/cards/template-designer";
import { resolveRecord } from "@/modules/cards/view";
import { PublicCardView } from "../public-card-view";
import { WalletPassPreview } from "../wallet-pass-preview";

type Mode = "web" | "wallet" | "qr";

/** What the sample QR encodes: the shape of a real card address. */
const SAMPLE_URL = "https://cards.cornelder.co.mz/c/ana-exemplo?s=qr";
const LOGO_SRC = "/brand/icon.png";

interface TemplatePreviewProps {
  /** The last draft that passed validation; the preview never shows an invalid one. */
  draft: TemplateDraft | null;
  locale: Locale;
}

/** The draft on a sample person: web card, wallet passes and QR code. */
export function TemplatePreview({ draft, locale }: TemplatePreviewProps) {
  const t = useTranslations("adminCards.templates.preview");
  const tPublic = useTranslations("cardPublic");
  const tApp = useTranslations("app");
  const [mode, setMode] = useState<Mode>("web");
  const sampleName = t("sampleName");
  const resolved = useMemo(
    () => (draft ? resolveRecord(sampleRecord(draft, sampleName), locale) : null),
    [draft, sampleName, locale],
  );
  const qrSrc = useQrDataUri(draft?.qr ?? null);

  return (
    <section aria-labelledby="tpl-preview-title" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="tpl-preview-title" className="text-base font-semibold">
          {t("title")}
        </h2>
        <div
          role="group"
          aria-label={t("mode")}
          className="bg-surface-muted inline-flex rounded-md p-1 text-sm"
        >
          {(["web", "wallet", "qr"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={mode === option}
              onClick={() => setMode(option)}
              className={cn(
                "rounded px-3 py-1",
                mode === option ? "bg-surface font-medium shadow-sm" : "opacity-70",
              )}
            >
              {t(option)}
            </button>
          ))}
        </div>
      </div>
      {!resolved || !draft ? (
        <p className="text-muted-foreground text-sm">{t("invalid")}</p>
      ) : null}
      {resolved && mode === "web" ? (
        <div className="bg-surface-muted rounded-xl">
          <PublicCardView
            card={resolved.card}
            locale={locale}
            isOwner={false}
            showLanguageSwitch={false}
            labels={{
              saveContact: tPublic("saveContact"),
              language: tPublic("language"),
              ownerNotice: tPublic("ownerNotice"),
              qrPng: tPublic("qrPng"),
              qrSvg: tPublic("qrSvg"),
              walletSoon: tPublic("walletSoon"),
              company: tApp("company"),
            }}
          />
        </div>
      ) : null}
      {resolved && mode === "wallet" && qrSrc ? (
        <WalletPassPreview card={resolved.card} locale={locale} qrSrc={qrSrc} />
      ) : null}
      {draft && mode === "qr" && qrSrc ? (
        <QrSample qr={draft.qr} src={qrSrc} locale={locale} note={t("qrNote")} />
      ) : null}
    </section>
  );
}

/** The sample code drawn in the browser in the draft's colours, as an SVG data URI. */
function useQrDataUri(qr: CardQr | null): string | null {
  const [uri, setUri] = useState<string | null>(null);
  const foreground = qr?.foregroundColor;
  const background = qr?.backgroundColor;
  const correction = qr?.errorCorrection;
  useEffect(() => {
    if (!foreground || !background || !correction) return;
    let current = true;
    QRCode.toString(SAMPLE_URL, {
      type: "svg",
      errorCorrectionLevel: correction,
      margin: 2,
      color: { dark: foreground, light: background },
    })
      .then((svg) => {
        if (current)
          setUri(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
      })
      .catch(() => {
        if (current) setUri(null);
      });
    return () => {
      current = false;
    };
  }, [foreground, background, correction]);
  return uri;
}

function QrSample(props: { qr: CardQr; src: string; locale: Locale; note: string }) {
  const { qr, src, locale, note } = props;
  return (
    <figure className="space-y-3">
      <div
        className="mx-auto flex w-64 flex-col items-center gap-2 rounded-lg p-4"
        style={{ backgroundColor: qr.backgroundColor, color: qr.foregroundColor }}
      >
        <div className="relative w-full">
          {/* eslint-disable-next-line @next/next/no-img-element -- generated data URI */}
          <img src={src} alt="" className="w-full" />
          {qr.withLogo ? (
            <span
              className="absolute top-1/2 left-1/2 flex size-[26%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-sm"
              style={{ backgroundColor: qr.backgroundColor }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- static brand asset */}
              <img src={LOGO_SRC} alt="" className="size-[85%] object-contain" />
            </span>
          ) : null}
        </div>
        {qr.frameText ? (
          <span className="text-sm font-semibold">{qr.frameText[locale]}</span>
        ) : null}
      </div>
      <figcaption className="text-muted-foreground text-center text-xs">
        {note}
      </figcaption>
    </figure>
  );
}

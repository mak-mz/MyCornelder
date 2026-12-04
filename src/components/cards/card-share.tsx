"use client";

import { Check, Copy, Mail, QrCode, Wallet } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import type { EmailSignature } from "@/modules/cards/my-card";

interface CardShareProps {
  slug: string;
  cardUrl: string;
  signature: EmailSignature;
  /** Links and signatures only work once the card is public. */
  published: boolean;
}

type CopyTarget = "link" | "signature";
type CopyState = { target: CopyTarget; ok: boolean } | null;

const COPY_FEEDBACK_MS = 2000;

async function copyHtml({ html, text }: EmailSignature): Promise<void> {
  // Rich copy keeps the formatting in Outlook and Gmail; plain text is the fallback.
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard.write) {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([text], { type: "text/plain" }),
      }),
    ]);
    return;
  }
  await navigator.clipboard.writeText(text);
}

/** Copy the link or an email signature, download the QR code, add to wallets. */
export function CardShare({ slug, cardUrl, signature, published }: CardShareProps) {
  const t = useTranslations("myCard.share");
  const [copied, setCopied] = useState<CopyState>(null);

  async function copy(target: CopyTarget): Promise<void> {
    try {
      if (target === "link") await navigator.clipboard.writeText(cardUrl);
      else await copyHtml(signature);
      setCopied({ target, ok: true });
    } catch {
      // Clipboard access can be refused by the browser; say so rather than fail silently.
      setCopied({ target, ok: false });
    }
    window.setTimeout(() => setCopied(null), COPY_FEEDBACK_MS);
  }

  function copyLabel(target: CopyTarget, label: string): string {
    if (copied?.target !== target) return label;
    return copied.ok ? t("copied") : t("copyFailed");
  }

  const qrBase = `/api/cards/${slug}`;
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold">{t("title")}</h2>
      {!published ? (
        <p className="text-muted-foreground text-sm">{t("publishFirst")}</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="secondary"
          disabled={!published}
          onClick={() => copy("link")}
        >
          {copied?.target === "link" && copied.ok ? <Check /> : <Copy />}
          <span aria-live="polite">{copyLabel("link", t("copyLink"))}</span>
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={!published}
          onClick={() => copy("signature")}
        >
          {copied?.target === "signature" && copied.ok ? <Check /> : <Mail />}
          <span aria-live="polite">{copyLabel("signature", t("copySignature"))}</span>
        </Button>
        <a className={buttonVariants({ variant: "secondary" })} href={`${qrBase}/qr.png`}>
          <QrCode />
          {t("qrPng")}
        </a>
        <a className={buttonVariants({ variant: "secondary" })} href={`${qrBase}/qr.svg`}>
          <QrCode />
          {t("qrSvg")}
        </a>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" disabled title={t("walletSoon")}>
          <Wallet />
          {t("appleWallet")}
        </Button>
        <Button type="button" variant="secondary" disabled title={t("walletSoon")}>
          <Wallet />
          {t("googleWallet")}
        </Button>
      </div>
      <p className="text-muted-foreground text-xs">{t("walletSoon")}</p>
    </section>
  );
}

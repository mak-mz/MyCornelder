import { NextIntlClientProvider, createTranslator } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import en from "../../../../messages/en.json";
import pt from "../../../../messages/pt.json";
import { ConsentRequestForm } from "./consent-request-form";

vi.mock("@/modules/cards/admin-actions", () => ({
  askForConsentAction: vi.fn(),
}));

describe("ConsentRequestForm", () => {
  it("says how many cards wait and offers to ask for consent", () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" messages={en}>
        <ConsentRequestForm waiting={3} />
      </NextIntlClientProvider>,
    );
    expect(html).toContain("Consent requests");
    expect(html).toContain("People asked in the last 7 days are skipped.");
    expect(html).toContain("Ask for consent");
    expect(html).not.toContain('disabled=""');
  });

  it("has nothing to send when no card waits", () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" messages={en}>
        <ConsentRequestForm waiting={0} />
      </NextIntlClientProvider>,
    );
    expect(html).toContain('disabled=""');
    expect(html).toContain("No card is waiting for consent.");
  });
});

describe("adminCards.consent.sent", () => {
  it("reports what was sent and skipped, in both languages", () => {
    const tEn = createTranslator({ locale: "en", messages: en, namespace: "adminCards" });
    const tPt = createTranslator({ locale: "pt", messages: pt, namespace: "adminCards" });
    expect(tEn("consent.sent", { sent: 4, skipped: 0 }).trim()).toBe("4 requests sent.");
    expect(tEn("consent.sent", { sent: 1, skipped: 2 })).toBe(
      "1 request sent. 2 people asked in the last 7 days were skipped.",
    );
    expect(tPt("consent.sent", { sent: 0, skipped: 1 })).toBe(
      "Ninguém a quem pedir. 1 pessoa com pedido nos últimos 7 dias foi ignorada.",
    );
  });
});

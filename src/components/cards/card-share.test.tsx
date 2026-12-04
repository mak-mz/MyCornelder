import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import messages from "../../../messages/pt.json";
import { CardShare } from "./card-share";

const GOOGLE_LINK = 'href="/api/wallet/google/ana-exemplo"';

function render(props: { published: boolean; googleWallet: boolean }): string {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="pt" messages={messages}>
      <CardShare
        slug="ana-exemplo"
        cardUrl="https://cards.cornelder.co.mz/c/ana-exemplo"
        signature={{ html: "<p>Ana</p>", text: "Ana" }}
        {...props}
      />
    </NextIntlClientProvider>,
  );
}

describe("CardShare Google Wallet button", () => {
  it("links to the save route for a published card when Google Wallet is set up", () => {
    const html = render({ published: true, googleWallet: true });
    expect(html).toContain(GOOGLE_LINK);
    expect(html).toContain("Adicionar à Google Wallet");
  });

  it("is shown disabled until the card is published", () => {
    const html = render({ published: false, googleWallet: true });
    expect(html).not.toContain(GOOGLE_LINK);
    expect(html).toMatch(/<button[^>]*disabled[^>]*>.*Adicionar à Google Wallet/);
  });

  it("is not shown while Google Wallet is not set up", () => {
    const html = render({ published: true, googleWallet: false });
    expect(html).not.toContain("Google Wallet");
  });
});

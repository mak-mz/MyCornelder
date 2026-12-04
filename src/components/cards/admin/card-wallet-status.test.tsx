import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/en.json";
import { CardWalletStatus } from "./card-wallet-status";

vi.mock("@/modules/cards/admin-actions", () => ({
  resyncCardWalletsAction: vi.fn(),
}));

function render(props: { googleSaved: boolean; appleDevices: number }): string {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages}>
      <CardWalletStatus cardId="cmcard0001" {...props} />
    </NextIntlClientProvider>,
  );
}

describe("CardWalletStatus", () => {
  it("says where the card is and offers a re-sync", () => {
    const html = render({ googleSaved: true, appleDevices: 2 });
    expect(html).toContain("Google Wallet: saved by the employee");
    expect(html).toContain("Apple Wallet: on 2 iPhones");
    expect(html).toContain("Re-sync wallet passes");
    expect(html).toContain('name="cardId" value="cmcard0001"');
  });

  it("counts a single iPhone in the singular", () => {
    expect(render({ googleSaved: false, appleDevices: 1 })).toContain(
      "Apple Wallet: on 1 iPhone",
    );
  });

  it("has nothing to re-sync for a card in no wallet", () => {
    const html = render({ googleSaved: false, appleDevices: 0 });
    expect(html).toContain("Google Wallet: not added");
    expect(html).toContain("Apple Wallet: not added");
    expect(html).not.toContain("Re-sync wallet passes");
  });
});

describe("adminCards.errors.walletsOff", () => {
  it("explains a re-sync with no wallet set up, in both languages", async () => {
    const pt = (await import("../../../../messages/pt.json")).default;
    expect(messages.adminCards.errors.walletsOff).toMatch(/No wallet is set up/);
    expect(pt.adminCards.errors.walletsOff).toMatch(/Nenhuma carteira/);
  });
});

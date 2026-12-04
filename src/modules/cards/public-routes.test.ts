import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CARD_TEMPLATE } from "./defaults";
import {
  type PublicCardDeps,
  type QrDeps,
  cardLocale,
  photoResponse,
  qrResponse,
  vcardResponse,
} from "./public-routes";
import { type CardRecord, type PublicCard, toPublicCard } from "./view";

const record: CardRecord = {
  id: "card_1",
  slug: "joao-nhauca",
  status: "ACTIVE",
  publishConsentAt: new Date("2026-12-01T10:00:00Z"),
  userId: "u1",
  updatedAt: new Date("2026-12-02T10:00:00Z"),
  overrides: {},
  template: {
    brand: DEFAULT_CARD_TEMPLATE.brand,
    fields: DEFAULT_CARD_TEMPLATE.fields,
    qr: DEFAULT_CARD_TEMPLATE.qr,
    wallet: DEFAULT_CARD_TEMPLATE.wallet,
  },
  user: {
    email: "j.nhauca@cornelder.co.mz",
    status: "ACTIVE",
    deletedAt: null,
    profile: {
      displayName: "João Nhaúca",
      firstName: "João",
      lastName: "Nhaúca",
      jobTitle: "Técnico",
      mobilePhone: null,
      phoneExt: null,
      showMobilePhone: false,
      photoKey: "k1",
      department: null,
      location: null,
    },
  },
};

const card = toPublicCard(record, "pt") as PublicCard;

function publicDeps(overrides: Partial<PublicCardDeps> = {}): PublicCardDeps {
  return {
    isEnabled: async () => true,
    findCard: async (slug) => (slug === card.slug ? card : null),
    findPhoto: async () => ({ data: new Uint8Array([1, 2, 3]), mimeType: "image/webp" }),
    toJpegBase64: async () => "/9j/4AAQSkZJRg==",
    allow: () => true,
    baseUrl: "https://cards.cornelder.co.mz",
    organisation: "Cornelder de Moçambique",
    logError: () => undefined,
    ...overrides,
  };
}

const request = (path: string) => new Request(`https://cards.cornelder.co.mz${path}`);

async function expectHidden(response: Response): Promise<void> {
  expect(response.status).toBe(404);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  expect(await response.text()).toBe("Not found");
}

describe("cardLocale", () => {
  it("reads ?lang and falls back to Portuguese", () => {
    expect(cardLocale(new URL("https://x.example/c/a?lang=en"))).toBe("en");
    expect(cardLocale(new URL("https://x.example/c/a?lang=xx"))).toBe("pt");
    expect(cardLocale(new URL("https://x.example/c/a"))).toBe("pt");
  });
});

describe("vcardResponse", () => {
  it("downloads the card as a UTF-8 vCard with an ASCII file name", async () => {
    const response = await vcardResponse(
      request("/c/joao-nhauca/vcard"),
      card.slug,
      publicDeps(),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/vcard; charset=utf-8");
    expect(response.headers.get("Content-Disposition")).toBe(
      'attachment; filename="joao-nhauca.vcf"',
    );
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = await response.text();
    expect(body).toContain("FN:João Nhaúca");
    expect(body).toContain("PHOTO;ENCODING=b;TYPE=JPEG:/9j/4AAQSkZJRg==");
    expect(body).toContain("SOURCE:https://cards.cornelder.co.mz/c/joao-nhauca");
  });

  it("leaves the photo out when the holder has none", async () => {
    const response = await vcardResponse(
      request("/c/joao-nhauca/vcard"),
      card.slug,
      publicDeps({ findPhoto: async () => null }),
    );
    expect(await response.text()).not.toContain("PHOTO");
  });

  it("leaves the photo out when it cannot be made small enough", async () => {
    const response = await vcardResponse(
      request("/c/joao-nhauca/vcard"),
      card.slug,
      publicDeps({ toJpegBase64: async () => null }),
    );
    expect(response.status).toBe(200);
    expect(await response.text()).not.toContain("PHOTO");
  });

  it("answers unknown and hidden cards with the same 404", async () => {
    await expectHidden(
      await vcardResponse(request("/c/nobody/vcard"), "nobody", publicDeps()),
    );
    await expectHidden(
      await vcardResponse(
        request("/c/joao-nhauca/vcard"),
        card.slug,
        publicDeps({ findCard: async () => null }),
      ),
    );
  });

  it("answers 404 while the cards module is switched off", async () => {
    const findCard = vi.fn();
    await expectHidden(
      await vcardResponse(
        request("/c/joao-nhauca/vcard"),
        card.slug,
        publicDeps({ isEnabled: async () => false, findCard }),
      ),
    );
    expect(findCard).not.toHaveBeenCalled();
  });

  it("does not look up a slug that cannot exist", async () => {
    const findCard = vi.fn();
    await expectHidden(
      await vcardResponse(request("/c/x/vcard"), "Ana%20M", publicDeps({ findCard })),
    );
    expect(findCard).not.toHaveBeenCalled();
  });

  it("answers 429 with Retry-After when rate-limited", async () => {
    const response = await vcardResponse(
      request("/c/joao-nhauca/vcard"),
      card.slug,
      publicDeps({ allow: () => false }),
    );
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
  });
});

describe("public route failures", () => {
  it("answers a logged, uncached 500 when the vCard cannot be built", async () => {
    const logError = vi.fn();
    const response = await vcardResponse(
      request("/c/joao-nhauca/vcard"),
      card.slug,
      publicDeps({ baseUrl: "http://internal:3000", logError }),
    );
    expect(response.status).toBe(500);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(logError).toHaveBeenCalledWith("cards.vcard_failed", expect.any(Error), {
      slug: card.slug,
    });
  });
});

describe("photoResponse", () => {
  it("serves the stored photo of a visible card", async () => {
    const response = await photoResponse(
      request("/c/joao-nhauca/photo"),
      card.slug,
      publicDeps(),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(response.headers.get("Cache-Control")).toBe("private, no-cache");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(
      new Uint8Array([1, 2, 3]),
    );
  });

  it("answers 404 when the card is hidden or has no photo", async () => {
    await expectHidden(
      await photoResponse(
        request("/c/joao-nhauca/photo"),
        card.slug,
        publicDeps({ findCard: async () => null }),
      ),
    );
    await expectHidden(
      await photoResponse(
        request("/c/joao-nhauca/photo"),
        card.slug,
        publicDeps({ findPhoto: async () => null }),
      ),
    );
  });

  it("answers 429 when rate-limited", async () => {
    const response = await photoResponse(
      request("/c/joao-nhauca/photo"),
      card.slug,
      publicDeps({ allow: () => false }),
    );
    expect(response.status).toBe(429);
  });
});

describe("qrResponse", () => {
  const qrCard = { ownerId: "u1", slug: "joao-nhauca", qr: DEFAULT_CARD_TEMPLATE.qr };

  function qrDeps(overrides: Partial<QrDeps> = {}): QrDeps {
    return {
      isEnabled: async () => true,
      currentUser: async () => ({ userId: "u1", canIssue: false }),
      findCardForQr: async (slug) => (slug === qrCard.slug ? qrCard : null),
      logo: async () => null,
      render: {
        svg: async ({ url }) => `<svg data-url="${url}"></svg>`,
        png: async () => Buffer.from([137, 80, 78, 71]),
      },
      baseUrl: "https://cards.cornelder.co.mz",
      logError: () => undefined,
      ...overrides,
    };
  }

  it("gives the owner an SVG that encodes the scan URL", async () => {
    const response = await qrResponse(qrCard.slug, "svg", qrDeps());
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/svg+xml");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.text()).toContain(
      "https://cards.cornelder.co.mz/c/joao-nhauca?s=qr",
    );
  });

  it("gives issuers a PNG of anyone's card", async () => {
    const response = await qrResponse(
      qrCard.slug,
      "png",
      qrDeps({ currentUser: async () => ({ userId: "hr1", canIssue: true }) }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("Content-Disposition")).toBe(
      'attachment; filename="joao-nhauca-qr.png"',
    );
  });

  it("asks anonymous visitors to sign in", async () => {
    const response = await qrResponse(
      qrCard.slug,
      "svg",
      qrDeps({ currentUser: async () => null }),
    );
    expect(response.status).toBe(401);
  });

  it("answers 404 to other employees, as for an unknown card", async () => {
    const other = qrDeps({
      currentUser: async () => ({ userId: "u2", canIssue: false }),
    });
    expect((await qrResponse(qrCard.slug, "svg", other)).status).toBe(404);
    expect((await qrResponse("nobody", "svg", qrDeps())).status).toBe(404);
  });

  it("answers 404 for a revoked card with no holder, except to issuers", async () => {
    const orphan = { ...qrCard, ownerId: null };
    expect(
      (
        await qrResponse(
          qrCard.slug,
          "svg",
          qrDeps({ findCardForQr: async () => orphan }),
        )
      ).status,
    ).toBe(404);
  });

  it("answers a logged 500 when the code cannot be drawn", async () => {
    const logError = vi.fn();
    const response = await qrResponse(
      qrCard.slug,
      "png",
      qrDeps({
        logError,
        render: {
          svg: async () => "",
          png: async () => {
            throw new Error("sharp failed");
          },
        },
      }),
    );
    expect(response.status).toBe(500);
    expect(logError).toHaveBeenCalledWith("cards.qr_failed", expect.any(Error), {
      slug: qrCard.slug,
    });
  });

  it("answers 404 while the cards module is switched off", async () => {
    expect(
      (await qrResponse(qrCard.slug, "svg", qrDeps({ isEnabled: async () => false })))
        .status,
    ).toBe(404);
  });
});

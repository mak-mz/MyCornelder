import { describe, expect, it, vi } from "vitest";
import {
  type WalletSyncer,
  isEmptyScope,
  runWalletSync,
  templateContentChanged,
  walletScopeWhere,
} from "./sync-runner";

const IN_A_WALLET = {
  OR: [{ googleObjectId: { not: null } }, { registrations: { some: {} } }],
};

describe("walletScopeWhere", () => {
  it("finds the wallet cards of these people", () => {
    expect(walletScopeWhere({ userIds: ["u1", "u2"] })).toEqual({
      AND: [{ userId: { in: ["u1", "u2"] } }, IN_A_WALLET],
    });
  });

  it("finds them by e-mail, as the Excel import knows them", () => {
    expect(walletScopeWhere({ emails: ["a@cornelder.co.mz"] })).toEqual({
      AND: [{ user: { email: { in: ["a@cornelder.co.mz"] } } }, IN_A_WALLET],
    });
  });

  it("finds the cards of a department's people, and of a template", () => {
    expect(walletScopeWhere({ departmentId: "d1" })).toEqual({
      AND: [{ user: { profile: { departmentId: "d1" } } }, IN_A_WALLET],
    });
    expect(walletScopeWhere({ templateId: "t1" })).toEqual({
      AND: [{ templateId: "t1" }, IN_A_WALLET],
    });
  });
});

describe("isEmptyScope", () => {
  it("is empty only for an empty list of people", () => {
    expect(isEmptyScope({ userIds: [] })).toBe(true);
    expect(isEmptyScope({ emails: [] })).toBe(true);
    expect(isEmptyScope({ userIds: ["u1"] })).toBe(false);
    expect(isEmptyScope({ emails: ["a@cornelder.co.mz"] })).toBe(false);
    expect(isEmptyScope({ departmentId: "d1" })).toBe(false);
    expect(isEmptyScope({ templateId: "t1" })).toBe(false);
  });
});

function syncer(overrides: Partial<WalletSyncer> = {}): WalletSyncer {
  return { sync: vi.fn(async () => "updated"), close: vi.fn(), ...overrides };
}

describe("runWalletSync", () => {
  it("runs every card through every wallet, then closes them", async () => {
    const google = syncer();
    const apple = syncer();
    const count = await runWalletSync(async () => ["c1", "c2"], [google, apple], vi.fn());
    expect(count).toBe(2);
    expect(vi.mocked(google.sync).mock.calls).toEqual([["c1"], ["c2"]]);
    expect(vi.mocked(apple.sync).mock.calls).toEqual([["c1"], ["c2"]]);
    expect(google.close).toHaveBeenCalledOnce();
    expect(apple.close).toHaveBeenCalledOnce();
  });

  it("goes on with the other cards when one sync throws", async () => {
    const logError = vi.fn();
    const failing = syncer({
      sync: vi.fn(async (cardId: string) => {
        if (cardId === "c1") throw new Error("boom");
        return "updated";
      }),
    });
    await runWalletSync(async () => ["c1", "c2"], [failing], logError);
    expect(failing.sync).toHaveBeenCalledWith("c2");
    expect(logError).toHaveBeenCalledWith("cards.wallet_sync_failed", expect.any(Error), {
      cardId: "c1",
    });
  });

  it("logs a failed card lookup and still closes the wallets", async () => {
    const logError = vi.fn();
    const apple = syncer();
    const count = await runWalletSync(
      async () => {
        throw new Error("db down");
      },
      [apple],
      logError,
    );
    expect(count).toBe(0);
    expect(apple.close).toHaveBeenCalledOnce();
    expect(logError).toHaveBeenCalledWith(
      "cards.wallet_sync_lookup_failed",
      expect.any(Error),
      {},
    );
  });
});

describe("runWalletSync in a big batch", () => {
  it("syncs a few cards at a time and reaches them all", async () => {
    let inFlight = 0;
    let peak = 0;
    const seen: string[] = [];
    const slow: WalletSyncer = {
      sync: async (cardId) => {
        inFlight += 1;
        peak = Math.max(peak, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 2));
        seen.push(cardId);
        inFlight -= 1;
      },
      close: vi.fn(),
    };
    const ids = Array.from({ length: 20 }, (_, i) => `c${i}`);
    expect(await runWalletSync(async () => ids, [slow], vi.fn())).toBe(20);
    expect([...seen].sort()).toEqual([...ids].sort());
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(4);
  });
});

describe("templateContentChanged", () => {
  const stored = {
    brand: { primaryColor: "#2E2E6F", accentColor: "#FF9012" },
    fields: [{ key: "email" }],
    wallet: { apple: { backgroundColor: "#2E2E6F" } },
    qr: { frameText: null },
  };

  it("is false when only the name, default or assignment changed", () => {
    // Keys in another order are the same content.
    const same = {
      qr: { frameText: null },
      wallet: { apple: { backgroundColor: "#2E2E6F" } },
      fields: [{ key: "email" }],
      brand: { accentColor: "#FF9012", primaryColor: "#2E2E6F" },
    };
    expect(templateContentChanged(stored, same)).toBe(false);
  });

  it("is true when anything a card shows changed", () => {
    expect(
      templateContentChanged(stored, {
        ...stored,
        brand: { ...stored.brand, accentColor: "#000000" },
      }),
    ).toBe(true);
    expect(templateContentChanged(stored, { ...stored, fields: [] })).toBe(true);
    expect(templateContentChanged(null, stored)).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import {
  type IssueCandidate,
  type TemplateRule,
  adminStatusChange,
  canReissue,
  issueSummary,
  pickTemplate,
  planIssue,
} from "./issuing";

const DEFAULT: TemplateRule = {
  id: "tpl-default",
  isDefault: true,
  departmentId: null,
  locationId: null,
};
const PORT: TemplateRule = {
  id: "tpl-port",
  isDefault: false,
  departmentId: null,
  locationId: "loc-beira",
};
const OPS: TemplateRule = {
  id: "tpl-ops",
  isDefault: false,
  departmentId: "dep-ops",
  locationId: null,
};
const OPS_PORT: TemplateRule = {
  id: "tpl-ops-port",
  isDefault: false,
  departmentId: "dep-ops",
  locationId: "loc-beira",
};
const ALL = [DEFAULT, PORT, OPS, OPS_PORT];

describe("pickTemplate", () => {
  it("prefers a template for both the department and the location", () => {
    expect(pickTemplate(ALL, { departmentId: "dep-ops", locationId: "loc-beira" })).toBe(
      "tpl-ops-port",
    );
  });

  it("then the department, then the location", () => {
    expect(pickTemplate(ALL, { departmentId: "dep-ops", locationId: "loc-maputo" })).toBe(
      "tpl-ops",
    );
    expect(pickTemplate(ALL, { departmentId: "dep-hr", locationId: "loc-beira" })).toBe(
      "tpl-port",
    );
  });

  it("falls back to the default template", () => {
    expect(pickTemplate(ALL, { departmentId: "dep-hr", locationId: null })).toBe(
      "tpl-default",
    );
    expect(pickTemplate(ALL, { departmentId: null, locationId: null })).toBe(
      "tpl-default",
    );
  });

  it("ignores a rule that names a department or location the person lacks", () => {
    expect(
      pickTemplate([DEFAULT, OPS_PORT], { departmentId: "dep-ops", locationId: null }),
    ).toBe("tpl-default");
  });

  it("gives null when nothing matches and there is no default", () => {
    expect(pickTemplate([OPS], { departmentId: null, locationId: null })).toBeNull();
  });
});

function candidate(overrides: Partial<IssueCandidate> = {}): IssueCandidate {
  return {
    userId: "u1",
    displayName: "Ana Machava",
    departmentId: null,
    locationId: null,
    hasCard: false,
    ...overrides,
  };
}

describe("planIssue", () => {
  it("gives each person without a card a unique slug and their template", () => {
    const plan = planIssue(
      [candidate({ userId: "u1", departmentId: "dep-ops" }), candidate({ userId: "u2" })],
      ALL,
      new Set(["ana-machava"]),
    );
    expect(plan.create).toEqual([
      { userId: "u1", slug: "ana-machava-2", templateId: "tpl-ops" },
      { userId: "u2", slug: "ana-machava-3", templateId: "tpl-default" },
    ]);
    expect(plan.skipped).toEqual([]);
  });

  it("skips people who already have a card, so issuing twice changes nothing", () => {
    const people = [candidate({ userId: "u1", hasCard: true })];
    expect(planIssue(people, ALL, new Set())).toEqual({
      create: [],
      skipped: [{ userId: "u1", reason: "has_card" }],
    });
  });

  it("skips people no template applies to", () => {
    expect(planIssue([candidate()], [OPS], new Set())).toEqual({
      create: [],
      skipped: [{ userId: "u1", reason: "no_template" }],
    });
  });

  it("does not change the slugs it was given", () => {
    const taken = new Set(["ana-machava"]);
    planIssue([candidate()], ALL, taken);
    expect([...taken]).toEqual(["ana-machava"]);
  });
});

describe("adminStatusChange", () => {
  const consented = new Date("2026-12-01T09:00:00Z");

  it("suspends a draft or active card", () => {
    for (const status of ["DRAFT", "ACTIVE"] as const) {
      expect(adminStatusChange({ status, publishConsentAt: null }, "suspend")).toEqual({
        ok: true,
        status: "SUSPENDED",
      });
    }
  });

  it("restores a suspended card: active with consent, draft without", () => {
    expect(
      adminStatusChange({ status: "SUSPENDED", publishConsentAt: consented }, "restore"),
    ).toEqual({ ok: true, status: "ACTIVE" });
    expect(
      adminStatusChange({ status: "SUSPENDED", publishConsentAt: null }, "restore"),
    ).toEqual({ ok: true, status: "DRAFT" });
  });

  it("revokes any card that is not already revoked", () => {
    for (const status of ["DRAFT", "ACTIVE", "SUSPENDED"] as const) {
      expect(adminStatusChange({ status, publishConsentAt: null }, "revoke")).toEqual({
        ok: true,
        status: "REVOKED",
      });
    }
  });

  it("refuses changes that make no sense for the current status", () => {
    const refused = [
      ["SUSPENDED", "suspend"],
      ["ACTIVE", "restore"],
      ["DRAFT", "restore"],
      ["REVOKED", "suspend"],
      ["REVOKED", "restore"],
      ["REVOKED", "revoke"],
    ] as const;
    for (const [status, action] of refused) {
      expect(adminStatusChange({ status, publishConsentAt: null }, action)).toEqual({
        ok: false,
        error: "invalid_transition",
      });
    }
  });
});

describe("issueSummary", () => {
  it("keeps apart who already had a card, who had no template and who was lost to a race", () => {
    const plan = planIssue(
      [
        candidate({ userId: "u1" }),
        candidate({ userId: "u2", hasCard: true }),
        candidate({ userId: "u3", departmentId: "dep-ops" }),
      ],
      [OPS],
      new Set(),
    );
    // u3 planned; nobody else matches OPS. Suppose the insert skipped u3 (race).
    expect(issueSummary(plan, 0)).toEqual({
      issued: 0,
      alreadyHad: 1,
      noTemplate: 1,
      raced: 1,
    });
    expect(issueSummary(plan, 1)).toEqual({
      issued: 1,
      alreadyHad: 1,
      noTemplate: 1,
      raced: 0,
    });
  });
});

describe("canReissue", () => {
  it("reissues draft, active and revoked cards", () => {
    for (const status of ["DRAFT", "ACTIVE", "REVOKED"] as const) {
      expect(canReissue(status)).toBe(true);
    }
  });

  it("refuses a suspended card, so a reissue cannot lift a suspension", () => {
    expect(canReissue("SUSPENDED")).toBe(false);
  });
});

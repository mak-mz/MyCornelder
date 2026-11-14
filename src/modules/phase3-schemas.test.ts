import { describe, expect, it } from "vitest";
import { eventSchema } from "@/modules/events/schemas";
import { submitFeedbackSchema } from "@/modules/feedback/schemas";
import { serviceLinkSchema } from "@/modules/services/schemas";

const service = { title: "Service Desk", description: "", icon: "it", categoryId: "" };

describe("serviceLinkSchema", () => {
  it("accepts https URLs and internal paths", () => {
    expect(
      serviceLinkSchema.safeParse({ ...service, url: "https://x.co.mz" }).success,
    ).toBe(true);
    expect(serviceLinkSchema.safeParse({ ...service, url: "/documents" }).success).toBe(
      true,
    );
  });

  it("rejects javascript:, protocol-relative and bare URLs", () => {
    for (const url of ["javascript:alert(1)", "//evil.example", "www.example.com"]) {
      expect(serviceLinkSchema.safeParse({ ...service, url }).success).toBe(false);
    }
  });

  it("rejects icons outside the allow-list", () => {
    expect(
      serviceLinkSchema.safeParse({ ...service, url: "/x", icon: "<script>" }).success,
    ).toBe(false);
  });
});

describe("eventSchema", () => {
  const event = {
    title: "Reunião geral",
    description: "Balanço mensal das operações.",
    locationText: "",
    locationId: "",
    departmentId: "",
  };

  it("accepts an event that ends after it starts", () => {
    const result = eventSchema.safeParse({
      ...event,
      startsAt: "2026-12-01T09:00",
      endsAt: "2026-12-01T10:00",
    });
    expect(result.success).toBe(true);
  });

  it("rejects an event that ends before it starts", () => {
    const result = eventSchema.safeParse({
      ...event,
      startsAt: "2026-12-01T10:00",
      endsAt: "2026-12-01T09:00",
    });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]?.path).toEqual(["endsAt"]);
  });
});

describe("submitFeedbackSchema", () => {
  it("treats a missing checkbox as not anonymous", () => {
    const result = submitFeedbackSchema.parse({
      subject: "Sugestão",
      body: "Mais bancos na zona de descanso.",
      categoryId: "",
    });
    expect(result.isAnonymous).toBe(false);
    expect(result.priority).toBe("MEDIUM");
  });
});

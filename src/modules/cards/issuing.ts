import type { CardStatus } from "@/generated/prisma/enums";
import { cardSlug } from "./slug";

/**
 * Rules for administrators issuing and managing cards. Pure: the server
 * actions read the database, ask these what to do, then write.
 */

/** A live (not archived) template and who it is meant for. */
export interface TemplateRule {
  id: string;
  isDefault: boolean;
  departmentId: string | null;
  locationId: string | null;
}

export interface Placement {
  departmentId: string | null;
  locationId: string | null;
}

function matches(rule: TemplateRule, person: Placement): boolean {
  if (rule.departmentId && rule.departmentId !== person.departmentId) return false;
  if (rule.locationId && rule.locationId !== person.locationId) return false;
  return Boolean(rule.departmentId || rule.locationId);
}

/** Department and location together beat department alone, which beats location. */
function specificity(rule: TemplateRule): number {
  return (rule.departmentId ? 2 : 0) + (rule.locationId ? 1 : 0);
}

/**
 * The template a new card gets: the most specific rule for the person's
 * department and location, else the default, else null.
 */
export function pickTemplate(
  templates: readonly TemplateRule[],
  person: Placement,
): string | null {
  const best = templates
    .filter((rule) => matches(rule, person))
    .reduce<TemplateRule | null>(
      (current, rule) =>
        !current || specificity(rule) > specificity(current) ? rule : current,
      null,
    );
  return best?.id ?? templates.find((rule) => rule.isDefault)?.id ?? null;
}

export interface IssueCandidate extends Placement {
  userId: string;
  displayName: string;
  hasCard: boolean;
}

export interface PlannedCard {
  userId: string;
  slug: string;
  templateId: string;
}

export interface IssuePlan {
  create: PlannedCard[];
  skipped: { userId: string; reason: "has_card" | "no_template" }[];
}

/**
 * Cards to create for the chosen people. Anyone who already has a card is
 * skipped, so running it twice issues nothing the second time.
 */
export function planIssue(
  people: readonly IssueCandidate[],
  templates: readonly TemplateRule[],
  takenSlugs: ReadonlySet<string>,
): IssuePlan {
  // A private copy: slugs handed out in this batch must not repeat.
  const taken = new Set(takenSlugs);
  return people.reduce<IssuePlan>(
    (plan, person) => {
      if (person.hasCard) {
        return {
          ...plan,
          skipped: [...plan.skipped, { userId: person.userId, reason: "has_card" }],
        };
      }
      const templateId = pickTemplate(templates, person);
      if (!templateId) {
        return {
          ...plan,
          skipped: [...plan.skipped, { userId: person.userId, reason: "no_template" }],
        };
      }
      const slug = cardSlug(person.displayName, taken);
      taken.add(slug);
      return {
        ...plan,
        create: [...plan.create, { userId: person.userId, slug, templateId }],
      };
    },
    { create: [], skipped: [] },
  );
}

export interface IssueSummary {
  issued: number;
  alreadyHad: number;
  noTemplate: number;
  /** Planned but not created: another issue took the person or slug first. */
  raced: number;
}

/** What happened to everyone in a bulk issue, by reason. */
export function issueSummary(plan: IssuePlan, createdCount: number): IssueSummary {
  const count = (reason: IssuePlan["skipped"][number]["reason"]) =>
    plan.skipped.filter((entry) => entry.reason === reason).length;
  return {
    issued: createdCount,
    alreadyHad: count("has_card"),
    noTemplate: count("no_template"),
    raced: plan.create.length - createdCount,
  };
}

/**
 * A suspended card is not reissued: the new card would start fresh and the
 * holder could publish it, lifting the suspension. Restore or revoke first.
 */
export function canReissue(status: CardStatus): boolean {
  return status !== "SUSPENDED";
}

export type AdminCardAction = "suspend" | "restore" | "revoke";

export type AdminStatusResult =
  { ok: true; status: CardStatus } | { ok: false; error: "invalid_transition" };

const INVALID: AdminStatusResult = { ok: false, error: "invalid_transition" };

/**
 * Suspend hides a card until it is restored; restore brings it back as it
 * was (active when the holder had consented, otherwise draft). Revoke is
 * final: the holder gets a new card by reissue, with a new address.
 */
export function adminStatusChange(
  current: { status: CardStatus; publishConsentAt: Date | null },
  action: AdminCardAction,
): AdminStatusResult {
  if (current.status === "REVOKED") return INVALID;
  switch (action) {
    case "suspend":
      return current.status === "SUSPENDED" ? INVALID : { ok: true, status: "SUSPENDED" };
    case "restore":
      if (current.status !== "SUSPENDED") return INVALID;
      return { ok: true, status: current.publishConsentAt ? "ACTIVE" : "DRAFT" };
    case "revoke":
      return { ok: true, status: "REVOKED" };
  }
}

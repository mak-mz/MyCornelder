import { getTranslations } from "next-intl/server";
import { writeAudit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth/principal";
import { logger } from "@/lib/logger";
import { can } from "@/modules/authorization/policy";
import { isRankingPeriod } from "@/modules/play/ranking";
import { buildReport, reportWorkbook } from "@/modules/play/reports";

const COLUMNS = [
  "metric",
  "value",
  "awarded",
  "adjustments",
  "net",
  "entries",
  "department",
  "participants",
  "completions",
  "xp",
  "challenge",
  "category",
  "engaged",
  "completed",
  "rate",
  "month",
  "activeEmployees",
] as const;

/** Excel export of the CdM Play report (aggregates only, no personal data). */
export async function GET(request: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  if (!can(user.principal, "play:manage")) return new Response(null, { status: 403 });

  const raw = new URL(request.url).searchParams.get("period");
  const period = isRankingPeriod(raw) ? raw : "year";
  try {
    const [t, report] = await Promise.all([
      getTranslations("play.admin.reports"),
      buildReport(period),
    ]);
    const buffer = await reportWorkbook(report, {
      sheets: {
        summary: t("sheets.summary"),
        departments: t("departments"),
        challenges: t("challenges"),
        categories: t("categories"),
        months: t("months"),
      },
      columns: Object.fromEntries(COLUMNS.map((key) => [key, t(`columns.${key}`)])),
    });
    await writeAudit({
      actorId: user.id,
      action: "play.report.export",
      entityType: "PlayReport",
      metadata: { period },
    });
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="cdm-play-${period}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error: unknown) {
    logger.error("play.report_export_failed", error);
    return new Response(null, { status: 500 });
  }
}

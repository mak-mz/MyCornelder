import { getTranslations } from "next-intl/server";
import { writeAudit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth/principal";
import { can } from "@/modules/authorization/policy";
import { toCsv } from "@/modules/pulse/analytics-csv";
import { getPulseAnalytics } from "@/modules/pulse/analytics-queries";
import { parseAnalyticsRange } from "@/modules/pulse/analytics-range";

/** The statistics of a period as CSV (pulse:analytics). Aggregates only. */
export async function GET(request: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  if (!can(user.principal, "pulse:analytics")) return new Response(null, { status: 403 });
  const url = new URL(request.url);
  const range = parseAnalyticsRange(
    {
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
    },
    new Date(),
  );
  const [t, data] = await Promise.all([
    getTranslations("pulseAdmin.analytics"),
    getPulseAnalytics(range),
  ]);
  await writeAudit({
    actorId: user.id,
    action: "pulse.analytics.export",
    metadata: { from: range.from, to: range.to },
  });
  const csv = toCsv(data, range, (key, values) => t(key, values));
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="cdm-pulse-${range.from}-${range.to}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}

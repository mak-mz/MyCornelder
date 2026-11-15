import "server-only";
import ExcelJS from "exceljs";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import {
  type RankingPeriod,
  maputoMonthKey,
  periodRange,
  recentMonthKeys,
} from "./ranking";

/** CdM Play reports, aggregated per department, challenge, category and month. */

const REPORT_MONTHS = 12;

export interface PlayReport {
  period: RankingPeriod;
  totals: { awarded: number; adjustments: number; net: number; entries: number };
  departments: { name: string; participants: number; completions: number; xp: number }[];
  challenges: {
    title: string;
    category: string;
    engaged: number;
    completed: number;
    rate: number;
  }[];
  categories: { name: string; completions: number }[];
  months: { month: string; activeEmployees: number; completions: number; xp: number }[];
}

function dateFilter(period: RankingPeriod, now: Date) {
  const range = periodRange(period, now);
  return range.from && range.to ? { gte: range.from, lt: range.to } : undefined;
}

export async function buildReport(
  period: RankingPeriod,
  now = new Date(),
): Promise<PlayReport> {
  const createdAt = dateFilter(period, now);
  const entryWhere: Prisma.PlayXpEntryWhereInput = createdAt ? { createdAt } : {};
  const approvedWhere: Prisma.PlayParticipationWhereInput = {
    status: "APPROVED",
    ...(createdAt ? { completedAt: createdAt } : {}),
  };
  const monthsStartKey = recentMonthKeys(now, REPORT_MONTHS)[0] ?? maputoMonthKey(now);
  const monthsStart = new Date(`${monthsStartKey}-01T00:00:00+02:00`);

  const [
    entries,
    approved,
    engagedParticipations,
    engagedAttempts,
    departments,
    monthEntries,
    monthCompletions,
  ] = await Promise.all([
    db.playXpEntry.findMany({
      where: entryWhere,
      select: { points: true, source: true, departmentId: true, userId: true },
    }),
    db.playParticipation.findMany({
      where: approvedWhere,
      select: {
        userId: true,
        departmentId: true,
        challengeId: true,
        challenge: { select: { category: { select: { name: true } } } },
      },
    }),
    db.playParticipation.findMany({
      where: createdAt ? { createdAt } : {},
      select: { userId: true, challengeId: true },
    }),
    db.playQuizAttempt.findMany({
      where: createdAt ? { completedAt: createdAt } : {},
      select: { userId: true, challengeId: true },
    }),
    db.department.findMany({ select: { id: true, name: true } }),
    db.playXpEntry.findMany({
      where: { createdAt: { gte: monthsStart } },
      select: { createdAt: true, points: true, userId: true },
    }),
    db.playParticipation.findMany({
      where: { status: "APPROVED", completedAt: { gte: monthsStart } },
      select: { completedAt: true },
    }),
  ]);

  const departmentNames = new Map(departments.map((row) => [row.id, row.name]));
  const departmentIds = new Set([
    ...entries.flatMap((row) => (row.departmentId ? [row.departmentId] : [])),
    ...approved.flatMap((row) => (row.departmentId ? [row.departmentId] : [])),
  ]);
  const departmentRows = [...departmentIds]
    .map((id) => ({
      name: departmentNames.get(id) ?? "—",
      participants: new Set(
        approved.filter((row) => row.departmentId === id).map((row) => row.userId),
      ).size,
      completions: approved.filter((row) => row.departmentId === id).length,
      xp: entries
        .filter((row) => row.departmentId === id)
        .reduce((sum, row) => sum + row.points, 0),
    }))
    .sort((a, b) => b.xp - a.xp);

  const challengeIds = [
    ...new Set(
      [...engagedParticipations, ...engagedAttempts].map((row) => row.challengeId),
    ),
  ];
  const challengeInfo = await db.playChallenge.findMany({
    where: { id: { in: challengeIds } },
    select: { id: true, title: true, category: { select: { name: true } } },
  });
  const challenges = challengeInfo
    .map((challenge) => {
      const engaged = new Set(
        [...engagedParticipations, ...engagedAttempts]
          .filter((row) => row.challengeId === challenge.id)
          .map((row) => row.userId),
      ).size;
      const completed = approved.filter((row) => row.challengeId === challenge.id).length;
      return {
        title: challenge.title,
        category: challenge.category.name,
        engaged,
        completed,
        rate: engaged > 0 ? Math.round((completed / engaged) * 100) : 0,
      };
    })
    .sort((a, b) => b.engaged - a.engaged);

  const categoryCounts = approved.reduce<Record<string, number>>((acc, row) => {
    const name = row.challenge.category.name;
    return { ...acc, [name]: (acc[name] ?? 0) + 1 };
  }, {});

  const awarded = entries
    .filter((row) => row.source !== "ADJUSTMENT")
    .reduce((s, row) => s + row.points, 0);
  const adjustments = entries
    .filter((row) => row.source === "ADJUSTMENT")
    .reduce((s, row) => s + row.points, 0);

  return {
    period,
    totals: { awarded, adjustments, net: awarded + adjustments, entries: entries.length },
    departments: departmentRows,
    challenges,
    categories: Object.entries(categoryCounts)
      .map(([name, completions]) => ({ name, completions }))
      .sort((a, b) => b.completions - a.completions),
    months: recentMonthKeys(now, REPORT_MONTHS).map((month) => {
      const inMonth = monthEntries.filter(
        (row) => maputoMonthKey(row.createdAt) === month,
      );
      return {
        month,
        activeEmployees: new Set(inMonth.map((row) => row.userId)).size,
        completions: monthCompletions.filter(
          (row) => row.completedAt && maputoMonthKey(row.completedAt) === month,
        ).length,
        xp: inMonth.reduce((sum, row) => sum + row.points, 0),
      };
    }),
  };
}

export interface ReportLabels {
  sheets: {
    summary: string;
    departments: string;
    challenges: string;
    categories: string;
    months: string;
  };
  columns: Record<string, string>;
}

/** The report as an Excel workbook (aggregates only, no personal data). */
export async function reportWorkbook(
  report: PlayReport,
  labels: ReportLabels,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "MyCornelder · CdM Play";
  const c = labels.columns;
  const addSheet = (name: string, headers: string[], rows: (string | number)[][]) => {
    const sheet = workbook.addWorksheet(name);
    sheet.addRow(headers).font = { bold: true };
    rows.forEach((row) => sheet.addRow(row));
    sheet.columns.forEach((column) => {
      column.width = 22;
    });
  };
  addSheet(
    labels.sheets.summary,
    [c.metric ?? "", c.value ?? ""],
    [
      [c.awarded ?? "", report.totals.awarded],
      [c.adjustments ?? "", report.totals.adjustments],
      [c.net ?? "", report.totals.net],
      [c.entries ?? "", report.totals.entries],
    ],
  );
  addSheet(
    labels.sheets.departments,
    [c.department ?? "", c.participants ?? "", c.completions ?? "", c.xp ?? ""],
    report.departments.map((row) => [
      row.name,
      row.participants,
      row.completions,
      row.xp,
    ]),
  );
  addSheet(
    labels.sheets.challenges,
    [
      c.challenge ?? "",
      c.category ?? "",
      c.engaged ?? "",
      c.completed ?? "",
      c.rate ?? "",
    ],
    report.challenges.map((row) => [
      row.title,
      row.category,
      row.engaged,
      row.completed,
      row.rate,
    ]),
  );
  addSheet(
    labels.sheets.categories,
    [c.category ?? "", c.completions ?? ""],
    report.categories.map((row) => [row.name, row.completions]),
  );
  addSheet(
    labels.sheets.months,
    [c.month ?? "", c.activeEmployees ?? "", c.completions ?? "", c.xp ?? ""],
    report.months.map((row) => [row.month, row.activeEmployees, row.completions, row.xp]),
  );
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

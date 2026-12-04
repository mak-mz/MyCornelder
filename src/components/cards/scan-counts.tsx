import { useTranslations } from "next-intl";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import {
  type PeriodSummaries,
  SCAN_SOURCES,
  type ScanGroup,
} from "@/modules/cards/scan-stats";

const NUMBER = "text-right tabular-nums";

/** Scans per source in the last 30 days and the last 12 months. */
export function ScanCountsTable({ counts }: { counts: PeriodSummaries }) {
  const t = useTranslations("cardScans");
  return (
    <Table>
      <TableHead>
        <tr>
          <TableHeaderCell>{t("source")}</TableHeaderCell>
          <TableHeaderCell className="text-right">{t("recent")}</TableHeaderCell>
          <TableHeaderCell className="text-right">{t("year")}</TableHeaderCell>
        </tr>
      </TableHead>
      <TableBody>
        {SCAN_SOURCES.map((source) => (
          <TableRow key={source}>
            <TableCell>{t(`sources.${source}`)}</TableCell>
            <TableCell className={NUMBER}>{counts.recent.bySource[source]}</TableCell>
            <TableCell className={NUMBER}>{counts.year.bySource[source]}</TableCell>
          </TableRow>
        ))}
        <TableRow className="font-semibold">
          <TableCell>{t("total")}</TableCell>
          <TableCell className={NUMBER}>{counts.recent.total}</TableCell>
          <TableCell className={NUMBER}>{counts.year.total}</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}

interface ScanGroupsTableProps {
  /** What a row is: a template, a department. */
  heading: string;
  /** Shown for the cards with no group (no department). */
  emptyName: string;
  groups: readonly ScanGroup[];
}

/** Scans per template or department, busiest first. */
export function ScanGroupsTable({ heading, emptyName, groups }: ScanGroupsTableProps) {
  const t = useTranslations("cardScans");
  if (groups.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("none")}</p>;
  }
  return (
    <Table>
      <TableHead>
        <tr>
          <TableHeaderCell>{heading}</TableHeaderCell>
          <TableHeaderCell className="text-right">{t("cards")}</TableHeaderCell>
          <TableHeaderCell className="text-right">{t("recent")}</TableHeaderCell>
          <TableHeaderCell className="text-right">{t("year")}</TableHeaderCell>
        </tr>
      </TableHead>
      <TableBody>
        {groups.map((group) => (
          <TableRow key={group.key ?? "none"}>
            <TableCell>{group.name ?? emptyName}</TableCell>
            <TableCell className={NUMBER}>{group.cards}</TableCell>
            <TableCell className={NUMBER}>{group.recent}</TableCell>
            <TableCell className={NUMBER}>{group.year}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

"use client";

import {
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  Plus,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { type CSSProperties, useId, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import {
  type ChartHead,
  type ChartNode,
  type DepartmentKind,
  chartAreas,
  flattenUnits,
} from "@/modules/departments/organogram";

/** Key of the group of units that report to the top box. */
const DIRECT_REPORTS = "direct-reports";

/** Link to the "new department" form, already placed in the chart. */
function newDepartmentHref(
  parentId: string,
  kind: DepartmentKind,
  staff = false,
): string {
  const params = new URLSearchParams({ parentId, kind });
  if (staff) params.set("staff", "1");
  return `/admin/departments/new?${params.toString()}`;
}

function AddLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
    >
      <Plus className="size-3.5" aria-hidden="true" />
      {label}
    </Link>
  );
}

/** Vertical connector between two levels (desktop only). */
function Connector() {
  return (
    <div aria-hidden="true" className="bg-border mx-auto hidden h-6 w-0.5 lg:block" />
  );
}

function DepartmentLink({ node }: { node: ChartNode }) {
  return (
    <Link
      href={`/departments/${node.slug}`}
      className="hover:text-accent underline-offset-2 hover:underline"
    >
      {node.name}
    </Link>
  );
}

function PeopleCount({ count }: { count: number }) {
  const t = useTranslations("departments.org");
  return (
    <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
      {t("people", { count })}
    </span>
  );
}

const PHOTO_SIZES = {
  xs: "size-6 text-[10px]",
  sm: "size-8 text-xs",
  md: "size-11 text-sm",
} as const;

/**
 * The head's photo (initials when there is none); a dashed placeholder marks
 * an area whose head is not set yet. The name is in the title for hovering.
 */
function HeadPhoto({
  head,
  size = "sm",
  onDark = false,
}: {
  head: ChartHead | null;
  size?: keyof typeof PHOTO_SIZES;
  onDark?: boolean;
}) {
  const t = useTranslations("departments.organogram");
  if (!head) {
    return (
      <span
        title={t("noHead")}
        aria-hidden="true"
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full border border-dashed",
          onDark
            ? "border-white/40 text-white/60"
            : "border-border text-muted-foreground",
          PHOTO_SIZES[size],
        )}
      >
        <UserRound className="size-1/2" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span title={head.name} className="shrink-0">
      <Avatar
        name={head.name}
        src={head.photoUrl}
        className={cn(PHOTO_SIZES[size], onDark && "ring-2 ring-white/30")}
      />
    </span>
  );
}

/** The head's name, or "to be defined". */
function HeadName({ head, className }: { head: ChartHead | null; className?: string }) {
  const t = useTranslations("departments.organogram");
  return (
    <span className={cn("block truncate text-xs", className)}>
      {head ? head.name : t("noHead")}
    </span>
  );
}

/** Support units shown as chips beside (under) a box. */
function StaffChips({ parent, canManage }: { parent: ChartNode; canManage: boolean }) {
  const t = useTranslations("departments.organogram");
  if (parent.staff.length === 0 && !canManage) return null;
  return (
    <div className="mt-2">
      {parent.staff.length > 0 ? (
        <p className="text-muted-foreground mb-1.5 text-center text-xs">
          {t("staffOf", { name: parent.name })}
        </p>
      ) : null}
      <ul className="flex flex-wrap items-center justify-center gap-2">
        {parent.staff.map((unit) => (
          <li
            key={unit.id}
            className="border-border bg-surface flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-xs font-medium"
          >
            <HeadPhoto head={unit.head} size="xs" />
            <DepartmentLink node={unit} />
            <PeopleCount count={unit.memberCount} />
          </li>
        ))}
        {canManage ? (
          <li>
            <AddLink
              href={newDepartmentHref(parent.id, "UNIT", true)}
              label={t("addStaff")}
            />
          </li>
        ) : null}
      </ul>
    </div>
  );
}

interface GroupProps {
  title: string;
  /** The department behind the group header (a direction). */
  node?: ChartNode;
  units: readonly ChartNode[];
  open: boolean;
  onToggle: () => void;
  addHref?: string;
  variant?: "direction" | "direct";
}

/** A direction (or the direct reports) that opens like a drop-down. */
function UnitGroup({
  title,
  node,
  units,
  open,
  onToggle,
  addHref,
  variant = "direction",
}: GroupProps) {
  const t = useTranslations("departments.organogram");
  const panelId = useId();
  const rows = flattenUnits(units);
  return (
    <div
      className={cn(
        "bg-surface overflow-hidden rounded-lg border shadow-xs",
        variant === "direct" ? "border-accent/50 border-dashed" : "border-border",
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        className={cn(
          "flex w-full items-start gap-3 px-3 py-3 text-left transition-colors",
          variant === "direct"
            ? "bg-accent/10 hover:bg-accent/15"
            : "bg-primary text-primary-foreground hover:bg-primary/90",
        )}
      >
        {node ? <HeadPhoto head={node.head} onDark={variant === "direction"} /> : null}
        <span className="min-w-0 flex-1">
          <span className="block text-sm leading-snug font-semibold">{title}</span>
          {node ? (
            <HeadName
              head={node.head}
              className={variant === "direct" ? "text-muted-foreground" : "text-white/85"}
            />
          ) : null}
          <span
            className={cn(
              "mt-0.5 block text-xs",
              variant === "direct" ? "text-muted-foreground" : "text-white/65",
            )}
          >
            {t("sections", { count: rows.length })}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "mt-0.5 size-4 shrink-0 transition-transform",
            open && "rotate-180",
          )}
        />
      </button>
      {open ? (
        <div id={panelId}>
          {node ? (
            <div className="border-border flex items-center justify-between gap-3 border-b px-3 py-2 text-xs">
              <Link
                href={`/departments/${node.slug}`}
                className="text-primary font-medium hover:underline"
              >
                {t("openDirection")}
              </Link>
              <PeopleCount count={node.memberCount} />
            </div>
          ) : null}
          <ul className="divide-border divide-y">
            {rows.map(({ node: unit, depth }) => (
              <li
                key={unit.id}
                className="flex items-center justify-between gap-3 py-2 pr-3 text-sm"
                style={{ paddingLeft: `${0.75 + depth}rem` }}
              >
                <span
                  className={cn(
                    "flex min-w-0 items-center gap-2",
                    depth > 0 && "text-muted-foreground",
                  )}
                >
                  {depth > 0 ? <span aria-hidden="true">└</span> : null}
                  <HeadPhoto head={unit.head} size="xs" />
                  <span className="min-w-0">
                    <DepartmentLink node={unit} />
                    {unit.head ? (
                      <HeadName head={unit.head} className="text-muted-foreground" />
                    ) : null}
                  </span>
                </span>
                <PeopleCount count={unit.memberCount} />
              </li>
            ))}
            {rows.length === 0 ? (
              <li className="text-muted-foreground px-3 py-2 text-sm">
                {t("noSections")}
              </li>
            ) : null}
          </ul>
          {addHref ? (
            <div className="border-border border-t px-3 py-2">
              <AddLink href={addHref} label={t("addSection")} />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

interface CompanyOrgChartProps {
  root: ChartNode;
  /** The chart's source date, formatted on the server. */
  updatedOn: string;
  basis: string;
  /** Administrators get "add here" links that open the new-department form. */
  canManage: boolean;
}

/**
 * The company org chart, built from the departments: the top box, the deputy
 * executive director with the units beside them, the directions (each opens
 * like a drop-down to list its sections) and the units that report directly
 * to the top box.
 */
export function CompanyOrgChart({
  root,
  updatedOn,
  basis,
  canManage,
}: CompanyOrgChartProps) {
  const t = useTranslations("departments.organogram");
  const tOrg = useTranslations("departments.org");
  const { executives, directions, directReports } = chartAreas(root);
  const lead = executives[0] ?? null;
  const columns = [...(lead?.children ?? []), ...directions];
  const groupKeys = [...columns.map((node) => node.id), DIRECT_REPORTS];
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const allOpen = groupKeys.every((key) => expanded.has(key));
  const toggle = (key: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const columnStyle = { "--columns": Math.max(columns.length, 1) } as CSSProperties;

  return (
    <section aria-labelledby="organogram-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="organogram-title" className="text-lg font-semibold">
            {t("title")}
          </h2>
          <p className="text-muted-foreground text-sm">{t("summary")}</p>
        </div>
        <button
          type="button"
          onClick={() => setExpanded(allOpen ? new Set() : new Set(groupKeys))}
          className="text-primary inline-flex items-center gap-1.5 text-sm hover:underline"
        >
          {allOpen ? (
            <ChevronsDownUp className="size-4" aria-hidden="true" />
          ) : (
            <ChevronsUpDown className="size-4" aria-hidden="true" />
          )}
          {allOpen ? tOrg("collapseAll") : tOrg("expandAll")}
        </button>
      </div>

      <div className="border-border space-y-3 rounded-xl border p-4 lg:space-y-0 lg:p-6">
        {/* Top box */}
        <Link
          href={`/departments/${root.slug}`}
          className="bg-sidebar hover:bg-sidebar/90 mx-auto flex max-w-sm items-center gap-3 rounded-lg px-4 py-3 text-white shadow-sm"
        >
          <HeadPhoto head={root.head} size="md" onDark />
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{root.name}</span>
            <HeadName head={root.head} className="text-sm text-white/75" />
          </span>
        </Link>
        {root.staff.length > 0 ? <StaffChips parent={root} canManage={false} /> : null}

        {/* Deputy executive director(s) and the units beside them */}
        {executives.map((executive) => (
          <div key={executive.id}>
            <Connector />
            <div className="mx-auto max-w-3xl">
              <div className="border-primary bg-info-soft text-primary mx-auto flex max-w-sm items-center gap-3 rounded-lg border px-4 py-2.5 text-sm font-semibold">
                <HeadPhoto head={executive.head} />
                <span className="min-w-0">
                  <DepartmentLink node={executive} />
                  <HeadName
                    head={executive.head}
                    className="text-muted-foreground font-normal"
                  />
                </span>
              </div>
              <StaffChips parent={executive} canManage={canManage} />
            </div>
          </div>
        ))}
        <Connector />

        {/* Directions, plus the units reporting to the top box */}
        <div className="grid items-start gap-3 xl:grid-cols-[4fr_1fr] xl:gap-4">
          <div className="space-y-2">
            <ul
              style={columnStyle}
              className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(var(--columns),minmax(0,1fr))] lg:gap-4"
            >
              {columns.map((direction) => (
                <li
                  key={direction.id}
                  className={cn(
                    "relative",
                    // Desktop: a stub up to the bar that joins the directions.
                    "lg:before:bg-border lg:pt-6 lg:before:absolute lg:before:top-0 lg:before:left-1/2 lg:before:h-6 lg:before:w-0.5",
                    "lg:after:bg-border lg:after:absolute lg:after:top-0 lg:after:-right-2 lg:after:-left-2 lg:after:h-0.5",
                    "lg:first:after:left-1/2 lg:last:after:right-1/2",
                  )}
                >
                  <UnitGroup
                    title={direction.name}
                    node={direction}
                    units={[...direction.staff, ...direction.children]}
                    open={expanded.has(direction.id)}
                    onToggle={() => toggle(direction.id)}
                    addHref={
                      canManage ? newDepartmentHref(direction.id, "UNIT") : undefined
                    }
                  />
                </li>
              ))}
            </ul>
            {canManage ? (
              <div className="text-center">
                <AddLink
                  href={newDepartmentHref((lead ?? root).id, "DIRECTION")}
                  label={t("addDirection")}
                />
              </div>
            ) : null}
          </div>
          <div className="lg:pt-6">
            <UnitGroup
              variant="direct"
              title={t("directReports", { name: root.name })}
              units={directReports}
              open={expanded.has(DIRECT_REPORTS)}
              onToggle={() => toggle(DIRECT_REPORTS)}
              addHref={canManage ? newDepartmentHref(root.id, "UNIT") : undefined}
            />
          </div>
        </div>
      </div>

      <p className="text-muted-foreground text-xs leading-relaxed">
        {t("basis", { basis, date: updatedOn })}
      </p>
    </section>
  );
}

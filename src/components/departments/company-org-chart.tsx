"use client";

import {
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  Plus,
  Printer,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  type CSSProperties,
  type RefObject,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import {
  type ChartNode,
  type ChartPerson,
  type CompanyChart,
  type DepartmentKind,
  type OrgPosition,
  flattenUnits,
} from "@/modules/departments/organogram";
import { PersonHoverCard } from "./person-hover-card";

/** Key of the group of units that report to the top box. */
const DIRECT_REPORTS = "direct-reports";

/**
 * Gives every group header in the chart the height of the tallest one, so the
 * direction boxes (and the direct-reports box) line up. Headers grow with
 * their own content; this sets `--group-header` to the tallest content height.
 */
function useUniformHeaderHeight(
  rootRef: RefObject<HTMLElement | null>,
  groupCount: number,
) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const contents = Array.from(
      root.querySelectorAll<HTMLElement>("[data-group-header]"),
    );
    const sync = () => {
      const tallest = Math.max(0, ...contents.map((element) => element.offsetHeight));
      root.style.setProperty("--group-header", `${tallest}px`);
    };
    const observer = new ResizeObserver(sync);
    contents.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [rootRef, groupCount]);
}

/**
 * Opens every group while the page prints (the browser's own print, or the
 * print button), so the PDF shows all sections, then restores what was open.
 */
function useExpandAllForPrint(
  groupKeys: readonly string[],
  setExpanded: (value: ReadonlySet<string>) => void,
  expanded: ReadonlySet<string>,
) {
  const latest = useRef({ groupKeys, expanded });
  useEffect(() => {
    latest.current = { groupKeys, expanded };
  });
  useEffect(() => {
    let before: ReadonlySet<string> | null = null;
    const onBeforePrint = () => {
      if (before) return; // already printing
      before = latest.current.expanded;
      // Synchronous, so the print snapshot already has every group open.
      flushSync(() => setExpanded(new Set(latest.current.groupKeys)));
    };
    const onAfterPrint = () => {
      if (before) setExpanded(before);
      before = null;
    };
    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("afterprint", onAfterPrint);
    return () => {
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("afterprint", onAfterPrint);
    };
  }, [setExpanded]);
}

/** Where a new department goes: under a department, or under a position. */
type Placement = { parentId: string } | { reportsTo: OrgPosition };

/** Link to the "new department" form, already placed in the chart. */
function newDepartmentHref(
  placement: Placement,
  kind: DepartmentKind,
  staff = false,
): string {
  const params = new URLSearchParams({ ...placement, kind });
  if (staff) params.set("staff", "1");
  return `/admin/departments/new?${params.toString()}`;
}

function AddLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline print:hidden"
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
  xs: "size-12 text-sm",
  sm: "size-16 text-base",
  md: "size-22 text-xl",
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
  head: ChartPerson | null;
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
    <PersonHoverCard person={head}>
      <Avatar
        name={head.name}
        src={head.photoUrl}
        className={cn(PHOTO_SIZES[size], onDark && "ring-2 ring-white/30")}
      />
    </PersonHoverCard>
  );
}

/** The head's name, or "to be defined". */
function HeadName({ head, className }: { head: ChartPerson | null; className?: string }) {
  const t = useTranslations("departments.organogram");
  return (
    <span className={cn("block text-xs", className)}>
      {head ? head.name : t("noHead")}
    </span>
  );
}

/** Support units shown as chips beside (under) a box. */
function StaffChip({ unit, compact = false }: { unit: ChartNode; compact?: boolean }) {
  if (compact) {
    return (
      <span className="border-border bg-surface relative flex max-w-[10rem] items-center gap-2 rounded-lg border py-1.5 pr-3 pl-1.5 text-xs leading-snug font-medium">
        <HeadPhoto head={unit.head} size="xs" />
        <span className="min-w-0">
          <DepartmentLink node={unit} />
          <span className="block">
            <PeopleCount count={unit.memberCount} />
          </span>
        </span>
      </span>
    );
  }
  return (
    <span className="border-border bg-surface relative flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-xs font-medium">
      <HeadPhoto head={unit.head} size="xs" />
      <DepartmentLink node={unit} />
      <PeopleCount count={unit.memberCount} />
    </span>
  );
}

/**
 * Support units shown as chips under a box. With `besideOnWide`, the chips
 * move beside the box on very wide screens (see `SideStaff`) and only the
 * "add" link stays here.
 */
function StaffChips({
  title,
  units,
  canManage,
  besideOnWide = false,
}: {
  /** The box the units support, for the caption. */
  title: string;
  units: readonly ChartNode[];
  canManage: boolean;
  besideOnWide?: boolean;
}) {
  const t = useTranslations("departments.organogram");
  if (units.length === 0 && !canManage) return null;
  const chipClass = besideOnWide ? "chart-2xl:hidden" : undefined;
  return (
    <div className="mt-2">
      {units.length > 0 ? (
        <p className={cn("text-muted-foreground mb-1.5 text-center text-xs", chipClass)}>
          {t("staffOf", { name: title })}
        </p>
      ) : null}
      <ul className="flex flex-wrap items-center justify-center gap-2">
        {units.map((unit) => (
          <li key={unit.id} className={chipClass}>
            <StaffChip unit={unit} />
          </li>
        ))}
        {canManage ? (
          <li>
            <AddLink
              href={newDepartmentHref({ reportsTo: "DEPUTY_DIRECTOR" }, "UNIT", true)}
              label={t("addStaff")}
            />
          </li>
        ) : null}
      </ul>
    </div>
  );
}

/**
 * Support units on one side of a box, joined to it by a line (very wide
 * screens only, where there is room for them).
 */
function SideStaff({
  units,
  side,
}: {
  units: readonly ChartNode[];
  side: "left" | "right";
}) {
  if (units.length === 0) return <div className="chart-2xl:block hidden" />;
  return (
    <div
      className={cn(
        "chart-2xl:flex hidden",
        side === "left" ? "justify-end" : "justify-start",
      )}
    >
      <div className={cn("relative", side === "left" ? "pr-6" : "pl-6")}>
        <span
          aria-hidden="true"
          className="bg-border absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2"
        />
        <ul className="relative flex items-center gap-4">
          {units.map((unit) => (
            <li key={unit.id}>
              <StaffChip unit={unit} compact />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/**
 * The line from the top box to the units that report to it directly, drawn in
 * the right-hand column: a corner level with the top box, then straight down.
 */
function Elbow({ corner = false }: { corner?: boolean }) {
  return (
    <div aria-hidden="true" className="chart-xl:block relative hidden">
      {corner ? (
        <span className="bg-border absolute top-1/2 right-[calc(50%-1px)] -left-4 h-0.5 -translate-y-1/2" />
      ) : null}
      <span
        className={cn(
          "bg-border absolute bottom-0 left-1/2 w-0.5 -translate-x-1/2",
          corner ? "top-1/2" : "top-0",
        )}
      />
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
          // Same height for every header in the row (see useUniformHeaderHeight).
          "lg:min-h-[calc(var(--group-header,0px)+1.5rem)]",
          variant === "direct"
            ? "bg-accent/10 hover:bg-accent/15"
            : "bg-primary text-primary-foreground hover:bg-primary/90",
        )}
      >
        <span
          data-group-header
          className="chart-2xl:flex-row chart-2xl:gap-3 flex min-w-0 flex-1 gap-3 lg:flex-col lg:gap-2"
        >
          {node ? <HeadPhoto head={node.head} onDark={variant === "direction"} /> : null}
          <span className="min-w-0 flex-1">
            <span className="block text-sm leading-snug font-semibold">{title}</span>
            {node ? (
              <HeadName
                head={node.head}
                className={
                  variant === "direct" ? "text-muted-foreground" : "text-white/85"
                }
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
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "mt-0.5 size-4 shrink-0 transition-transform print:hidden",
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
            {rows.map(({ node: unit, parent }) => (
              <li
                key={unit.id}
                className="chart-2xl:flex-row chart-2xl:items-center chart-2xl:gap-3 flex items-center gap-3 px-3 py-2 text-sm lg:flex-col lg:items-start lg:gap-2"
              >
                <HeadPhoto head={unit.head} size="xs" />
                <span className="min-w-0 flex-1 break-words">
                  <DepartmentLink node={unit} />
                  {parent ? (
                    <span className="text-muted-foreground block text-xs italic">
                      {t("inUnit", { name: parent.name })}
                    </span>
                  ) : null}
                  {unit.head ? (
                    <HeadName head={unit.head} className="text-muted-foreground" />
                  ) : null}
                  <span className="block text-xs">
                    <PeopleCount count={unit.memberCount} />
                  </span>
                </span>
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

/**
 * A position at the top of the chart: the holder's photo and name, linked to
 * their profile, under the position's title.
 */
function PositionBox({
  title,
  person,
  variant,
  className,
}: {
  title: string;
  person: ChartPerson | null;
  variant: "chief" | "deputy";
  className?: string;
}) {
  const chief = variant === "chief";
  const content = (
    <>
      <HeadPhoto head={person} size={chief ? "md" : "sm"} onDark={chief} />
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{title}</span>
        <HeadName
          head={person}
          className={
            chief ? "text-sm text-white/75" : "text-muted-foreground font-normal"
          }
        />
      </span>
    </>
  );
  const boxClass = cn(
    "flex w-full max-w-sm items-center gap-3 rounded-lg",
    chief
      ? "bg-sidebar px-4 py-3 text-white shadow-sm"
      : "border-primary bg-info-soft text-primary border px-4 py-2.5",
    person && (chief ? "hover:bg-sidebar/90" : "hover:border-accent"),
    className,
  );
  return person ? (
    <Link href={`/directory/${person.userId}`} className={boxClass}>
      {content}
    </Link>
  ) : (
    <div className={boxClass}>{content}</div>
  );
}

interface CompanyOrgChartProps {
  chart: CompanyChart;
  /** The note under the chart (written by an admin); empty hides it. */
  note: string;
  /** Administrators get "add here" links that open the new-department form. */
  canManage: boolean;
}

/**
 * The company org chart, built from the departments: the top box, the deputy
 * executive director with the units beside them, the directions (each opens
 * like a drop-down to list its sections) and the units that report directly
 * to the top box.
 */
export function CompanyOrgChart({ chart, note, canManage }: CompanyOrgChartProps) {
  const t = useTranslations("departments.organogram");
  const tOrg = useTranslations("departments.org");
  const { deputyStaff, directReports } = chart;
  const columns = chart.directions;
  const chiefTitle = t("positions.MANAGING_DIRECTOR");
  const deputyTitle = t("positions.DEPUTY_DIRECTOR");
  const half = Math.ceil(deputyStaff.length / 2);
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
  const chartRef = useRef<HTMLDivElement>(null);
  useUniformHeaderHeight(chartRef, groupKeys.length);
  useExpandAllForPrint(groupKeys, setExpanded, expanded);

  return (
    <section aria-labelledby="organogram-title" data-print-root className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="organogram-title" className="text-lg font-semibold">
            {t("title")}
          </h2>
          <p className="text-muted-foreground text-sm print:hidden">{t("summary")}</p>
        </div>
        <div className="flex items-center gap-4 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="text-primary inline-flex items-center gap-1.5 text-sm hover:underline"
          >
            <Printer className="size-4" aria-hidden="true" />
            {t("print")}
          </button>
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
      </div>

      <div className="border-border rounded-xl border p-4 lg:p-6">
        <div
          ref={chartRef}
          className="chart-xl:grid chart-xl:grid-cols-[4fr_1fr] chart-xl:gap-x-4 space-y-3 lg:space-y-0"
        >
          {/* Row 1: the top box, with a line out to its direct reports */}
          <div className="flex items-center">
            <div aria-hidden="true" className="chart-xl:block hidden flex-1" />
            <PositionBox
              title={chiefTitle}
              person={chart.managingDirector}
              variant="chief"
              className="chart-xl:mx-0 mx-auto shrink-0"
            />
            <div
              aria-hidden="true"
              className="bg-border chart-xl:block hidden h-0.5 flex-1"
            />
          </div>
          <Elbow corner />

          {/* Row 2: the deputy executive director and the units beside them */}
          <div>
            <Connector />
            <div className="chart-2xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] grid items-center">
              <SideStaff units={deputyStaff.slice(0, half)} side="left" />
              <PositionBox
                title={deputyTitle}
                person={chart.deputyDirector}
                variant="deputy"
                className="chart-2xl:w-72 mx-auto"
              />
              <SideStaff units={deputyStaff.slice(half)} side="right" />
            </div>
            <StaffChips
              title={deputyTitle}
              units={deputyStaff}
              canManage={canManage}
              besideOnWide
            />
            <Connector />
          </div>
          <Elbow />

          {/* Row 3: the directions, and the units reporting to the top box */}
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
                    "lg:before:bg-border lg:pt-6 lg:before:absolute lg:before:top-0 lg:before:left-1/2 lg:before:h-6 lg:before:w-0.5 lg:before:-translate-x-1/2",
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
                      canManage
                        ? newDepartmentHref({ parentId: direction.id }, "UNIT")
                        : undefined
                    }
                  />
                </li>
              ))}
            </ul>
            {canManage ? (
              <div className="text-center">
                <AddLink
                  href={newDepartmentHref({ reportsTo: "DEPUTY_DIRECTOR" }, "DIRECTION")}
                  label={t("addDirection")}
                />
              </div>
            ) : null}
          </div>
          <div className="chart-xl:before:bg-border chart-xl:mt-0 chart-xl:pt-6 chart-xl:before:absolute chart-xl:before:top-0 chart-xl:before:left-1/2 chart-xl:before:h-6 chart-xl:before:w-0.5 chart-xl:before:-translate-x-1/2 relative mt-3">
            <UnitGroup
              variant="direct"
              title={t("directReports", { name: chiefTitle })}
              units={directReports}
              open={expanded.has(DIRECT_REPORTS)}
              onToggle={() => toggle(DIRECT_REPORTS)}
              addHref={
                canManage
                  ? newDepartmentHref({ reportsTo: "MANAGING_DIRECTOR" }, "UNIT")
                  : undefined
              }
            />
          </div>
        </div>
      </div>

      {note ? (
        <p className="text-muted-foreground text-xs leading-relaxed whitespace-pre-line">
          {note}
        </p>
      ) : null}
    </section>
  );
}

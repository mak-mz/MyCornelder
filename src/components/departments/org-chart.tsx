"use client";

import {
  Building2,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { type ReactNode, useId, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import type { OrgBrigade, OrgPerson, OrgUnit } from "@/modules/departments/org-tree";

type Expanded = ReadonlySet<string>;

interface ToggleProps {
  expanded: Expanded;
  toggle: (id: string) => void;
}

/** Every expandable id in the tree, for "expand all". */
function allIds(unit: OrgUnit): string[] {
  return [
    unit.id,
    ...unit.brigades.map((brigade) => brigade.id),
    ...unit.children.flatMap(allIds),
  ];
}

function PersonCard({ person, role }: { person: OrgPerson; role?: string }) {
  return (
    <Link
      href={`/directory/${person.userId}`}
      className="border-border bg-surface hover:border-accent/60 flex min-w-0 items-center gap-2.5 rounded-lg border px-3 py-2"
    >
      <Avatar name={person.displayName} src={person.photoUrl} size="sm" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{person.displayName}</span>
        <span className="text-muted-foreground block truncate text-xs">
          {role ?? person.jobTitle ?? ""}
        </span>
      </span>
    </Link>
  );
}

/** A node that opens below itself, with a line joining it to its contents. */
function Branch({
  id,
  open,
  onToggle,
  header,
  children,
  depth,
}: {
  id: string;
  open: boolean;
  onToggle: () => void;
  header: ReactNode;
  children: ReactNode;
  depth: number;
}) {
  const panelId = useId();
  return (
    <li className="space-y-2">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        data-node={id}
        className={cn(
          "group flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
          depth === 0
            ? "bg-sidebar border-sidebar text-white"
            : "border-border bg-surface hover:border-accent/60",
        )}
      >
        <ChevronRight
          className={cn(
            "size-4 shrink-0 transition-transform",
            open && "rotate-90",
            depth === 0 ? "text-white/70" : "text-muted-foreground",
          )}
          aria-hidden="true"
        />
        {header}
      </button>
      {open ? (
        <div
          id={panelId}
          className="border-border ml-3 space-y-2 border-l-2 pl-3 sm:ml-5 sm:pl-4"
        >
          {children}
        </div>
      ) : null}
    </li>
  );
}

function BrigadeNode({
  brigade,
  depth,
  expanded,
  toggle,
}: { brigade: OrgBrigade; depth: number } & ToggleProps) {
  const t = useTranslations("departments.org");
  const count = brigade.members.length + (brigade.leader ? 1 : 0);
  return (
    <Branch
      id={brigade.id}
      depth={depth}
      open={expanded.has(brigade.id)}
      onToggle={() => toggle(brigade.id)}
      header={
        <>
          <span className="bg-accent/15 text-accent inline-flex size-8 shrink-0 items-center justify-center rounded-md">
            <Users className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block leading-snug font-medium">{brigade.name}</span>
            <span className="text-muted-foreground block truncate text-xs">
              {brigade.leader
                ? t("ledBy", { name: brigade.leader.displayName })
                : t("noLeader")}
            </span>
          </span>
          <span className="text-muted-foreground shrink-0 text-xs">
            {t("people", { count })}
          </span>
        </>
      }
    >
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {brigade.leader ? (
          <li>
            <PersonCard person={brigade.leader} role={t("brigadeLeader")} />
          </li>
        ) : null}
        {brigade.members.map((member) => (
          <li key={member.userId}>
            <PersonCard person={member} />
          </li>
        ))}
        {count === 0 ? (
          <li className="text-muted-foreground text-sm">{t("emptyBrigade")}</li>
        ) : null}
      </ul>
    </Branch>
  );
}

function UnitNode({
  unit,
  depth,
  expanded,
  toggle,
}: { unit: OrgUnit; depth: number } & ToggleProps) {
  const t = useTranslations("departments.org");
  const root = depth === 0;
  const empty =
    !unit.head &&
    unit.children.length === 0 &&
    unit.brigades.length === 0 &&
    unit.people.length === 0;
  return (
    <Branch
      id={unit.id}
      depth={depth}
      open={expanded.has(unit.id)}
      onToggle={() => toggle(unit.id)}
      header={
        <>
          <span
            className={cn(
              "inline-flex size-8 shrink-0 items-center justify-center rounded-md",
              root ? "bg-white/10 text-white" : "bg-info-soft text-primary",
            )}
          >
            <Building2 className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block leading-snug font-semibold">{unit.name}</span>
            <span
              className={cn(
                "block truncate text-xs",
                root ? "text-white/70" : "text-muted-foreground",
              )}
            >
              {unit.head ? unit.head.displayName : t("noHead")}
            </span>
          </span>
          <span
            className={cn(
              "shrink-0 text-xs",
              root ? "text-white/80" : "text-muted-foreground",
            )}
          >
            {t("people", { count: unit.total })}
          </span>
        </>
      }
    >
      {unit.head ? (
        <div className="max-w-sm">
          <PersonCard person={unit.head} role={unit.head.jobTitle ?? t("head")} />
        </div>
      ) : null}
      {unit.children.length + unit.brigades.length > 0 ? (
        <ul className="space-y-2">
          {unit.children.map((child) => (
            <UnitNode
              key={child.id}
              unit={child}
              depth={depth + 1}
              expanded={expanded}
              toggle={toggle}
            />
          ))}
          {unit.brigades.map((brigade) => (
            <BrigadeNode
              key={brigade.id}
              brigade={brigade}
              depth={depth + 1}
              expanded={expanded}
              toggle={toggle}
            />
          ))}
        </ul>
      ) : null}
      {unit.people.length > 0 ? (
        <ul aria-label={t("team")} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {unit.people.map((person) => (
            <li key={person.userId}>
              <PersonCard person={person} />
            </li>
          ))}
        </ul>
      ) : null}
      {empty ? <p className="text-muted-foreground text-sm">{t("empty")}</p> : null}
    </Branch>
  );
}

/**
 * Interactive org chart of a direction or department: click a unit or a
 * brigade to open it and see who and what sits inside; click a person to
 * open their profile.
 */
export function OrgChart({ tree }: { tree: OrgUnit }) {
  const t = useTranslations("departments.org");
  const [expanded, setExpanded] = useState<Expanded>(() => new Set([tree.id]));
  const everything = allIds(tree);
  const allOpen = everything.every((id) => expanded.has(id));
  const toggle = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setExpanded(allOpen ? new Set([tree.id]) : new Set(everything))}
          className="text-primary inline-flex items-center gap-1.5 text-sm hover:underline"
        >
          {allOpen ? (
            <ChevronsDownUp className="size-4" aria-hidden="true" />
          ) : (
            <ChevronsUpDown className="size-4" aria-hidden="true" />
          )}
          {allOpen ? t("collapseAll") : t("expandAll")}
        </button>
      </div>
      <ul>
        <UnitNode unit={tree} depth={0} expanded={expanded} toggle={toggle} />
      </ul>
    </div>
  );
}

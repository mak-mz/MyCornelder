"use client";

import { Plus, Save, Trash2, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { ActionResult } from "@/lib/actions";
import {
  assignBrigadesAction,
  deleteBrigadeAction,
  saveBrigadeAction,
} from "@/modules/departments/brigade-actions";
import type { BrigadeAdmin } from "@/modules/departments/queries";

const initialState: ActionResult = { ok: false, error: "" };

function Feedback({ state, saved }: { state: ActionResult; saved: string }) {
  if (state.ok) return <Alert variant="success">{saved}</Alert>;
  return state.error ? <Alert variant="danger">{state.error}</Alert> : null;
}

function LeaderSelect({
  people,
  defaultValue,
  id,
}: {
  people: BrigadeAdmin["people"];
  defaultValue: string | null;
  id: string;
}) {
  const t = useTranslations("departments.brigades");
  return (
    <Select
      id={id}
      name="leaderId"
      defaultValue={defaultValue ?? ""}
      aria-label={t("leader")}
    >
      <option value="">{t("noLeader")}</option>
      {people.map((person) => (
        <option key={person.userId} value={person.userId}>
          {person.displayName}
        </option>
      ))}
    </Select>
  );
}

/** One brigade: rename it, change its chief or delete it. */
function BrigadeRow({
  departmentId,
  brigade,
  people,
}: {
  departmentId: string;
  brigade: BrigadeAdmin["brigades"][number];
  people: BrigadeAdmin["people"];
}) {
  const t = useTranslations("departments.brigades");
  const [state, formAction, pending] = useActionState(saveBrigadeAction, initialState);
  return (
    <li className="border-border space-y-2 rounded-lg border p-3">
      <form action={formAction} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <input type="hidden" name="departmentId" value={departmentId} />
        <input type="hidden" name="brigadeId" value={brigade.id} />
        <Input
          name="name"
          defaultValue={brigade.name}
          maxLength={60}
          required
          aria-label={t("name")}
        />
        <LeaderSelect
          id={`leader-${brigade.id}`}
          people={people}
          defaultValue={brigade.leaderId}
        />
        <Button type="submit" variant="secondary" disabled={pending} aria-busy={pending}>
          <Save aria-hidden="true" />
          {t("save")}
        </Button>
      </form>
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs">
          {t("members", { count: brigade.memberCount })}
        </p>
        <form action={deleteBrigadeAction.bind(null, brigade.id)}>
          <Button type="submit" variant="ghost" size="sm" className="text-danger">
            <Trash2 aria-hidden="true" />
            {t("delete")}
          </Button>
        </form>
      </div>
      <Feedback state={state} saved={t("saved")} />
    </li>
  );
}

function NewBrigade({
  departmentId,
  people,
}: {
  departmentId: string;
  people: BrigadeAdmin["people"];
}) {
  const t = useTranslations("departments.brigades");
  const [state, formAction, pending] = useActionState(saveBrigadeAction, initialState);
  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="departmentId" value={departmentId} />
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <Input
          name="name"
          placeholder={t("namePlaceholder")}
          maxLength={60}
          required
          aria-label={t("name")}
        />
        <LeaderSelect id="leader-new" people={people} defaultValue={null} />
        <Button type="submit" disabled={pending} aria-busy={pending}>
          <Plus aria-hidden="true" />
          {t("add")}
        </Button>
      </div>
      <Feedback state={state} saved={t("created")} />
    </form>
  );
}

function Assignments({
  departmentId,
  admin,
}: {
  departmentId: string;
  admin: BrigadeAdmin;
}) {
  const t = useTranslations("departments.brigades");
  const [state, formAction, pending] = useActionState(assignBrigadesAction, initialState);
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="departmentId" value={departmentId} />
      <ul className="divide-border divide-y">
        {admin.people.map((person) => (
          <li
            key={person.userId}
            className="grid items-center gap-2 py-2 sm:grid-cols-[1fr_14rem]"
          >
            <label htmlFor={`brigade-${person.userId}`} className="min-w-0">
              <span className="block truncate text-sm font-medium">
                {person.displayName}
              </span>
              {person.jobTitle ? (
                <span className="text-muted-foreground block truncate text-xs">
                  {person.jobTitle}
                </span>
              ) : null}
            </label>
            <Select
              id={`brigade-${person.userId}`}
              name={`brigade:${person.userId}`}
              defaultValue={person.brigadeId ?? ""}
            >
              <option value="">{t("none")}</option>
              {admin.brigades.map((brigade) => (
                <option key={brigade.id} value={brigade.id}>
                  {brigade.name}
                </option>
              ))}
            </Select>
          </li>
        ))}
      </ul>
      <Feedback state={state} saved={t("assigned")} />
      <Button type="submit" disabled={pending} aria-busy={pending}>
        {t("saveAssignments")}
      </Button>
    </form>
  );
}

/**
 * Brigades of a department (e.g. the operations shift teams): create them,
 * name their chief and place each worker of the department in one.
 */
export function BrigadeManager({
  departmentId,
  admin,
}: {
  departmentId: string;
  admin: BrigadeAdmin;
}) {
  const t = useTranslations("departments.brigades");
  return (
    <section
      aria-labelledby="brigades-heading"
      className="border-border bg-surface space-y-5 rounded-lg border p-5"
    >
      <div className="space-y-1">
        <h2
          id="brigades-heading"
          className="flex items-center gap-2 text-lg font-semibold"
        >
          <Users className="text-accent size-5" aria-hidden="true" />
          {t("title")}
        </h2>
        <p className="text-muted-foreground text-sm">{t("description")}</p>
      </div>
      {admin.brigades.length > 0 ? (
        <ul className="space-y-2">
          {admin.brigades.map((brigade) => (
            <BrigadeRow
              key={`${brigade.id}-${brigade.name}-${brigade.leaderId}`}
              departmentId={departmentId}
              brigade={brigade}
              people={admin.people}
            />
          ))}
        </ul>
      ) : null}
      <NewBrigade departmentId={departmentId} people={admin.people} />
      {admin.brigades.length > 0 && admin.people.length > 0 ? (
        <div className="border-border space-y-3 border-t pt-4">
          <h3 className="font-semibold">{t("assignTitle")}</h3>
          <Assignments
            key={admin.brigades.map((brigade) => brigade.id).join()}
            departmentId={departmentId}
            admin={admin}
          />
        </div>
      ) : null}
    </section>
  );
}

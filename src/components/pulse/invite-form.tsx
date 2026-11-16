"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { startTransition, useActionState, useEffect, useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/actions";
import {
  type MentionCandidate,
  searchMentionCandidatesAction,
} from "@/modules/pulse/actions";
import { inviteMembersAction } from "@/modules/pulse/groups-actions";
import { MAX_INVITES } from "@/modules/pulse/schemas";

const DEBOUNCE_MS = 250;
const INITIAL: ActionResult<{ invited: number }> = { ok: false, error: "" };

/** Pick colleagues (accent-insensitive search) and invite them. */
export function InviteForm({ groupId }: { groupId: string }) {
  const t = useTranslations("pulse.invite");
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<MentionCandidate[]>([]);
  const [picked, setPicked] = useState<MentionCandidate[]>([]);
  const [state, formAction, pending] = useActionState(
    async (previous: ActionResult<{ invited: number }>, formData: FormData) => {
      const result = await inviteMembersAction(previous, formData);
      if (result.ok) setPicked([]);
      return result;
    },
    INITIAL,
  );
  const searching = query.trim().length >= 2;

  useEffect(() => {
    if (!searching) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void searchMentionCandidatesAction(query).then((found) => {
        if (!cancelled) setOptions(found);
      });
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, searching]);

  const visible = searching
    ? options.filter((person) => !picked.some((p) => p.userId === person.userId))
    : [];

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      <input type="hidden" name="groupId" value={groupId} />
      {picked.map((person) => (
        <input key={person.userId} type="hidden" name="userIds" value={person.userId} />
      ))}
      <label htmlFor={searchId} className="text-sm font-medium">
        {t("search")}
      </label>
      <Input
        id={searchId}
        type="search"
        value={query}
        placeholder={t("placeholder")}
        onChange={(event) => setQuery(event.target.value)}
        autoComplete="off"
      />
      {visible.length > 0 ? (
        <ul
          className="border-border divide-border divide-y rounded-md border"
          aria-label={t("results")}
        >
          {visible.map((person) => (
            <li key={person.userId}>
              <button
                type="button"
                className="hover:bg-surface-muted flex w-full items-center gap-2 px-3 py-2 text-left text-sm"
                disabled={picked.length >= MAX_INVITES}
                onClick={() => {
                  setPicked((current) => [...current, person]);
                  setQuery("");
                }}
              >
                <Avatar name={person.displayName} src={person.photoUrl} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{person.displayName}</span>
                  {person.jobTitle ? (
                    <span className="text-muted-foreground block truncate text-xs">
                      {person.jobTitle}
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {picked.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label={t("picked")}>
          {picked.map((person) => (
            <li
              key={person.userId}
              className="border-border bg-surface-muted inline-flex items-center gap-1 rounded-full border py-0.5 pr-1 pl-3 text-sm"
            >
              {person.displayName}
              <button
                type="button"
                className="hover:bg-surface inline-flex size-6 items-center justify-center rounded-full"
                aria-label={t("unpick", { name: person.displayName })}
                onClick={() =>
                  setPicked((current) =>
                    current.filter((p) => p.userId !== person.userId),
                  )
                }
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      {state.ok ? (
        <p role="status" className="text-success text-sm">
          {t("sent", { count: state.data.invited })}
        </p>
      ) : null}
      <Button type="submit" disabled={pending || picked.length === 0}>
        {t("submit")}
      </Button>
    </form>
  );
}

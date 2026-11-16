"use client";

import { useTranslations } from "next-intl";
import { useOptimistic, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { setAttendanceAction } from "@/modules/events/actions";

interface Attendee {
  userId: string;
  displayName: string;
  attended: boolean;
}

interface AttendanceListProps {
  eventId: string;
  attendees: Attendee[];
  /** Attendance can be confirmed only once the event has started. */
  canConfirm: boolean;
}

/** The organiser ticks who actually came; confirmed attendance earns points. */
export function AttendanceList({ eventId, attendees, canConfirm }: AttendanceListProps) {
  const t = useTranslations("events.attendance");
  const [error, setError] = useState("");
  const [, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(
    attendees,
    (current, change: { userId: string; attended: boolean }) =>
      current.map((person) =>
        person.userId === change.userId
          ? { ...person, attended: change.attended }
          : person,
      ),
  );

  if (attendees.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("none")}</p>;
  }

  const toggle = (userId: string, attended: boolean) =>
    startTransition(async () => {
      setError("");
      setShown({ userId, attended });
      const result = await setAttendanceAction(eventId, userId, attended);
      if (!result.ok) setError(result.error);
    });

  const confirmed = shown.filter((person) => person.attended).length;

  return (
    <div className="space-y-3">
      {!canConfirm ? (
        <p className="text-muted-foreground text-xs">{t("notYet")}</p>
      ) : (
        <p className="text-muted-foreground text-xs">
          {t("summary", { confirmed, total: shown.length })}
        </p>
      )}
      <ul className="space-y-2" aria-label={t("label")}>
        {shown.map((person) => (
          <li key={person.userId}>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="accent-primary size-4"
                checked={person.attended}
                disabled={!canConfirm}
                onChange={(event) => toggle(person.userId, event.target.checked)}
              />
              {person.displayName}
            </label>
          </li>
        ))}
      </ul>
      {error ? <Alert variant="danger">{error}</Alert> : null}
    </div>
  );
}

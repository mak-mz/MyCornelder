"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  type MentionCandidate,
  searchMentionCandidatesAction,
} from "@/modules/pulse/actions";
import { type MentionPick, toStoredBody } from "@/modules/pulse/mentions";

const TRIGGER = /(?:^|\s)@([\p{L}][\p{L}' .-]{1,29})$/u;
const DEBOUNCE_MS = 250;

interface MentionTextareaProps {
  /**
   * Form field name of the text as typed ("@Name"); the picked colleagues go
   * in `<name>Mentions` and the server turns both into mention tokens. The
   * text is a real form field, so nothing typed before hydration is lost.
   */
  name: string;
  label: string;
  placeholder?: string;
  maxLength: number;
  rows?: number;
  defaultText?: string;
  defaultPicks?: MentionPick[];
  autoFocus?: boolean;
  onBodyChange?: (body: string) => void;
}

/**
 * Plain textarea with an "@" colleague picker. People are shown as "@Name"
 * while typing; `onBodyChange` reports the stored form with mention tokens.
 */
export function MentionTextarea({
  name,
  label,
  placeholder,
  maxLength,
  rows = 3,
  defaultText = "",
  defaultPicks = [],
  autoFocus,
  onBodyChange,
}: MentionTextareaProps) {
  const t = useTranslations("pulse.mentions");
  const listId = useId();
  const textareaId = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(defaultText);
  const [picks, setPicks] = useState<MentionPick[]>(defaultPicks);
  const [query, setQuery] = useState<string | null>(null);
  const [options, setOptions] = useState<MentionCandidate[]>([]);
  const [active, setActive] = useState(0);

  const searching = query !== null && query.trim().length >= 2;

  useEffect(() => {
    if (query === null || !searching) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void searchMentionCandidatesAction(query).then((found) => {
        if (!cancelled) {
          setOptions(found);
          setActive(0);
        }
      });
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, searching]);

  const body = toStoredBody(text, picks);
  useEffect(() => onBodyChange?.(body), [body, onBodyChange]);

  const updateQuery = (value: string, caret: number) => {
    const match = TRIGGER.exec(value.slice(0, caret));
    setQuery(match ? match[1] : null);
  };

  const choose = (person: MentionCandidate) => {
    const element = ref.current;
    if (!element || query === null) return;
    // The field is uncontrolled (see below), so edit the DOM value directly.
    const current = element.value;
    const caret = element.selectionStart;
    const start = caret - query.length - 1;
    const inserted = `@${person.displayName} `;
    const next = (current.slice(0, start) + inserted + current.slice(caret)).slice(
      0,
      maxLength,
    );
    element.value = next;
    setText(next);
    setPicks((current) =>
      current.some((pick) => pick.userId === person.userId)
        ? current
        : [...current, { userId: person.userId, name: person.displayName }],
    );
    setQuery(null);
    setOptions([]);
    requestAnimationFrame(() => {
      const position = start + inserted.length;
      element.focus();
      element.setSelectionRange(position, position);
    });
  };

  const open = searching && options.length > 0;

  return (
    <div className="relative">
      <label htmlFor={textareaId} className="sr-only">
        {label}
      </label>
      <Textarea
        ref={ref}
        id={textareaId}
        name={name}
        // Uncontrolled on purpose: text typed before hydration (slow mobile
        // connections) stays in the field and is what the form submits.
        defaultValue={defaultText}
        rows={rows}
        maxLength={maxLength}
        placeholder={placeholder}
        autoFocus={autoFocus}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        className="min-h-0 resize-y"
        onChange={(event) => {
          setText(event.target.value);
          updateQuery(event.target.value, event.target.selectionStart);
        }}
        onKeyDown={(event) => {
          if (!open) return;
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((index) => (index + 1) % options.length);
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((index) => (index - 1 + options.length) % options.length);
          } else if (event.key === "Enter" || event.key === "Tab") {
            event.preventDefault();
            choose(options[active]);
          } else if (event.key === "Escape") {
            setQuery(null);
          }
        }}
        onBlur={() => setTimeout(() => setQuery(null), 150)}
      />
      <input
        type="hidden"
        name={`${name}Mentions`}
        value={JSON.stringify(picks.filter((pick) => text.includes(`@${pick.name}`)))}
      />
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={t("label")}
          className="border-border bg-surface absolute z-20 mt-1 w-full max-w-sm overflow-hidden rounded-md border shadow-md"
        >
          {options.map((person, index) => (
            <li
              key={person.userId}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              className={cn(
                "flex cursor-pointer items-center gap-2 px-3 py-2 text-sm",
                index === active ? "bg-surface-muted" : "",
              )}
              onMouseDown={(event) => {
                event.preventDefault();
                choose(person);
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
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

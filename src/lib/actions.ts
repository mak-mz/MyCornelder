import type { ZodError } from "zod";

/** Uniform result envelope returned by every server action. */
export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export function success<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function failure<T = undefined>(
  error: string,
  fieldErrors?: Record<string, string[]>,
): ActionResult<T> {
  return { ok: false, error, fieldErrors };
}

/** Flattens a Zod error into `{ field: [messages] }` for form display. */
export function zodFieldErrors(error: ZodError): Record<string, string[]> {
  return error.issues.reduce<Record<string, string[]>>((acc, issue) => {
    const key = issue.path.join(".") || "_root";
    return { ...acc, [key]: [...(acc[key] ?? []), issue.message] };
  }, {});
}

/** Converts FormData into a plain object; repeated keys become arrays. */
export function formDataToObject(formData: FormData): Record<string, unknown> {
  return [...formData.entries()].reduce<Record<string, unknown>>((acc, [key, value]) => {
    if (!(key in acc)) return { ...acc, [key]: value };
    const existing = acc[key];
    return {
      ...acc,
      [key]: Array.isArray(existing) ? [...existing, value] : [existing, value],
    };
  }, {});
}

/** True for the error `redirect()` throws, which an action must let through. */
export function isRedirect(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    String(error.digest).startsWith("NEXT_REDIRECT")
  );
}

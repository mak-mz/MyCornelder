"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  type ActionResult,
  failure,
  formDataToObject,
  success,
  zodFieldErrors,
} from "@/lib/actions";
import { requirePermission, requireUser } from "@/lib/auth/principal";
import { logger } from "@/lib/logger";
import { ForbiddenError } from "@/modules/authorization/policy";
import {
  attendanceSchema,
  eventSchema,
  eventStatusSchema,
  galleryAddSchema,
  rsvpSchema,
} from "./schemas";
import {
  EventFullError,
  EventNotStartedError,
  GalleryFullError,
  addGalleryPhotos,
  createEvent,
  removeGalleryPhoto,
  setAttendance,
  setEventStatus,
  setRsvp,
  softDeleteEvent,
  updateEvent,
} from "./service";

function revalidateEvents(slug?: string, eventId?: string): void {
  revalidatePath("/");
  revalidatePath("/events");
  revalidatePath("/events/manage");
  if (slug) revalidatePath(`/events/${slug}`);
  if (eventId) revalidatePath(`/events/manage/${eventId}`);
}

function isRedirect(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
  );
}

async function handleError(error: unknown, context: string): Promise<ActionResult> {
  const t = await getTranslations("events.errors");
  if (error instanceof ForbiddenError) return failure(t("forbidden"));
  if (error instanceof EventFullError) return failure(t("full"));
  if (error instanceof GalleryFullError) return failure(t("galleryFull"));
  if (error instanceof EventNotStartedError) return failure(t("notStarted"));
  logger.error(context, error);
  return failure(t("generic"));
}

async function translateFieldErrors(
  fieldErrors: Record<string, string[]>,
): Promise<Record<string, string[]>> {
  const t = await getTranslations("events.errors");
  return Object.fromEntries(
    Object.entries(fieldErrors).map(([key, messages]) => [
      key,
      messages.map((message) =>
        message === "ends_before_starts" ? t("endsBeforeStarts") : message,
      ),
    ]),
  );
}

export async function saveEventAction(
  _previous: ActionResult<{ id: string }>,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const raw = formDataToObject(formData);
  const parsed = eventSchema.safeParse(raw);
  if (!parsed.success) {
    const t = await getTranslations("events.errors");
    return failure(
      t("invalid"),
      await translateFieldErrors(zodFieldErrors(parsed.error)),
    );
  }
  const eventId = typeof raw.eventId === "string" && raw.eventId ? raw.eventId : null;
  try {
    if (eventId) {
      await updateEvent(user.principal, eventId, parsed.data);
      revalidateEvents(undefined, eventId);
      return success({ id: eventId });
    }
    const id = await createEvent(user.principal, parsed.data);
    revalidateEvents();
    redirect(`/events/manage/${id}`);
  } catch (error: unknown) {
    if (isRedirect(error)) throw error;
    return handleError(error, "events.save_failed") as Promise<
      ActionResult<{ id: string }>
    >;
  }
}

export async function changeEventStatusAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = eventStatusSchema.safeParse(formDataToObject(formData));
  if (!parsed.success)
    return failure((await getTranslations("events.errors"))("invalid"));
  try {
    await setEventStatus(user.principal, parsed.data.eventId, parsed.data.status);
    revalidateEvents(undefined, parsed.data.eventId);
    return success(undefined);
  } catch (error: unknown) {
    return handleError(error, "events.status_failed");
  }
}

/** Plain-form variant for server-rendered status buttons (errors are logged). */
export async function setEventStatusFormAction(formData: FormData): Promise<void> {
  const result = await changeEventStatusAction({ ok: false, error: "" }, formData);
  if (!result.ok) logger.warn("events.status_rejected", { error: result.error });
}

export async function rsvpAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("events:rsvp");
  const parsed = rsvpSchema.safeParse(formDataToObject(formData));
  if (!parsed.success)
    return failure((await getTranslations("events.errors"))("invalid"));
  try {
    await setRsvp(
      user.principal,
      parsed.data.eventId,
      parsed.data.status,
      parsed.data.note ?? null,
    );
    revalidateEvents();
    return success(undefined);
  } catch (error: unknown) {
    return handleError(error, "events.rsvp_failed");
  }
}

export async function deleteEventAction(eventId: string): Promise<void> {
  const user = await requireUser();
  try {
    await softDeleteEvent(user.principal, eventId);
    revalidateEvents();
  } catch (error: unknown) {
    logger.error("events.delete_failed", error, { eventId });
  }
  redirect("/events/manage");
}

export async function addGalleryPhotosAction(
  eventId: string,
  assetIds: string[],
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = galleryAddSchema.safeParse({ eventId, assetIds });
  if (!parsed.success)
    return failure((await getTranslations("events.errors"))("invalid"));
  try {
    await addGalleryPhotos(user.principal, parsed.data.eventId, parsed.data.assetIds);
    revalidateEvents(undefined, parsed.data.eventId);
    revalidatePath("/events/[slug]", "page");
    return success(undefined);
  } catch (error: unknown) {
    return handleError(error, "events.gallery_add_failed");
  }
}

export async function removeGalleryPhotoAction(
  eventId: string,
  assetId: string,
): Promise<ActionResult> {
  const user = await requireUser();
  try {
    await removeGalleryPhoto(user.principal, eventId, assetId);
    revalidateEvents(undefined, eventId);
    revalidatePath("/events/[slug]", "page");
    return success(undefined);
  } catch (error: unknown) {
    return handleError(error, "events.gallery_remove_failed");
  }
}

export async function setAttendanceAction(
  eventId: string,
  userId: string,
  attended: boolean,
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = attendanceSchema.safeParse({ eventId, userId, attended });
  if (!parsed.success)
    return failure((await getTranslations("events.errors"))("invalid"));
  try {
    await setAttendance(
      user.principal,
      parsed.data.eventId,
      parsed.data.userId,
      parsed.data.attended,
    );
    revalidateEvents(undefined, parsed.data.eventId);
    return success(undefined);
  } catch (error: unknown) {
    return handleError(error, "events.attendance_failed");
  }
}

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
import { requirePermission } from "@/lib/auth/principal";
import { logger } from "@/lib/logger";
import { StorageNotConfiguredError } from "@/lib/storage";
import { ForbiddenError } from "@/modules/authorization/policy";
import { createDocumentSchema, documentMetaSchema, newVersionSchema } from "./schemas";
import {
  acknowledgeDocument,
  addDocumentVersion,
  createDocument,
  setDocumentArchived,
  updateDocumentMeta,
} from "./service";

function revalidateDocuments(slug?: string): void {
  revalidatePath("/");
  revalidatePath("/documents");
  if (slug) {
    revalidatePath(`/documents/${slug}`);
    revalidatePath(`/documents/${slug}/edit`);
  }
}

async function handleError(error: unknown, context: string): Promise<ActionResult> {
  const t = await getTranslations("documents.errors");
  if (error instanceof ForbiddenError) return failure(t("forbidden"));
  if (error instanceof StorageNotConfiguredError)
    return failure(t("storageNotConfigured"));
  logger.error(context, error);
  return failure(t("generic"));
}

function isRedirect(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
  );
}

async function translateFileErrors(
  fieldErrors: Record<string, string[]>,
): Promise<Record<string, string[]>> {
  const t = await getTranslations("documents.errors");
  const map: Record<string, string> = {
    file_required: t("fileRequired"),
    file_too_large: t("fileTooLarge"),
    file_type: t("fileType"),
  };
  return Object.fromEntries(
    Object.entries(fieldErrors).map(([key, messages]) => [
      key,
      messages.map((message) => map[message] ?? message),
    ]),
  );
}

export async function createDocumentAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("documents:upload");
  const parsed = createDocumentSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    const t = await getTranslations("documents.errors");
    return failure(t("invalid"), await translateFileErrors(zodFieldErrors(parsed.error)));
  }
  const { file, ...meta } = parsed.data;
  try {
    await createDocument(user.principal, meta, file);
    revalidateDocuments();
  } catch (error: unknown) {
    if (isRedirect(error)) throw error;
    return handleError(error, "documents.create_failed");
  }
  redirect("/documents");
}

export async function updateDocumentAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("documents:manage");
  const raw = formDataToObject(formData);
  const parsed = documentMetaSchema.safeParse(raw);
  const documentId = typeof raw.documentId === "string" ? raw.documentId : "";
  if (!parsed.success || !documentId) {
    const t = await getTranslations("documents.errors");
    return failure(
      t("invalid"),
      parsed.success ? undefined : zodFieldErrors(parsed.error),
    );
  }
  try {
    const slug = await updateDocumentMeta(user.principal, documentId, parsed.data);
    revalidateDocuments(slug);
    return success(undefined);
  } catch (error: unknown) {
    return handleError(error, "documents.update_failed");
  }
}

export async function addVersionAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("documents:upload");
  const parsed = newVersionSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    const t = await getTranslations("documents.errors");
    return failure(t("invalid"), await translateFileErrors(zodFieldErrors(parsed.error)));
  }
  try {
    await addDocumentVersion(
      user.principal,
      parsed.data.documentId,
      parsed.data.file,
      parsed.data.changeNote,
    );
    revalidateDocuments();
    return success(undefined);
  } catch (error: unknown) {
    return handleError(error, "documents.version_failed");
  }
}

export async function setArchivedAction(
  documentId: string,
  archived: boolean,
): Promise<void> {
  const user = await requirePermission("documents:manage");
  try {
    await setDocumentArchived(user.principal, documentId, archived);
    revalidateDocuments();
  } catch (error: unknown) {
    logger.error("documents.archive_failed", error, { documentId });
  }
  redirect("/documents");
}

export async function acknowledgeAction(
  documentId: string,
  slug: string,
): Promise<ActionResult> {
  const user = await requirePermission("documents:view");
  try {
    await acknowledgeDocument(user.principal, documentId);
    revalidateDocuments(slug);
    return success(undefined);
  } catch (error: unknown) {
    return handleError(error, "documents.acknowledge_failed");
  }
}

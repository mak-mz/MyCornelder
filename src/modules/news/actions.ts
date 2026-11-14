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
import { canAccessEditorial } from "./access";
import { articleSchema, statusChangeSchema } from "./schemas";
import {
  changeArticleStatus,
  confirmArticleRead,
  createArticle,
  softDeleteArticle,
  updateArticle,
} from "./service";

function revalidateNews(slug?: string, articleId?: string): void {
  revalidatePath("/");
  revalidatePath("/news");
  revalidatePath("/news/manage");
  if (slug) revalidatePath(`/news/${slug}`);
  if (articleId) revalidatePath(`/news/manage/${articleId}`);
}

async function handleError(error: unknown, context: string): Promise<ActionResult> {
  const t = await getTranslations("news.errors");
  if (error instanceof ForbiddenError) return failure(t("forbidden"));
  logger.error(context, error);
  return failure(t("generic"));
}

export async function saveArticleAction(
  _previous: ActionResult<{ id: string }>,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  if (!canAccessEditorial(user.principal))
    return failure((await getTranslations("news.errors"))("forbidden"));

  const raw = formDataToObject(formData);
  const parsed = articleSchema.safeParse(raw);
  if (!parsed.success) {
    const t = await getTranslations("news.errors");
    return failure(t("invalid"), zodFieldErrors(parsed.error));
  }

  const articleId =
    typeof raw.articleId === "string" && raw.articleId ? raw.articleId : null;
  try {
    if (articleId) {
      await updateArticle(user.principal, articleId, parsed.data);
      revalidateNews(undefined, articleId);
      return success({ id: articleId });
    }
    const id = await createArticle(user.principal, parsed.data);
    revalidateNews();
    redirect(`/news/manage/${id}`);
  } catch (error: unknown) {
    if (isRedirect(error)) throw error;
    return handleError(error, "news.save_failed") as Promise<
      ActionResult<{ id: string }>
    >;
  }
}

export async function changeStatusAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = statusChangeSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    const t = await getTranslations("news.errors");
    return failure(t("invalid"), zodFieldErrors(parsed.error));
  }
  try {
    await changeArticleStatus(
      user.principal,
      parsed.data.articleId,
      parsed.data.status,
      parsed.data.scheduledFor,
    );
    revalidateNews(undefined, parsed.data.articleId);
    return success(undefined);
  } catch (error: unknown) {
    if (error instanceof Error && error.message.startsWith("Scheduled date")) {
      const t = await getTranslations("news.errors");
      return failure(t("scheduleInFuture"));
    }
    return handleError(error, "news.status_failed");
  }
}

export async function confirmReadAction(
  articleId: string,
  slug: string,
): Promise<ActionResult> {
  const user = await requirePermission("news:view");
  try {
    await confirmArticleRead(user.principal, articleId);
    revalidateNews(slug);
    return success(undefined);
  } catch (error: unknown) {
    return handleError(error, "news.confirm_failed");
  }
}

export async function deleteArticleAction(articleId: string): Promise<void> {
  const user = await requireUser();
  try {
    await softDeleteArticle(user.principal, articleId);
    revalidateNews();
  } catch (error: unknown) {
    const result = await handleError(error, "news.delete_failed");
    redirect(
      `/news/manage/${articleId}?error=${encodeURIComponent(result.ok ? "" : result.error)}`,
    );
  }
  redirect("/news/manage");
}

function isRedirect(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
  );
}

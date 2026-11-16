"use server";

import { revalidatePath } from "next/cache";
import {
  type ActionResult,
  failure,
  formDataToObject,
  success,
  zodFieldErrors,
} from "@/lib/actions";
import { requirePermission } from "@/lib/auth/principal";
import { db } from "@/lib/db";
import { profilePhotoUrl } from "@/lib/photos";
import { invalidInput, pulseErrorMessage } from "./action-errors";
import { nameMatches, parseMentionPicks, toStoredBody } from "./mentions";
import {
  addComment,
  deleteComment,
  editComment,
  reportContent,
  setReaction,
} from "./interactions-service";
import { createPost, deletePost, editPost, setPostPinned } from "./posts-service";
import {
  commentSchema,
  editPostSchema,
  postSchema,
  reactionSchema,
  reportSchema,
} from "./schemas";

/** Browser entry points of CdM Pulse; every rule is enforced in the services. */

/**
 * The form sends the text as typed ("@Name") plus the picked colleagues;
 * here it becomes the stored body with mention tokens.
 */
function formWithStoredBody(formData: FormData): Record<string, unknown> {
  const raw = formDataToObject(formData);
  const text = typeof raw.body === "string" ? raw.body : "";
  const { bodyMentions: mentions, ...rest } = raw;
  return { ...rest, body: toStoredBody(text, parseMentionPicks(mentions)) };
}

function refresh(postId?: string): void {
  revalidatePath("/pulse", "layout");
  if (postId) revalidatePath(`/pulse/posts/${postId}`);
}

export async function createPostAction(
  _previous: ActionResult<{ id: string }>,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const user = await requirePermission("pulse:post");
  const parsed = postSchema.safeParse(formWithStoredBody(formData));
  if (!parsed.success) return invalidInput(zodFieldErrors(parsed.error));
  try {
    const post = await createPost(user.principal, parsed.data);
    refresh();
    return success(post);
  } catch (error: unknown) {
    return failure(await pulseErrorMessage(error, "pulse.post.create_failed"));
  }
}

export async function editPostAction(
  postId: string,
  body: string,
): Promise<ActionResult> {
  const user = await requirePermission("pulse:post");
  const parsed = editPostSchema.safeParse({ postId, body });
  if (!parsed.success) return invalidInput(zodFieldErrors(parsed.error));
  try {
    await editPost(user.principal, parsed.data);
    refresh(postId);
    return success(undefined);
  } catch (error: unknown) {
    return failure(await pulseErrorMessage(error, "pulse.post.edit_failed"));
  }
}

export async function deletePostAction(postId: string): Promise<ActionResult> {
  const user = await requirePermission("pulse:view");
  try {
    await deletePost(user.principal, postId);
    refresh(postId);
    return success(undefined);
  } catch (error: unknown) {
    return failure(await pulseErrorMessage(error, "pulse.post.delete_failed"));
  }
}

export async function setPinnedAction(
  postId: string,
  pinned: boolean,
): Promise<ActionResult> {
  const user = await requirePermission("pulse:view");
  try {
    await setPostPinned(user.principal, postId, pinned);
    refresh(postId);
    return success(undefined);
  } catch (error: unknown) {
    return failure(await pulseErrorMessage(error, "pulse.post.pin_failed"));
  }
}

export async function addCommentAction(
  _previous: ActionResult<{ id: string }>,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const user = await requirePermission("pulse:post");
  const parsed = commentSchema.safeParse(formWithStoredBody(formData));
  if (!parsed.success) return invalidInput(zodFieldErrors(parsed.error));
  try {
    const comment = await addComment(user.principal, parsed.data);
    refresh(parsed.data.postId);
    return success(comment);
  } catch (error: unknown) {
    return failure(await pulseErrorMessage(error, "pulse.comment.create_failed"));
  }
}

export async function editCommentAction(
  commentId: string,
  body: string,
): Promise<ActionResult> {
  const user = await requirePermission("pulse:post");
  const parsed = commentSchema.pick({ body: true }).safeParse({ body });
  if (!parsed.success) return invalidInput(zodFieldErrors(parsed.error));
  try {
    await editComment(user.principal, commentId, parsed.data.body);
    refresh();
    return success(undefined);
  } catch (error: unknown) {
    return failure(await pulseErrorMessage(error, "pulse.comment.edit_failed"));
  }
}

export async function deleteCommentAction(commentId: string): Promise<ActionResult> {
  const user = await requirePermission("pulse:view");
  try {
    await deleteComment(user.principal, commentId);
    refresh();
    return success(undefined);
  } catch (error: unknown) {
    return failure(await pulseErrorMessage(error, "pulse.comment.delete_failed"));
  }
}

export async function setReactionAction(
  postId: string,
  kind: string,
): Promise<ActionResult> {
  const user = await requirePermission("pulse:post");
  const parsed = reactionSchema.safeParse({ postId, kind });
  if (!parsed.success) return invalidInput();
  try {
    await setReaction(user.principal, parsed.data);
    refresh(postId);
    return success(undefined);
  } catch (error: unknown) {
    return failure(await pulseErrorMessage(error, "pulse.reaction_failed"));
  }
}

export async function reportAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("pulse:view");
  const parsed = reportSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return invalidInput(zodFieldErrors(parsed.error));
  try {
    await reportContent(user.principal, parsed.data);
    return success(undefined);
  } catch (error: unknown) {
    return failure(await pulseErrorMessage(error, "pulse.report_failed"));
  }
}

export interface MentionCandidate {
  userId: string;
  displayName: string;
  jobTitle: string | null;
  photoUrl: string | null;
}

const MENTION_QUERY_MIN = 2;
const MENTION_QUERY_MAX = 40;
const MENTION_RESULTS = 6;
const MENTION_SCAN_LIMIT = 5000;

/** Colleagues for the @mention picker (active employees only). */
export async function searchMentionCandidatesAction(
  query: string,
): Promise<MentionCandidate[]> {
  const user = await requirePermission("pulse:post");
  const q = query.trim().slice(0, MENTION_QUERY_MAX);
  if (q.length < MENTION_QUERY_MIN) return [];
  // Names are matched without accents ("luis" finds "Luísa"), which the
  // database cannot do without the unaccent extension; the active staff list
  // is small enough to filter here.
  const people = await db.employeeProfile.findMany({
    where: { userId: { not: user.id }, user: { status: "ACTIVE", deletedAt: null } },
    select: { userId: true, displayName: true, jobTitle: true, photoKey: true },
    orderBy: { displayName: "asc" },
    take: MENTION_SCAN_LIMIT,
  });
  const rows = people
    .filter((row) => nameMatches(row.displayName, q))
    .slice(0, MENTION_RESULTS);
  return rows.map((row) => ({
    userId: row.userId,
    displayName: row.displayName,
    jobTitle: row.jobTitle,
    photoUrl: profilePhotoUrl(row.userId, row.photoKey),
  }));
}

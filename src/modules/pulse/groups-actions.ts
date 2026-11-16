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
import { invalidInput, pulseErrorMessage } from "./action-errors";
import {
  archiveGroup,
  createGroup,
  inviteMembers,
  joinGroup,
  leaveGroup,
  removeMember,
  setMemberRole,
  updateGroup,
} from "./groups-service";
import { groupSchema, inviteSchema, memberRoleSchema } from "./schemas";

/** Community entry points; every rule is enforced again in the service. */

function refresh(): void {
  revalidatePath("/pulse", "layout");
}

export async function createGroupAction(
  _previous: ActionResult<{ slug: string }>,
  formData: FormData,
): Promise<ActionResult<{ slug: string }>> {
  const user = await requirePermission("pulse:groups_create");
  const parsed = groupSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return invalidInput(zodFieldErrors(parsed.error));
  try {
    const group = await createGroup(user.principal, parsed.data);
    refresh();
    return success(group);
  } catch (error: unknown) {
    return failure(await pulseErrorMessage(error, "pulse.group.create_failed"));
  }
}

export async function updateGroupAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("pulse:view");
  const groupId = String(formData.get("groupId") ?? "");
  const parsed = groupSchema.safeParse(formDataToObject(formData));
  if (!parsed.success || !groupId) {
    return invalidInput(parsed.success ? undefined : zodFieldErrors(parsed.error));
  }
  try {
    await updateGroup(user.principal, groupId, parsed.data);
    refresh();
    return success(undefined);
  } catch (error: unknown) {
    return failure(await pulseErrorMessage(error, "pulse.group.update_failed"));
  }
}

async function run(
  context: string,
  action: (
    principal: Awaited<ReturnType<typeof requirePermission>>["principal"],
  ) => Promise<unknown>,
): Promise<ActionResult> {
  const user = await requirePermission("pulse:view");
  try {
    await action(user.principal);
    refresh();
    return success(undefined);
  } catch (error: unknown) {
    return failure(await pulseErrorMessage(error, context));
  }
}

export async function joinGroupAction(groupId: string): Promise<ActionResult> {
  return run("pulse.group.join_failed", (principal) => joinGroup(principal, groupId));
}

export async function leaveGroupAction(groupId: string): Promise<ActionResult> {
  return run("pulse.group.leave_failed", (principal) => leaveGroup(principal, groupId));
}

export async function archiveGroupAction(groupId: string): Promise<ActionResult> {
  return run("pulse.group.archive_failed", (principal) =>
    archiveGroup(principal, groupId),
  );
}

export async function removeMemberAction(
  groupId: string,
  userId: string,
): Promise<ActionResult> {
  return run("pulse.group.remove_failed", (principal) =>
    removeMember(principal, groupId, userId),
  );
}

export async function setMemberRoleAction(
  groupId: string,
  userId: string,
  role: string,
): Promise<ActionResult> {
  const parsed = memberRoleSchema.safeParse({ groupId, userId, role });
  if (!parsed.success) return invalidInput();
  return run("pulse.group.role_failed", (principal) =>
    setMemberRole(principal, parsed.data),
  );
}

export async function inviteMembersAction(
  _previous: ActionResult<{ invited: number }>,
  formData: FormData,
): Promise<ActionResult<{ invited: number }>> {
  const user = await requirePermission("pulse:view");
  const parsed = inviteSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return invalidInput(zodFieldErrors(parsed.error));
  try {
    const invited = await inviteMembers(user.principal, parsed.data);
    refresh();
    return success({ invited });
  } catch (error: unknown) {
    return failure(await pulseErrorMessage(error, "pulse.group.invite_failed"));
  }
}

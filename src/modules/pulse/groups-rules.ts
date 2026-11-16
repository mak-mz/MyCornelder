/**
 * Who may do what in a CdM Pulse community. Pure rules (no database), used by
 * the pages to show the right buttons and by the service to enforce them.
 */

export type GroupVisibility = "PUBLIC" | "PRIVATE";
export type MemberRole = "ADMIN" | "MEMBER";
export type MemberStatus = "ACTIVE" | "INVITED" | "REQUESTED";

export interface GroupMembership {
  role: MemberRole;
  status: MemberStatus;
}

export interface GroupAbilities {
  /** Name, description and members list. */
  canView: boolean;
  /** Posts and comments. */
  canRead: boolean;
  canPost: boolean;
  canJoin: boolean;
  canRespondToInvite: boolean;
  canLeave: boolean;
  /** Edit, invite, change roles, remove members, archive. */
  canManage: boolean;
}

interface AbilityInput {
  visibility: GroupVisibility;
  archived: boolean;
  membership: GroupMembership | null;
  /** Holds pulse:groups_manage (communications, system administrators). */
  managesAllGroups: boolean;
  /** Holds pulse:post (may publish at all). */
  mayPost: boolean;
}

export function groupAbilities(input: AbilityInput): GroupAbilities {
  const { visibility, archived, membership, managesAllGroups, mayPost } = input;
  const active = membership?.status === "ACTIVE";
  const invited = membership?.status === "INVITED";
  const isPublic = visibility === "PUBLIC";
  const canRead = !archived && (isPublic || active || managesAllGroups);
  return {
    canView: !archived && (canRead || invited),
    canRead,
    canPost: canRead && mayPost && (active || managesAllGroups),
    // Private communities are invite-only: no join button, only invitations.
    canJoin: !archived && isPublic && !active && !invited,
    canRespondToInvite: !archived && invited,
    canLeave: active,
    canManage:
      !archived && ((active && membership?.role === "ADMIN") || managesAllGroups),
  };
}

/**
 * A community always keeps at least one administrator: the last one cannot
 * leave, be removed or be demoted.
 */
export function removesLastAdmin(
  activeAdminCount: number,
  target: GroupMembership | null,
): boolean {
  return target?.status === "ACTIVE" && target.role === "ADMIN" && activeAdminCount <= 1;
}

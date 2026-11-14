import { type Principal, can, canInDepartment } from "@/modules/authorization/policy";

export interface EventOwnership {
  organiserId: string;
  departmentId: string | null;
}

export function canAccessEventManagement(principal: Principal): boolean {
  return can(principal, "events:manage") || can(principal, "events:manage_department");
}

/** Company-wide managers, department-scoped managers for their department, or the organiser. */
export function canManageEvent(principal: Principal, event: EventOwnership): boolean {
  if (can(principal, "events:manage")) return true;
  if (
    event.departmentId &&
    canInDepartment(principal, "events:manage_department", event.departmentId)
  ) {
    return true;
  }
  return event.organiserId === principal.userId && canAccessEventManagement(principal);
}

/** Departments a scoped manager may create events for. `null` = unrestricted. */
export function manageableEventDepartmentIds(principal: Principal): string[] | null {
  if (can(principal, "events:manage")) return null;
  return principal.roles
    .filter(
      (role) =>
        role.permissions.includes("events:manage_department") && role.departmentId,
    )
    .map((role) => role.departmentId as string);
}

import type { Principal } from "@/modules/authorization/policy";
import { can } from "@/modules/authorization/policy";

/** The privacy flags an employee controls on their own profile. */
export interface ProfilePrivacy {
  userId: string;
  showBirthday: boolean;
  showMobilePhone: boolean;
  showHireDate: boolean;
}

export interface FieldVisibility {
  birthday: boolean;
  mobilePhone: boolean;
  hireDate: boolean;
}

/**
 * A field is visible when the owner allows it, when the viewer is the owner,
 * or when the viewer holds `directory:view_private_fields` (HR, admins).
 */
export function visibleFields(
  profile: ProfilePrivacy,
  viewer: Principal,
): FieldVisibility {
  const privileged =
    viewer.userId === profile.userId || can(viewer, "directory:view_private_fields");
  return {
    birthday: privileged || profile.showBirthday,
    mobilePhone: privileged || profile.showMobilePhone,
    hireDate: privileged || profile.showHireDate,
  };
}

import "server-only";
import { getBooleanSetting } from "@/modules/settings/service";

/** Administrator switch for anonymous submissions (default: allowed). */
export function isAnonymousFeedbackAllowed(): Promise<boolean> {
  return getBooleanSetting("feedback.allowAnonymous");
}

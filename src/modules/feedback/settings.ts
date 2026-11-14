import "server-only";
import { db } from "@/lib/db";

export const FEEDBACK_ALLOW_ANONYMOUS_KEY = "feedback.allowAnonymous";

/** Administrator switch for anonymous submissions (default: allowed). */
export async function isAnonymousFeedbackAllowed(): Promise<boolean> {
  const setting = await db.setting.findUnique({
    where: { key: FEEDBACK_ALLOW_ANONYMOUS_KEY },
  });
  return setting?.value === undefined || setting.value === null
    ? true
    : setting.value !== false;
}

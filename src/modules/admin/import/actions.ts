"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { type ActionResult, failure, success } from "@/lib/actions";
import { requirePermission } from "@/lib/auth/principal";
import { logger } from "@/lib/logger";
import { ForbiddenError } from "@/modules/authorization/policy";
import { type ImportMode, type ImportReport, runEmployeeImport } from "./service";
import { InvalidWorkbookError } from "./workbook";

/** Largest .xlsx accepted (2 000 rows is well under 1 MB); under Vercel's 4.5 MB limit. */
const MAX_IMPORT_BYTES = 4 * 1024 * 1024;

function readMode(value: FormDataEntryValue | null): ImportMode {
  return value === "apply" ? "apply" : "preview";
}

export async function importEmployeesAction(
  _previous: ActionResult<ImportReport>,
  formData: FormData,
): Promise<ActionResult<ImportReport>> {
  const admin = await requirePermission("employees:manage");
  const t = await getTranslations("admin.import.errors");

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return failure(t("missingFile"));
  if (!file.name.toLowerCase().endsWith(".xlsx")) return failure(t("notXlsx"));
  if (file.size > MAX_IMPORT_BYTES) return failure(t("tooLarge"));

  const mode = readMode(formData.get("mode"));
  try {
    const report = await runEmployeeImport(
      admin.principal,
      await file.arrayBuffer(),
      mode,
    );
    if (mode === "apply") {
      revalidatePath("/admin/users");
      revalidatePath("/directory");
    }
    return success(report);
  } catch (error: unknown) {
    if (error instanceof InvalidWorkbookError) return failure(t("unreadable"));
    if (error instanceof ForbiddenError) return failure(t("forbidden"));
    logger.error("admin.import_failed", error);
    return failure(t("generic"));
  }
}

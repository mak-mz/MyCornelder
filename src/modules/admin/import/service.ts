import "server-only";
import { writeAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { ForbiddenError, type Principal, can } from "@/modules/authorization/policy";
import { createUser } from "@/modules/admin/users/service";
import { type ImportColumnKey, type ImportRow, parseEmployeeSheet } from "./parse";
import { type ImportLookups, type PlannedRow, resolveImport } from "./resolve";
import { readWorksheetTable } from "./workbook";
import { isUniqueViolation } from "@/lib/db-errors";
import { scheduleWalletSyncFor } from "@/modules/cards/wallet/wallet-sync";

export type ImportMode = "preview" | "apply";

export type LineErrorCode = string;

export interface ImportLine {
  line: number;
  email: string;
  name: string;
  action: "create" | "update" | "error";
  errors: { field: ImportColumnKey; code: LineErrorCode }[];
  /** Only for accounts created by an applied import; shown once. */
  temporaryPassword?: string;
}

export type FileProblem = "missing_columns" | "too_many_rows" | "empty";

export interface ImportReport {
  mode: ImportMode;
  fileProblem: FileProblem | null;
  missingColumns: ImportColumnKey[];
  lines: ImportLine[];
  counts: { create: number; update: number; error: number };
}

function assertCanImport(principal: Principal): void {
  if (!can(principal, "employees:manage")) throw new ForbiddenError("employees:manage");
}

async function loadLookups(
  principal: Principal,
  emails: string[],
): Promise<ImportLookups> {
  const [departments, locations, roles, users] = await Promise.all([
    db.department.findMany({ select: { id: true, name: true, slug: true } }),
    db.location.findMany({ where: { isActive: true }, select: { id: true, name: true } }),
    db.role.findMany({ select: { key: true, name: true } }),
    db.user.findMany({
      where: { email: { in: emails } },
      select: { id: true, email: true, deletedAt: true },
    }),
  ]);
  return {
    departments,
    locations,
    roles,
    existingUsers: new Map(
      users.map((user) => [
        user.email,
        { id: user.id, deleted: user.deletedAt !== null },
      ]),
    ),
    canAssignRoles: can(principal, "admin:roles"),
  };
}

function fullName(row: ImportRow): string {
  return `${row.firstName} ${row.lastName}`.trim();
}

function toLine(planned: PlannedRow): ImportLine {
  return {
    line: planned.row.line,
    email: planned.row.email,
    name: fullName(planned.row),
    action: planned.action,
    errors: planned.errors,
  };
}

function countLines(lines: readonly ImportLine[]): ImportReport["counts"] {
  return {
    create: lines.filter((line) => line.action === "create").length,
    update: lines.filter((line) => line.action === "update").length,
    error: lines.filter((line) => line.action === "error").length,
  };
}

/** Fields an import may set; blank cells on an existing account keep the current value. */
function profileUpdate(planned: PlannedRow) {
  const { row } = planned;
  const optional = {
    employeeNo: row.employeeNo,
    jobTitle: row.jobTitle,
    departmentId: planned.departmentId,
    locationId: planned.locationId,
    phoneExt: row.phoneExt,
    mobilePhone: row.mobilePhone,
    birthDate: row.birthDate,
    hireDate: row.hireDate,
  };
  return {
    firstName: row.firstName,
    lastName: row.lastName,
    displayName: fullName(row),
    ...Object.fromEntries(Object.entries(optional).filter(([, value]) => value !== null)),
  };
}

async function applyCreate(
  principal: Principal,
  planned: PlannedRow,
): Promise<ImportLine> {
  const { row } = planned;
  const { id, temporaryPassword } = await createUser(principal, {
    email: row.email,
    firstName: row.firstName,
    lastName: row.lastName,
    jobTitle: row.jobTitle,
    employeeNo: row.employeeNo,
    departmentId: planned.departmentId,
    locationId: planned.locationId,
    managerId: null,
    phoneExt: row.phoneExt,
    birthDate: row.birthDate,
    hireDate: row.hireDate,
    roles: planned.roleKeys,
    managedDepartmentId: null,
  });
  if (row.mobilePhone) {
    await db.employeeProfile.update({
      where: { userId: id },
      data: { mobilePhone: row.mobilePhone },
    });
  }
  return { ...toLine(planned), temporaryPassword };
}

async function applyUpdate(
  principal: Principal,
  planned: PlannedRow,
): Promise<ImportLine> {
  const userId = planned.userId as string;
  await db.employeeProfile.update({ where: { userId }, data: profileUpdate(planned) });
  await writeAudit({
    actorId: principal.userId,
    action: "user.update",
    entityType: "User",
    entityId: userId,
    metadata: { source: "import", line: planned.row.line },
  });
  return toLine(planned);
}

async function applyRow(principal: Principal, planned: PlannedRow): Promise<ImportLine> {
  try {
    return planned.action === "create"
      ? await applyCreate(principal, planned)
      : await applyUpdate(principal, planned);
  } catch (error: unknown) {
    const code = isUniqueViolation(error) ? "duplicate_value" : "failed";
    if (code === "failed") logger.error("import.row_failed", error);
    return { ...toLine(planned), action: "error", errors: [{ field: "email", code }] };
  }
}

/** Second pass, once every account in the file exists. */
async function assignManagers(applied: readonly PlannedRow[]): Promise<void> {
  const withManager = applied.filter((planned) => planned.row.managerEmail);
  if (withManager.length === 0) return;
  const emails = [
    ...new Set(withManager.flatMap((p) => [p.row.email, p.row.managerEmail as string])),
  ];
  const users = await db.user.findMany({
    where: { email: { in: emails }, deletedAt: null },
    select: { id: true, email: true },
  });
  const idByEmail = new Map(users.map((user) => [user.email, user.id]));
  for (const planned of withManager) {
    const userId = idByEmail.get(planned.row.email);
    const managerId = idByEmail.get(planned.row.managerEmail as string);
    if (userId && managerId) {
      await db.employeeProfile.update({ where: { userId }, data: { managerId } });
    }
  }
}

/**
 * Reads an .xlsx file and either previews or applies it. Preview never writes.
 * Apply creates and updates the valid rows and skips rows with errors.
 */
export async function runEmployeeImport(
  principal: Principal,
  bytes: ArrayBuffer,
  mode: ImportMode,
): Promise<ImportReport> {
  assertCanImport(principal);
  const parsed = parseEmployeeSheet(await readWorksheetTable(bytes));
  const base = { mode, missingColumns: parsed.missingColumns, lines: [] as ImportLine[] };
  if (parsed.missingColumns.length > 0) {
    return { ...base, fileProblem: "missing_columns", counts: countLines([]) };
  }
  if (parsed.tooManyRows)
    return { ...base, fileProblem: "too_many_rows", counts: countLines([]) };
  if (parsed.rows.length === 0 && parsed.errors.length === 0) {
    return { ...base, fileProblem: "empty", counts: countLines([]) };
  }

  const emails = parsed.rows.flatMap((row) => [row.email, row.managerEmail ?? []].flat());
  const plan = resolveImport(parsed.rows, await loadLookups(principal, emails));
  const parseLines: ImportLine[] = parsed.errors.map((error) => ({
    line: error.line,
    email: "",
    name: "",
    action: "error",
    errors: [{ field: error.field, code: error.code }],
  }));

  const valid = plan.filter((planned) => planned.action !== "error");
  const planLines =
    mode === "preview"
      ? plan.map(toLine)
      : [
          ...plan.filter((planned) => planned.action === "error").map(toLine),
          ...(await applySequentially(principal, valid)),
        ];
  if (mode === "apply") await finishApply(principal, valid, planLines);

  const lines = [...parseLines, ...planLines].sort((a, b) => a.line - b.line);
  return { ...base, fileProblem: null, lines, counts: countLines(lines) };
}

/** After the rows: managers, the updated people's wallet passes, the audit entry. */
async function finishApply(
  principal: Principal,
  applied: readonly PlannedRow[],
  lines: readonly ImportLine[],
): Promise<void> {
  await assignManagers(applied);
  // New accounts have no card yet; updated people's passes show the changes.
  await scheduleWalletSyncFor({
    emails: lines.filter((line) => line.action === "update").map((line) => line.email),
  });
  await writeAudit({
    actorId: principal.userId,
    action: "user.import",
    entityType: "User",
    metadata: countLines(lines),
  });
}

/** One row at a time: password hashing is CPU-heavy and order keeps reports stable. */
async function applySequentially(
  principal: Principal,
  rows: readonly PlannedRow[],
): Promise<ImportLine[]> {
  const lines: ImportLine[] = [];
  for (const planned of rows) lines.push(await applyRow(principal, planned));
  return lines;
}

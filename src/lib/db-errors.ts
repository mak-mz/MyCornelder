/** Prisma's error code for a unique-constraint violation. */
const UNIQUE_VIOLATION = "P2002";
/** Prisma's error code for a write naming a row that does not exist. */
const FOREIGN_KEY_VIOLATION = "P2003";

function hasCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" && error !== null && "code" in error && error.code === code
  );
}

/** True when a database write failed because a unique value already exists. */
export function isUniqueViolation(error: unknown): boolean {
  return hasCode(error, UNIQUE_VIOLATION);
}

/** True when a database write failed because a referenced row does not exist. */
export function isForeignKeyViolation(error: unknown): boolean {
  return hasCode(error, FOREIGN_KEY_VIOLATION);
}

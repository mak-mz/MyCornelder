/** Prisma's error code for a unique-constraint violation. */
const UNIQUE_VIOLATION = "P2002";

/** True when a database write failed because a unique value already exists. */
export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === UNIQUE_VIOLATION
  );
}

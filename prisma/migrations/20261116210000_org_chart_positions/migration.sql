-- The managing director and the deputy executive director are positions held
-- by people, not departments. Departments that hung below them move to the
-- top level and record which position they report to; the holders live in
-- the "orgChart.positions" setting.
CREATE TYPE "OrgPosition" AS ENUM ('MANAGING_DIRECTOR', 'DEPUTY_DIRECTOR');

ALTER TABLE "Department" ADD COLUMN "reportsTo" "OrgPosition";

UPDATE "Department" AS d
SET "reportsTo" = 'DEPUTY_DIRECTOR', "parentId" = NULL
FROM "Department" AS p
WHERE d."parentId" = p."id" AND p."kind" = 'EXECUTIVE';

UPDATE "Department" AS d
SET "reportsTo" = 'MANAGING_DIRECTOR', "parentId" = NULL
FROM "Department" AS p
WHERE d."parentId" = p."id" AND p."kind" = 'BOARD';

-- Remove the two position "departments" (members keep their accounts; their
-- department becomes empty), with their stored translations.
DELETE FROM "ContentTranslation"
WHERE "entityType" = 'department'
  AND "entityId" IN (SELECT "id" FROM "Department" WHERE "kind" IN ('BOARD', 'EXECUTIVE'));

DELETE FROM "Department" WHERE "kind" IN ('BOARD', 'EXECUTIVE');

-- Only directions and units remain.
ALTER TYPE "DepartmentKind" RENAME TO "DepartmentKind_old";
CREATE TYPE "DepartmentKind" AS ENUM ('DIRECTION', 'UNIT');
ALTER TABLE "Department"
  ALTER COLUMN "kind" DROP DEFAULT,
  ALTER COLUMN "kind" TYPE "DepartmentKind" USING ("kind"::text::"DepartmentKind"),
  ALTER COLUMN "kind" SET DEFAULT 'UNIT';
DROP TYPE "DepartmentKind_old";

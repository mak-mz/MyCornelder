-- Org chart position of a department: its box type and whether it sits
-- beside its parent (support unit) rather than below it.
CREATE TYPE "DepartmentKind" AS ENUM ('BOARD', 'EXECUTIVE', 'DIRECTION', 'UNIT');

ALTER TABLE "Department"
  ADD COLUMN "kind" "DepartmentKind" NOT NULL DEFAULT 'UNIT',
  ADD COLUMN "isStaff" BOOLEAN NOT NULL DEFAULT false;

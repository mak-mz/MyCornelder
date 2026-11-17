-- CreateTable
CREATE TABLE "MealMenu" (
    "id" TEXT NOT NULL,
    "weekStart" DATE NOT NULL,
    "weekEnd" DATE NOT NULL,
    "notes" TEXT,
    "menu" JSONB,
    "mediaId" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MealMenu_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MealMenu_weekStart_weekEnd_idx" ON "MealMenu"("weekStart", "weekEnd");

-- CreateIndex
CREATE INDEX "MealMenu_mediaId_idx" ON "MealMenu"("mediaId");

-- AddForeignKey
ALTER TABLE "MealMenu" ADD CONSTRAINT "MealMenu_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Permission to publish the canteen's weekly menu.
INSERT INTO "Permission" ("id", "key", "description") VALUES
  ('perm_menu_manage', 'menu:manage', 'Publish the canteen''s weekly menu')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "Role" r
JOIN "Permission" p ON p."key" = 'menu:manage'
WHERE r."key" IN ('hr_team', 'communications_team', 'system_admin')
ON CONFLICT DO NOTHING;

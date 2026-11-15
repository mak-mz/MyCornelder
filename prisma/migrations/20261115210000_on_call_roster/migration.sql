
-- CreateTable
CREATE TABLE "OnCallRoster" (
    "id" TEXT NOT NULL,
    "weekStart" DATE NOT NULL,
    "weekEnd" DATE NOT NULL,
    "notes" TEXT,
    "mediaId" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OnCallRoster_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OnCallRoster_weekStart_weekEnd_idx" ON "OnCallRoster"("weekStart", "weekEnd");

-- CreateIndex
CREATE INDEX "OnCallRoster_mediaId_idx" ON "OnCallRoster"("mediaId");

-- AddForeignKey
ALTER TABLE "OnCallRoster" ADD CONSTRAINT "OnCallRoster_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Permission to publish the on-call table and edit the emergency contacts.
INSERT INTO "Permission" ("id", "key", "description") VALUES
  ('perm_oncall_manage', 'oncall:manage', 'Publish the weekly on-call table and emergency contacts')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "Role" r
JOIN "Permission" p ON p."key" = 'oncall:manage'
WHERE r."key" IN ('communications_team', 'system_admin')
ON CONFLICT DO NOTHING;

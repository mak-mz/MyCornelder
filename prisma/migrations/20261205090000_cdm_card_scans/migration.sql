-- CdM Cards phase 9: scan analytics.

-- For the purge of scans older than 24 months.
CREATE INDEX "CardScan_createdAt_idx" ON "CardScan"("createdAt");

-- Communications, who own the cards' design, see the scan counts too
-- (fresh databases get this from prisma/seed.ts).
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "Role" r
JOIN "Permission" p ON p."key" = 'cards:view_analytics'
WHERE r."key" IN ('communications_team')
ON CONFLICT DO NOTHING;

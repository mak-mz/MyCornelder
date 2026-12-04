-- CreateEnum
CREATE TYPE "CardStatus" AS ENUM ('DRAFT', 'ACTIVE', 'SUSPENDED', 'REVOKED');

-- CreateEnum
CREATE TYPE "CardScanSource" AS ENUM ('QR', 'NFC', 'LINK', 'WALLET');

-- CreateTable
CREATE TABLE "CardTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "departmentId" TEXT,
    "locationId" TEXT,
    "brand" JSONB NOT NULL,
    "fields" JSONB NOT NULL,
    "wallet" JSONB NOT NULL,
    "qr" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CardTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessCard" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "templateId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "status" "CardStatus" NOT NULL DEFAULT 'DRAFT',
    "publishConsentAt" TIMESTAMP(3),
    "overrides" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "appleSerial" TEXT NOT NULL,
    "googleObjectId" TEXT,
    "issuedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessCard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WalletRegistration" (
    "id" TEXT NOT NULL,
    "cardId" TEXT NOT NULL,
    "deviceLibraryId" TEXT NOT NULL,
    "pushToken" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WalletRegistration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CardScan" (
    "id" TEXT NOT NULL,
    "cardId" TEXT NOT NULL,
    "source" "CardScanSource" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CardScan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CardTemplate_departmentId_idx" ON "CardTemplate"("departmentId");

-- CreateIndex
CREATE INDEX "CardTemplate_locationId_idx" ON "CardTemplate"("locationId");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessCard_userId_key" ON "BusinessCard"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessCard_slug_key" ON "BusinessCard"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessCard_appleSerial_key" ON "BusinessCard"("appleSerial");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessCard_googleObjectId_key" ON "BusinessCard"("googleObjectId");

-- CreateIndex
CREATE INDEX "BusinessCard_templateId_idx" ON "BusinessCard"("templateId");

-- CreateIndex
CREATE INDEX "BusinessCard_status_idx" ON "BusinessCard"("status");

-- CreateIndex
CREATE INDEX "WalletRegistration_cardId_idx" ON "WalletRegistration"("cardId");

-- CreateIndex
CREATE UNIQUE INDEX "WalletRegistration_deviceLibraryId_cardId_key" ON "WalletRegistration"("deviceLibraryId", "cardId");

-- CreateIndex
CREATE INDEX "CardScan_cardId_createdAt_idx" ON "CardScan"("cardId", "createdAt");

-- AddForeignKey
ALTER TABLE "CardTemplate" ADD CONSTRAINT "CardTemplate_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardTemplate" ADD CONSTRAINT "CardTemplate_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessCard" ADD CONSTRAINT "BusinessCard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessCard" ADD CONSTRAINT "BusinessCard_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "CardTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessCard" ADD CONSTRAINT "BusinessCard_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletRegistration" ADD CONSTRAINT "WalletRegistration_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "BusinessCard"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardScan" ADD CONSTRAINT "CardScan_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "BusinessCard"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CdM Cards permissions (fresh databases get them from prisma/seed.ts).
INSERT INTO "Permission" ("id", "key", "description") VALUES
  ('perm_cards_view_own', 'cards:view_own', 'View own business card and download its passes and QR code'),
  ('perm_cards_edit_own', 'cards:edit_own', 'Edit the business card fields the template allows'),
  ('perm_cards_issue', 'cards:issue', 'Issue, suspend, revoke and reassign business cards'),
  ('perm_cards_manage_templates', 'cards:manage_templates', 'Design business card templates, wallet passes and QR codes'),
  ('perm_cards_view_analytics', 'cards:view_analytics', 'View business card scan statistics')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "Role" r
JOIN "Permission" p ON p."key" = 'cards:view_own'
WHERE r."key" IN ('employee', 'department_manager', 'hr_team', 'communications_team', 'document_manager', 'system_admin')
ON CONFLICT DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "Role" r
JOIN "Permission" p ON p."key" = 'cards:edit_own'
WHERE r."key" IN ('employee', 'department_manager', 'hr_team', 'communications_team', 'document_manager', 'system_admin')
ON CONFLICT DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "Role" r
JOIN "Permission" p ON p."key" = 'cards:issue'
WHERE r."key" IN ('hr_team', 'communications_team', 'system_admin')
ON CONFLICT DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "Role" r
JOIN "Permission" p ON p."key" = 'cards:manage_templates'
WHERE r."key" IN ('communications_team', 'system_admin')
ON CONFLICT DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "Role" r
JOIN "Permission" p ON p."key" = 'cards:view_analytics'
WHERE r."key" IN ('system_admin')
ON CONFLICT DO NOTHING;

-- Default template in Cornelder colours (must match DEFAULT_CARD_TEMPLATE; a test checks it).
INSERT INTO "CardTemplate" ("id", "name", "isDefault", "brand", "fields", "wallet", "qr", "updatedAt") VALUES (
  'cardtpl_default',
  'Cornelder (padrão)',
  true,
  '{"primaryColor":"#2E2E6F","accentColor":"#FF9012","textColor":"#1F140F","backgroundColor":"#FFFFFF","font":"dax","corner":"rounded"}'::jsonb,
  '[{"key":"displayName","source":"profile.displayName","type":"text","label":{"pt":"Nome","en":"Name"},"edit":"locked","required":true,"show":{"web":true,"vcard":true,"appleFront":true,"appleBack":false,"google":true}},{"key":"jobTitle","source":"profile.jobTitle","type":"text","label":{"pt":"Cargo","en":"Job title"},"edit":"locked","required":false,"show":{"web":true,"vcard":true,"appleFront":true,"appleBack":false,"google":true}},{"key":"department","source":"department.name","type":"text","label":{"pt":"Departamento","en":"Department"},"edit":"locked","required":false,"show":{"web":true,"vcard":true,"appleFront":false,"appleBack":true,"google":true}},{"key":"email","source":"user.email","type":"email","label":{"pt":"E-mail","en":"Email"},"edit":"locked","required":true,"show":{"web":true,"vcard":true,"appleFront":false,"appleBack":true,"google":true}},{"key":"mobilePhone","source":"profile.mobilePhone","type":"phone","label":{"pt":"Telemóvel","en":"Mobile"},"edit":"locked","required":false,"privacy":"showMobilePhone","show":{"web":true,"vcard":true,"appleFront":false,"appleBack":true,"google":true}},{"key":"phoneExt","source":"profile.phoneExt","type":"text","label":{"pt":"Extensão","en":"Extension"},"edit":"locked","required":false,"show":{"web":true,"vcard":true,"appleFront":false,"appleBack":true,"google":false}},{"key":"location","source":"location.name","type":"text","label":{"pt":"Local","en":"Location"},"edit":"locked","required":false,"show":{"web":true,"vcard":false,"appleFront":false,"appleBack":true,"google":true}},{"key":"linkedin","source":"custom","type":"url","label":{"pt":"LinkedIn","en":"LinkedIn"},"edit":"employee","required":false,"show":{"web":true,"vcard":true,"appleFront":false,"appleBack":true,"google":true}},{"key":"website","source":"custom","type":"url","label":{"pt":"Website","en":"Website"},"edit":"locked","required":false,"defaultValue":"https://www.cornelder.co.mz","show":{"web":true,"vcard":true,"appleFront":false,"appleBack":true,"google":true}}]'::jsonb,
  '{"apple":{"backgroundColor":"#2E2E6F","foregroundColor":"#FFFFFF","labelColor":"#FF9012"},"google":{"backgroundColor":"#2E2E6F","cardTitle":{"pt":"Cornelder de Moçambique","en":"Cornelder de Moçambique"}}}'::jsonb,
  '{"foregroundColor":"#2E2E6F","backgroundColor":"#FFFFFF","withLogo":true,"errorCorrection":"H","frameText":{"pt":"Guarde o meu contacto","en":"Save my contact"}}'::jsonb,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO NOTHING;

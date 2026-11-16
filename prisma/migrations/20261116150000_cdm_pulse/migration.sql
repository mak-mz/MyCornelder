-- CreateEnum
CREATE TYPE "PulsePostKind" AS ENUM ('POST', 'ANNOUNCEMENT', 'QUESTION', 'RECOGNITION');

-- CreateEnum
CREATE TYPE "PulseReportStatus" AS ENUM ('OPEN', 'RESOLVED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "PulseGroupVisibility" AS ENUM ('PUBLIC', 'PRIVATE');

-- CreateEnum
CREATE TYPE "PulseMemberRole" AS ENUM ('ADMIN', 'MEMBER');

-- CreateEnum
CREATE TYPE "PulseMemberStatus" AS ENUM ('ACTIVE', 'INVITED', 'REQUESTED');

-- CreateEnum
CREATE TYPE "PulseIdeaCategory" AS ENUM ('OPERATIONS', 'SAFETY', 'CUSTOMER', 'WELLBEING', 'ENVIRONMENT', 'TECHNOLOGY', 'GENERAL');

-- CreateEnum
CREATE TYPE "PulseIdeaStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'IN_PROGRESS', 'COMPLETED', 'NOT_APPROVED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'PULSE_COMMENT';
ALTER TYPE "NotificationType" ADD VALUE 'PULSE_REPLY';
ALTER TYPE "NotificationType" ADD VALUE 'PULSE_REACTION';
ALTER TYPE "NotificationType" ADD VALUE 'PULSE_MENTION';
ALTER TYPE "NotificationType" ADD VALUE 'PULSE_GROUP';
ALTER TYPE "NotificationType" ADD VALUE 'IDEA_STATUS';

-- AlterEnum
ALTER TYPE "PlayXpSource" ADD VALUE 'ACTIVITY';

-- AlterTable
ALTER TABLE "EmployeeProfile" ADD COLUMN     "interests" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "groupId" TEXT;

-- AlterTable
ALTER TABLE "EventAttachment" ADD COLUMN     "isGallery" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "EventRsvp" ADD COLUMN     "attendedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "RecognitionPost" ADD COLUMN     "categoryId" TEXT,
ADD COLUMN     "highlightedAt" TIMESTAMP(3),
ADD COLUMN     "isHighlighted" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "gamification_points" ADD COLUMN     "activityKey" TEXT;

-- CreateTable
CREATE TABLE "RecognitionCategory" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "icon" TEXT NOT NULL DEFAULT 'award',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RecognitionCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PulsePost" (
    "id" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "groupId" TEXT,
    "kind" "PulsePostKind" NOT NULL DEFAULT 'POST',
    "body" TEXT NOT NULL,
    "recognitionId" TEXT,
    "sharedFromId" TEXT,
    "isPinned" BOOLEAN NOT NULL DEFAULT false,
    "pinnedAt" TIMESTAMP(3),
    "editedAt" TIMESTAMP(3),
    "hiddenAt" TIMESTAMP(3),
    "hiddenById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "PulsePost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PulsePostMedia" (
    "postId" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PulsePostMedia_pkey" PRIMARY KEY ("postId","assetId")
);

-- CreateTable
CREATE TABLE "PulseComment" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "parentId" TEXT,
    "body" TEXT NOT NULL,
    "editedAt" TIMESTAMP(3),
    "hiddenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "PulseComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PulseReaction" (
    "postId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PulseReaction_pkey" PRIMARY KEY ("postId","userId")
);

-- CreateTable
CREATE TABLE "PulseMention" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "postId" TEXT,
    "commentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PulseMention_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PulseReport" (
    "id" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "postId" TEXT,
    "commentId" TEXT,
    "reason" TEXT NOT NULL,
    "details" TEXT,
    "status" "PulseReportStatus" NOT NULL DEFAULT 'OPEN',
    "resolvedById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "resolution" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PulseReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PulseGroup" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "visibility" "PulseGroupVisibility" NOT NULL DEFAULT 'PUBLIC',
    "coverId" TEXT,
    "departmentId" TEXT,
    "createdById" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PulseGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PulseGroupMember" (
    "groupId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "PulseMemberRole" NOT NULL DEFAULT 'MEMBER',
    "status" "PulseMemberStatus" NOT NULL DEFAULT 'ACTIVE',
    "invitedById" TEXT,
    "joinedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PulseGroupMember_pkey" PRIMARY KEY ("groupId","userId")
);

-- CreateTable
CREATE TABLE "PulseIdea" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" "PulseIdeaCategory" NOT NULL DEFAULT 'GENERAL',
    "status" "PulseIdeaStatus" NOT NULL DEFAULT 'SUBMITTED',
    "isAnonymous" BOOLEAN NOT NULL DEFAULT false,
    "authorId" TEXT,
    "response" TEXT,
    "respondedById" TEXT,
    "statusChangedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PulseIdea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PulseIdeaAttachment" (
    "ideaId" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,

    CONSTRAINT "PulseIdeaAttachment_pkey" PRIMARY KEY ("ideaId","assetId")
);

-- CreateIndex
CREATE UNIQUE INDEX "RecognitionCategory_slug_key" ON "RecognitionCategory"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "PulsePost_recognitionId_key" ON "PulsePost"("recognitionId");

-- CreateIndex
CREATE INDEX "PulsePost_deletedAt_createdAt_idx" ON "PulsePost"("deletedAt", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "PulsePost_groupId_createdAt_idx" ON "PulsePost"("groupId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "PulsePost_authorId_createdAt_idx" ON "PulsePost"("authorId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "PulsePost_isPinned_pinnedAt_idx" ON "PulsePost"("isPinned", "pinnedAt" DESC);

-- CreateIndex
CREATE INDEX "PulsePost_kind_createdAt_idx" ON "PulsePost"("kind", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "PulsePostMedia_assetId_idx" ON "PulsePostMedia"("assetId");

-- CreateIndex
CREATE INDEX "PulseComment_postId_createdAt_idx" ON "PulseComment"("postId", "createdAt");

-- CreateIndex
CREATE INDEX "PulseComment_parentId_idx" ON "PulseComment"("parentId");

-- CreateIndex
CREATE INDEX "PulseComment_authorId_idx" ON "PulseComment"("authorId");

-- CreateIndex
CREATE INDEX "PulseReaction_userId_idx" ON "PulseReaction"("userId");

-- CreateIndex
CREATE INDEX "PulseMention_userId_createdAt_idx" ON "PulseMention"("userId", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "PulseMention_postId_userId_key" ON "PulseMention"("postId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "PulseMention_commentId_userId_key" ON "PulseMention"("commentId", "userId");

-- CreateIndex
CREATE INDEX "PulseReport_status_createdAt_idx" ON "PulseReport"("status", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "PulseReport_reporterId_postId_key" ON "PulseReport"("reporterId", "postId");

-- CreateIndex
CREATE UNIQUE INDEX "PulseReport_reporterId_commentId_key" ON "PulseReport"("reporterId", "commentId");

-- CreateIndex
CREATE UNIQUE INDEX "PulseGroup_slug_key" ON "PulseGroup"("slug");

-- CreateIndex
CREATE INDEX "PulseGroup_visibility_archivedAt_idx" ON "PulseGroup"("visibility", "archivedAt");

-- CreateIndex
CREATE INDEX "PulseGroup_departmentId_idx" ON "PulseGroup"("departmentId");

-- CreateIndex
CREATE INDEX "PulseGroupMember_userId_status_idx" ON "PulseGroupMember"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PulseIdea_reference_key" ON "PulseIdea"("reference");

-- CreateIndex
CREATE INDEX "PulseIdea_status_createdAt_idx" ON "PulseIdea"("status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "PulseIdea_category_idx" ON "PulseIdea"("category");

-- CreateIndex
CREATE INDEX "PulseIdea_authorId_idx" ON "PulseIdea"("authorId");

-- CreateIndex
CREATE INDEX "PulseIdeaAttachment_assetId_idx" ON "PulseIdeaAttachment"("assetId");

-- CreateIndex
CREATE INDEX "Event_groupId_idx" ON "Event"("groupId");

-- CreateIndex
CREATE INDEX "RecognitionPost_categoryId_idx" ON "RecognitionPost"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "gamification_points_activityKey_key" ON "gamification_points"("activityKey");

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "PulseGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecognitionPost" ADD CONSTRAINT "RecognitionPost_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "RecognitionCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulsePost" ADD CONSTRAINT "PulsePost_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulsePost" ADD CONSTRAINT "PulsePost_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "PulseGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulsePost" ADD CONSTRAINT "PulsePost_recognitionId_fkey" FOREIGN KEY ("recognitionId") REFERENCES "RecognitionPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulsePost" ADD CONSTRAINT "PulsePost_sharedFromId_fkey" FOREIGN KEY ("sharedFromId") REFERENCES "PulsePost"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulsePost" ADD CONSTRAINT "PulsePost_hiddenById_fkey" FOREIGN KEY ("hiddenById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulsePostMedia" ADD CONSTRAINT "PulsePostMedia_postId_fkey" FOREIGN KEY ("postId") REFERENCES "PulsePost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulsePostMedia" ADD CONSTRAINT "PulsePostMedia_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "MediaAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseComment" ADD CONSTRAINT "PulseComment_postId_fkey" FOREIGN KEY ("postId") REFERENCES "PulsePost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseComment" ADD CONSTRAINT "PulseComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseComment" ADD CONSTRAINT "PulseComment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "PulseComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseReaction" ADD CONSTRAINT "PulseReaction_postId_fkey" FOREIGN KEY ("postId") REFERENCES "PulsePost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseReaction" ADD CONSTRAINT "PulseReaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseMention" ADD CONSTRAINT "PulseMention_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseMention" ADD CONSTRAINT "PulseMention_postId_fkey" FOREIGN KEY ("postId") REFERENCES "PulsePost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseMention" ADD CONSTRAINT "PulseMention_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "PulseComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseReport" ADD CONSTRAINT "PulseReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseReport" ADD CONSTRAINT "PulseReport_postId_fkey" FOREIGN KEY ("postId") REFERENCES "PulsePost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseReport" ADD CONSTRAINT "PulseReport_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "PulseComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseReport" ADD CONSTRAINT "PulseReport_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseGroup" ADD CONSTRAINT "PulseGroup_coverId_fkey" FOREIGN KEY ("coverId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseGroup" ADD CONSTRAINT "PulseGroup_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseGroup" ADD CONSTRAINT "PulseGroup_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseGroupMember" ADD CONSTRAINT "PulseGroupMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "PulseGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseGroupMember" ADD CONSTRAINT "PulseGroupMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseGroupMember" ADD CONSTRAINT "PulseGroupMember_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseIdea" ADD CONSTRAINT "PulseIdea_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseIdea" ADD CONSTRAINT "PulseIdea_respondedById_fkey" FOREIGN KEY ("respondedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseIdeaAttachment" ADD CONSTRAINT "PulseIdeaAttachment_ideaId_fkey" FOREIGN KEY ("ideaId") REFERENCES "PulseIdea"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PulseIdeaAttachment" ADD CONSTRAINT "PulseIdeaAttachment_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "MediaAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ───────────── CdM Pulse: permissions ─────────────
INSERT INTO "Permission" ("id", "key", "description") VALUES
  ('perm_pulse_view', 'pulse:view', 'View CdM Pulse'),
  ('perm_pulse_post', 'pulse:post', 'Publish, comment and react in CdM Pulse'),
  ('perm_pulse_announce', 'pulse:announce', 'Publish and pin CdM Pulse announcements'),
  ('perm_pulse_moderate', 'pulse:moderate', 'Moderate CdM Pulse posts, comments and reports'),
  ('perm_pulse_groups_create', 'pulse:groups_create', 'Create CdM Pulse communities'),
  ('perm_pulse_groups_manage', 'pulse:groups_manage', 'Manage all CdM Pulse communities and their administrators'),
  ('perm_pulse_analytics', 'pulse:analytics', 'View CdM Pulse engagement statistics'),
  ('perm_ideas_submit', 'ideas:submit', 'Submit ideas and suggestions'),
  ('perm_ideas_review', 'ideas:review', 'Review ideas and update their status')
ON CONFLICT ("key") DO NOTHING;

-- Every role that can read news (i.e. every employee role) may use Pulse.
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT rp."roleId", p."id"
FROM "RolePermission" rp
JOIN "Permission" base ON base."id" = rp."permissionId" AND base."key" = 'news:view'
CROSS JOIN "Permission" p
WHERE p."key" IN ('pulse:view', 'pulse:post', 'ideas:submit')
ON CONFLICT DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "Role" r
JOIN "Permission" p ON p."key" IN ('pulse:announce', 'pulse:moderate', 'pulse:groups_manage')
WHERE r."key" IN ('communications_team', 'system_admin')
ON CONFLICT DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "Role" r
JOIN "Permission" p ON p."key" = 'pulse:groups_create'
WHERE r."key" IN ('communications_team', 'hr_team', 'department_manager', 'system_admin')
ON CONFLICT DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "Role" r
JOIN "Permission" p ON p."key" = 'ideas:review'
WHERE r."key" IN ('hr_team', 'system_admin')
ON CONFLICT DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "Role" r
JOIN "Permission" p ON p."key" = 'pulse:analytics'
WHERE r."key" IN ('communications_team', 'hr_team', 'system_admin')
ON CONFLICT DO NOTHING;

-- ───────────── CdM Pulse: recognition categories ─────────────
INSERT INTO "RecognitionCategory" ("id", "slug", "name", "icon", "sortOrder", "updatedAt") VALUES
  ('rcat_teamwork', 'teamwork', 'Trabalho em equipa', 'users', 1, CURRENT_TIMESTAMP),
  ('rcat_commitment', 'commitment', 'Compromisso profissional', 'target', 2, CURRENT_TIMESTAMP),
  ('rcat_safety', 'safety', 'Consciência de segurança', 'hard-hat', 3, CURRENT_TIMESTAMP),
  ('rcat_performance', 'performance', 'Desempenho excepcional', 'trophy', 4, CURRENT_TIMESTAMP),
  ('rcat_knowledge', 'knowledge', 'Partilha de conhecimento', 'book-open', 5, CURRENT_TIMESTAMP),
  ('rcat_customer', 'customer', 'Atendimento ao cliente', 'hand-heart', 6, CURRENT_TIMESTAMP),
  ('rcat_community', 'community', 'Participação na comunidade', 'hand-helping', 7, CURRENT_TIMESTAMP),
  ('rcat_service', 'service-years', 'Anos de serviço', 'medal', 8, CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;

-- ───────────── CdM Pulse: initial communities (all public) ─────────────
INSERT INTO "PulseGroup" ("id", "slug", "name", "description", "visibility", "updatedAt") VALUES
  ('pgrp_marketing', 'marketing-comunicacao', 'Marketing & Comunicação', 'Notícias, campanhas e comunicação institucional.', 'PUBLIC', CURRENT_TIMESTAMP),
  ('pgrp_hr', 'recursos-humanos', 'Recursos Humanos', 'Pessoas, formação e bem-estar.', 'PUBLIC', CURRENT_TIMESTAMP),
  ('pgrp_operations', 'operacoes', 'Operações', 'O dia-a-dia das operações portuárias.', 'PUBLIC', CURRENT_TIMESTAMP),
  ('pgrp_container', 'terminal-contentores', 'Terminal de Contentores', 'Equipas e novidades do terminal de contentores.', 'PUBLIC', CURRENT_TIMESTAMP),
  ('pgrp_general_cargo', 'terminal-carga-geral', 'Terminal de Carga Geral', 'Equipas e novidades do terminal de carga geral.', 'PUBLIC', CURRENT_TIMESTAMP),
  ('pgrp_hse', 'saude-seguranca', 'Saúde & Segurança', 'Segurança no trabalho, boas práticas e alertas.', 'PUBLIC', CURRENT_TIMESTAMP),
  ('pgrp_porto_saudavel', 'porto-saudavel', 'Porto Saudável', 'Actividades e iniciativas do programa Porto Saudável.', 'PUBLIC', CURRENT_TIMESTAMP),
  ('pgrp_events', 'eventos-corporativos', 'Eventos Corporativos', 'Celebrações e eventos da empresa.', 'PUBLIC', CURRENT_TIMESTAMP),
  ('pgrp_sports', 'desporto-actividades', 'Desporto & Actividades', 'Competições internas, Légua da Beira e actividades.', 'PUBLIC', CURRENT_TIMESTAMP),
  ('pgrp_general', 'comunidade-geral', 'Comunidade Geral', 'Um espaço aberto a todos os colaboradores.', 'PUBLIC', CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;

-- ───────────── CdM Pulse: points (CdM Play ledger, source ACTIVITY) ─────────────
-- Shown on /play/rules. Likes and comments deliberately earn nothing.
INSERT INTO "gamification_scoring_rules" ("id", "key", "name", "xp", "sortOrder", "updatedAt") VALUES
  ('psr_pulse_post', 'pulse.post', 'Publicar conteúdo relevante no CdM Pulse', 10, 100, CURRENT_TIMESTAMP),
  ('psr_pulse_idea', 'pulse.idea', 'Partilhar uma ideia no CdM Pulse', 15, 101, CURRENT_TIMESTAMP),
  ('psr_pulse_recognition', 'pulse.recognition_received', 'Receber reconhecimento de um colega', 10, 102, CURRENT_TIMESTAMP),
  ('psr_pulse_event', 'pulse.event_attended', 'Participar num evento da empresa (presença confirmada)', 25, 103, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

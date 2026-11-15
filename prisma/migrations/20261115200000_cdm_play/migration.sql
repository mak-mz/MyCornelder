-- CreateEnum
CREATE TYPE "PlayChallengeType" AS ENUM ('QUIZ', 'PARTICIPATION', 'KNOWLEDGE');

-- CreateEnum
CREATE TYPE "PlayChallengeScope" AS ENUM ('INDIVIDUAL', 'DEPARTMENT');

-- CreateEnum
CREATE TYPE "PlayValidationMethod" AS ENUM ('QUIZ', 'APPROVAL');

-- CreateEnum
CREATE TYPE "PlayPublication" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "PlayParticipationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "PlayXpSource" AS ENUM ('CHALLENGE', 'BONUS', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "PlayQuestionKind" AS ENUM ('SINGLE_CHOICE', 'TRUE_FALSE');

-- CreateEnum
CREATE TYPE "PlayBadgeCriterion" AS ENUM ('TOTAL_COMPLETIONS', 'CATEGORY_COMPLETIONS', 'TEAM_COMPLETIONS', 'ACTIVE_MONTHS', 'TOTAL_XP', 'MANUAL');

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'PLAY';

-- CreateTable
CREATE TABLE "gamification_profiles" (
    "userId" TEXT NOT NULL,
    "totalXp" INTEGER NOT NULL DEFAULT 0,
    "currentLevelOrder" INTEGER NOT NULL DEFAULT 1,
    "showOnLeaderboard" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gamification_profiles_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "gamification_levels" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "minimumXp" INTEGER NOT NULL,
    "icon" TEXT NOT NULL DEFAULT 'star',
    "description" TEXT,
    "displayOrder" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gamification_levels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gamification_categories" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "icon" TEXT NOT NULL DEFAULT 'star',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gamification_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gamification_scoring_rules" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "xp" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gamification_scoring_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gamification_challenges" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "instructions" TEXT,
    "requirements" TEXT,
    "categoryId" TEXT NOT NULL,
    "type" "PlayChallengeType" NOT NULL,
    "scope" "PlayChallengeScope" NOT NULL DEFAULT 'INDIVIDUAL',
    "validationMethod" "PlayValidationMethod" NOT NULL,
    "scoringRuleId" TEXT,
    "xpReward" INTEGER NOT NULL DEFAULT 100,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3),
    "maxParticipants" INTEGER,
    "passingScore" INTEGER,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "coverMediaId" TEXT,
    "publication" "PlayPublication" NOT NULL DEFAULT 'DRAFT',
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "announcedAt" TIMESTAMP(3),
    "reminderSentAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gamification_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gamification_quiz_questions" (
    "id" TEXT NOT NULL,
    "challengeId" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "kind" "PlayQuestionKind" NOT NULL DEFAULT 'SINGLE_CHOICE',
    "options" JSONB NOT NULL,
    "correctIndex" INTEGER NOT NULL,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gamification_quiz_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gamification_quiz_attempts" (
    "id" TEXT NOT NULL,
    "challengeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "answers" JSONB NOT NULL,
    "score" INTEGER NOT NULL,
    "passed" BOOLEAN NOT NULL,
    "xpAwarded" INTEGER NOT NULL DEFAULT 0,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gamification_quiz_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gamification_participations" (
    "id" TEXT NOT NULL,
    "challengeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "departmentId" TEXT,
    "status" "PlayParticipationStatus" NOT NULL DEFAULT 'PENDING',
    "note" TEXT,
    "evidenceMediaId" TEXT,
    "validatedById" TEXT,
    "validatedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gamification_participations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gamification_points" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "source" "PlayXpSource" NOT NULL,
    "participationId" TEXT,
    "challengeId" TEXT,
    "departmentId" TEXT,
    "description" TEXT NOT NULL,
    "awardedById" TEXT,
    "correctsEntryId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gamification_points_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gamification_badges" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "icon" TEXT NOT NULL DEFAULT 'award',
    "categoryId" TEXT,
    "criterion" "PlayBadgeCriterion" NOT NULL,
    "threshold" INTEGER NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gamification_badges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gamification_user_badges" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "badgeId" TEXT NOT NULL,
    "awardedById" TEXT,
    "awardedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gamification_user_badges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gamification_ranking_publications" (
    "period" TEXT NOT NULL,
    "publishedById" TEXT,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gamification_ranking_publications_pkey" PRIMARY KEY ("period")
);

-- CreateIndex
CREATE INDEX "gamification_profiles_totalXp_idx" ON "gamification_profiles"("totalXp" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "gamification_levels_minimumXp_key" ON "gamification_levels"("minimumXp");

-- CreateIndex
CREATE UNIQUE INDEX "gamification_levels_displayOrder_key" ON "gamification_levels"("displayOrder");

-- CreateIndex
CREATE UNIQUE INDEX "gamification_categories_slug_key" ON "gamification_categories"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "gamification_scoring_rules_key_key" ON "gamification_scoring_rules"("key");

-- CreateIndex
CREATE UNIQUE INDEX "gamification_challenges_slug_key" ON "gamification_challenges"("slug");

-- CreateIndex
CREATE INDEX "gamification_challenges_publication_startsAt_idx" ON "gamification_challenges"("publication", "startsAt");

-- CreateIndex
CREATE INDEX "gamification_challenges_categoryId_idx" ON "gamification_challenges"("categoryId");

-- CreateIndex
CREATE INDEX "gamification_quiz_questions_challengeId_displayOrder_idx" ON "gamification_quiz_questions"("challengeId", "displayOrder");

-- CreateIndex
CREATE INDEX "gamification_quiz_attempts_challengeId_userId_idx" ON "gamification_quiz_attempts"("challengeId", "userId");

-- CreateIndex
CREATE INDEX "gamification_participations_status_createdAt_idx" ON "gamification_participations"("status", "createdAt");

-- CreateIndex
CREATE INDEX "gamification_participations_userId_status_idx" ON "gamification_participations"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "gamification_participations_challengeId_userId_key" ON "gamification_participations"("challengeId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "gamification_points_participationId_key" ON "gamification_points"("participationId");

-- CreateIndex
CREATE INDEX "gamification_points_userId_createdAt_idx" ON "gamification_points"("userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "gamification_points_createdAt_idx" ON "gamification_points"("createdAt");

-- CreateIndex
CREATE INDEX "gamification_points_departmentId_createdAt_idx" ON "gamification_points"("departmentId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "gamification_badges_slug_key" ON "gamification_badges"("slug");

-- CreateIndex
CREATE INDEX "gamification_user_badges_badgeId_idx" ON "gamification_user_badges"("badgeId");

-- CreateIndex
CREATE UNIQUE INDEX "gamification_user_badges_userId_badgeId_key" ON "gamification_user_badges"("userId", "badgeId");

-- AddForeignKey
ALTER TABLE "gamification_profiles" ADD CONSTRAINT "gamification_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_challenges" ADD CONSTRAINT "gamification_challenges_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "gamification_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_challenges" ADD CONSTRAINT "gamification_challenges_scoringRuleId_fkey" FOREIGN KEY ("scoringRuleId") REFERENCES "gamification_scoring_rules"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_challenges" ADD CONSTRAINT "gamification_challenges_coverMediaId_fkey" FOREIGN KEY ("coverMediaId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_challenges" ADD CONSTRAINT "gamification_challenges_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_quiz_questions" ADD CONSTRAINT "gamification_quiz_questions_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "gamification_challenges"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_quiz_attempts" ADD CONSTRAINT "gamification_quiz_attempts_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "gamification_challenges"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_quiz_attempts" ADD CONSTRAINT "gamification_quiz_attempts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_participations" ADD CONSTRAINT "gamification_participations_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "gamification_challenges"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_participations" ADD CONSTRAINT "gamification_participations_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_participations" ADD CONSTRAINT "gamification_participations_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_participations" ADD CONSTRAINT "gamification_participations_evidenceMediaId_fkey" FOREIGN KEY ("evidenceMediaId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_participations" ADD CONSTRAINT "gamification_participations_validatedById_fkey" FOREIGN KEY ("validatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_points" ADD CONSTRAINT "gamification_points_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_points" ADD CONSTRAINT "gamification_points_participationId_fkey" FOREIGN KEY ("participationId") REFERENCES "gamification_participations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_points" ADD CONSTRAINT "gamification_points_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "gamification_challenges"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_points" ADD CONSTRAINT "gamification_points_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_points" ADD CONSTRAINT "gamification_points_awardedById_fkey" FOREIGN KEY ("awardedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_points" ADD CONSTRAINT "gamification_points_correctsEntryId_fkey" FOREIGN KEY ("correctsEntryId") REFERENCES "gamification_points"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_badges" ADD CONSTRAINT "gamification_badges_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "gamification_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_user_badges" ADD CONSTRAINT "gamification_user_badges_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gamification_user_badges" ADD CONSTRAINT "gamification_user_badges_badgeId_fkey" FOREIGN KEY ("badgeId") REFERENCES "gamification_badges"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ───────────── Integrity rules the application also enforces ─────────────

ALTER TABLE "gamification_challenges"
  ADD CONSTRAINT "gamification_challenges_xp_check" CHECK ("xpReward" >= 0 AND "xpReward" <= 10000),
  ADD CONSTRAINT "gamification_challenges_passing_check" CHECK ("passingScore" IS NULL OR ("passingScore" BETWEEN 0 AND 100)),
  ADD CONSTRAINT "gamification_challenges_attempts_check" CHECK ("maxAttempts" BETWEEN 1 AND 20),
  ADD CONSTRAINT "gamification_challenges_max_check" CHECK ("maxParticipants" IS NULL OR "maxParticipants" > 0),
  ADD CONSTRAINT "gamification_challenges_dates_check" CHECK ("endsAt" IS NULL OR "endsAt" > "startsAt");

ALTER TABLE "gamification_scoring_rules"
  ADD CONSTRAINT "gamification_scoring_rules_xp_check" CHECK ("xp" >= 0 AND "xp" <= 10000);

ALTER TABLE "gamification_levels"
  ADD CONSTRAINT "gamification_levels_xp_check" CHECK ("minimumXp" >= 0);

ALTER TABLE "gamification_badges"
  ADD CONSTRAINT "gamification_badges_threshold_check" CHECK ("threshold" >= 1);

ALTER TABLE "gamification_points"
  ADD CONSTRAINT "gamification_points_nonzero_check" CHECK ("points" <> 0);

-- The XP ledger is append-only: amounts, recipients, sources, reasons and dates
-- can never change. Foreign keys may still be nulled (ON DELETE SET NULL).
CREATE FUNCTION "gamification_points_immutable"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."points" <> OLD."points"
     OR NEW."userId" <> OLD."userId"
     OR NEW."source" <> OLD."source"
     OR NEW."description" <> OLD."description"
     OR NEW."createdAt" <> OLD."createdAt" THEN
    RAISE EXCEPTION 'gamification_points rows are append-only; record an ADJUSTMENT instead';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "gamification_points_immutable"
  BEFORE UPDATE ON "gamification_points"
  FOR EACH ROW EXECUTE FUNCTION "gamification_points_immutable"();

-- ───────────── Permissions ─────────────

INSERT INTO "Permission" ("id", "key", "description") VALUES
  ('perm_play_view', 'play:view', 'View CdM Play, leaderboards and achievements'),
  ('perm_play_participate', 'play:participate', 'Take part in CdM Play challenges'),
  ('perm_play_validate', 'play:validate', 'Approve or reject CdM Play participations'),
  ('perm_play_manage', 'play:manage', 'Manage CdM Play challenges, badges, points and reports')
ON CONFLICT ("key") DO NOTHING;

-- Every role with the employee baseline (news:view) may view and take part.
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT rp."roleId", p."id"
FROM "RolePermission" rp
JOIN "Permission" base ON base."id" = rp."permissionId" AND base."key" = 'news:view'
CROSS JOIN "Permission" p
WHERE p."key" IN ('play:view', 'play:participate')
ON CONFLICT DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "Role" r
JOIN "Permission" p ON p."key" = 'play:validate'
WHERE r."key" IN ('hr_team', 'system_admin')
ON CONFLICT DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "Role" r
JOIN "Permission" p ON p."key" = 'play:manage'
WHERE r."key" IN ('hr_team', 'communications_team', 'system_admin')
ON CONFLICT DO NOTHING;

-- ───────────── Seed data ─────────────

INSERT INTO "gamification_levels" ("id", "name", "minimumXp", "icon", "description", "displayOrder", "updatedAt") VALUES
  ('play_level_1', 'Iniciante', 0, 'sprout', 'O ponto de partida de todos os colaboradores.', 1, CURRENT_TIMESTAMP),
  ('play_level_2', 'Explorador', 250, 'compass', 'Começou a descobrir os desafios do CdM Play.', 2, CURRENT_TIMESTAMP),
  ('play_level_3', 'Participante', 600, 'users', 'Participa com regularidade na vida da empresa.', 3, CURRENT_TIMESTAMP),
  ('play_level_4', 'Contribuidor', 1000, 'hand-helping', 'Contribui de forma consistente para a comunidade CdM.', 4, CURRENT_TIMESTAMP),
  ('play_level_5', 'Embaixador', 1800, 'flag', 'É uma referência de envolvimento para os colegas.', 5, CURRENT_TIMESTAMP),
  ('play_level_6', 'Campeão CdM', 3000, 'trophy', 'O nível mais alto de participação no CdM Play.', 6, CURRENT_TIMESTAMP);

INSERT INTO "gamification_categories" ("id", "slug", "name", "description", "icon", "sortOrder", "updatedAt") VALUES
  ('play_cat_knowledge', 'conhecimento-cdm', 'Conhecimento CdM', 'História, operações, equipamentos e valores da Cornelder de Moçambique.', 'anchor', 1, CURRENT_TIMESTAMP),
  ('play_cat_safety', 'seguranca-no-trabalho', 'Segurança no Trabalho', 'Sensibilização para os procedimentos e a cultura de segurança.', 'hard-hat', 2, CURRENT_TIMESTAMP),
  ('play_cat_health', 'porto-saudavel', 'Porto Saudável', 'Campanhas e actividades de saúde e bem-estar.', 'heart-pulse', 3, CURRENT_TIMESTAMP),
  ('play_cat_training', 'formacao-e-desenvolvimento', 'Formação e Desenvolvimento', 'Formações internas e desenvolvimento profissional.', 'graduation-cap', 4, CURRENT_TIMESTAMP),
  ('play_cat_social', 'responsabilidade-social', 'Responsabilidade Social', 'Iniciativas de apoio à comunidade da Beira.', 'hand-heart', 5, CURRENT_TIMESTAMP),
  ('play_cat_sustainability', 'sustentabilidade', 'Sustentabilidade', 'Iniciativas ambientais e de uso responsável de recursos.', 'leaf', 6, CURRENT_TIMESTAMP),
  ('play_cat_culture', 'cultura-e-participacao', 'Cultura e Participação', 'Eventos, tradições e vida em comunidade na empresa.', 'party-popper', 7, CURRENT_TIMESTAMP);

INSERT INTO "gamification_scoring_rules" ("id", "key", "name", "xp", "sortOrder", "updatedAt") VALUES
  ('play_rule_quiz', 'knowledge_quiz', 'Concluir um quiz de conhecimento', 100, 1, CURRENT_TIMESTAMP),
  ('play_rule_training', 'training_module', 'Concluir um módulo de formação', 150, 2, CURRENT_TIMESTAMP),
  ('play_rule_health', 'health_campaign', 'Participar numa campanha de saúde', 100, 3, CURRENT_TIMESTAMP),
  ('play_rule_blood', 'blood_donation', 'Participar numa campanha de doação de sangue', 150, 4, CURRENT_TIMESTAMP),
  ('play_rule_safety', 'safety_awareness', 'Concluir um desafio de sensibilização para a segurança', 100, 5, CURRENT_TIMESTAMP),
  ('play_rule_sustainability', 'sustainability_initiative', 'Participar numa iniciativa de sustentabilidade', 100, 6, CURRENT_TIMESTAMP),
  ('play_rule_company', 'company_knowledge', 'Concluir um desafio de conhecimento da empresa', 100, 7, CURRENT_TIMESTAMP);

INSERT INTO "gamification_badges" ("id", "slug", "name", "description", "icon", "categoryId", "criterion", "threshold", "sortOrder", "updatedAt") VALUES
  ('play_badge_first', 'primeiro-passo', 'Primeiro Passo', 'Concluiu o primeiro desafio.', 'footprints', NULL, 'TOTAL_COMPLETIONS', 1, 1, CURRENT_TIMESTAMP),
  ('play_badge_knowledge', 'conhecedor-cdm', 'Conhecedor CdM', 'Concluiu com sucesso um desafio de conhecimento da empresa.', 'book-open', 'play_cat_knowledge', 'CATEGORY_COMPLETIONS', 1, 2, CURRENT_TIMESTAMP),
  ('play_badge_safety', 'safety-champion', 'Safety Champion', 'Concluiu três desafios de sensibilização para a segurança.', 'shield-check', 'play_cat_safety', 'CATEGORY_COMPLETIONS', 3, 3, CURRENT_TIMESTAMP),
  ('play_badge_health', 'porto-saudavel', 'Porto Saudável', 'Participou em duas iniciativas de saúde.', 'heart-pulse', 'play_cat_health', 'CATEGORY_COMPLETIONS', 2, 4, CURRENT_TIMESTAMP),
  ('play_badge_learning', 'learning-explorer', 'Learning Explorer', 'Concluiu duas actividades de formação.', 'graduation-cap', 'play_cat_training', 'CATEGORY_COMPLETIONS', 2, 5, CURRENT_TIMESTAMP),
  ('play_badge_team', 'team-player', 'Team Player', 'Participou num desafio de equipa do seu departamento.', 'users', NULL, 'TEAM_COMPLETIONS', 1, 6, CURRENT_TIMESTAMP),
  ('play_badge_social', 'social-contributor', 'Social Contributor', 'Participou numa iniciativa de responsabilidade social.', 'hand-heart', 'play_cat_social', 'CATEGORY_COMPLETIONS', 1, 7, CURRENT_TIMESTAMP),
  ('play_badge_consistency', 'consistency-award', 'Consistency Award', 'Concluiu desafios em três meses diferentes.', 'calendar-check', NULL, 'ACTIVE_MONTHS', 3, 8, CURRENT_TIMESTAMP);

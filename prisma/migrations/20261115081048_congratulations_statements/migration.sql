-- CreateEnum
CREATE TYPE "CelebrationOccasion" AS ENUM ('BIRTHDAY', 'WORK_ANNIVERSARY');

-- CreateEnum
CREATE TYPE "StatementKind" AS ENUM ('MISSION', 'VISION', 'VALUE', 'TAGLINE');

-- CreateTable
CREATE TABLE "Congratulation" (
    "id" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "occasion" "CelebrationOccasion" NOT NULL,
    "year" INTEGER NOT NULL,
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Congratulation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyStatement" (
    "id" TEXT NOT NULL,
    "kind" "StatementKind" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyStatement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Congratulation_recipientId_createdAt_idx" ON "Congratulation"("recipientId", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "Congratulation_recipientId_authorId_occasion_year_key" ON "Congratulation"("recipientId", "authorId", "occasion", "year");

-- CreateIndex
CREATE INDEX "CompanyStatement_isActive_sortOrder_idx" ON "CompanyStatement"("isActive", "sortOrder");

-- AddForeignKey
ALTER TABLE "Congratulation" ADD CONSTRAINT "Congratulation_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Congratulation" ADD CONSTRAINT "Congratulation_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Initial content from cornelder.co.mz (Sobre nós); administrators edit it in
-- Administração → Missão, visão e valores.
INSERT INTO "CompanyStatement" ("id", "kind", "title", "body", "sortOrder", "isActive", "updatedAt") VALUES
  ('stm_' || replace(gen_random_uuid()::text, '-', ''), 'MISSION', 'A Nossa Missão', 'Facilitar todas as formas de comércio marítimo na África Austral, com serviços portuários excepcionais, orientados ao cliente e com os mais elevados padrões de eficiência, confiabilidade e segurança.', 0, true, now()),
  ('stm_' || replace(gen_random_uuid()::text, '-', ''), 'VISION', 'A Nossa Visão', 'Transformar o Porto da Beira na principal plataforma logística portuária do país e na primeira escolha de exportadores e importadores nacionais, regionais e internacionais.', 1, true, now()),
  ('stm_' || replace(gen_random_uuid()::text, '-', ''), 'VALUE', 'Orientação ao Cliente', 'Trabalhamos com entusiasmo para que quem colabora connosco fique amplamente satisfeito. Foco total ao cliente.', 2, true, now()),
  ('stm_' || replace(gen_random_uuid()::text, '-', ''), 'VALUE', 'Qualidade e Profissionalismo', 'Valorizamos continuamente os nossos colaboradores, para servir com qualidade e profissionalismo.', 3, true, now()),
  ('stm_' || replace(gen_random_uuid()::text, '-', ''), 'VALUE', 'Eficiência e Flexibilidade', 'Prestação de serviços de classe mundial: gestão orientada para resultados e controlo permanente da eficiência dos nossos processos portuários.', 4, true, now()),
  ('stm_' || replace(gen_random_uuid()::text, '-', ''), 'VALUE', 'Transparência e Confiabilidade', 'Privilegiamos a ética, a prestação de contas e a conformidade nos negócios.', 5, true, now()),
  ('stm_' || replace(gen_random_uuid()::text, '-', ''), 'VALUE', 'Segurança', 'Apostamos fortemente na prevenção. O nosso lema: Porto Seguro.', 6, true, now()),
  ('stm_' || replace(gen_random_uuid()::text, '-', ''), 'VALUE', 'Responsabilidade Social', 'Somos parte integrante da comunidade e agimos com envolvimento solidário.', 7, true, now()),
  ('stm_' || replace(gen_random_uuid()::text, '-', ''), 'TAGLINE', 'Porto da Beira', 'A rota mais curta, mais rápida e segura por mar para o Hinterland.', 8, true, now());

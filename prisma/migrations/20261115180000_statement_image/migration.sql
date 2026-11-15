-- AlterTable
ALTER TABLE "CompanyStatement" ADD COLUMN     "mediaId" TEXT;

-- CreateIndex
CREATE INDEX "CompanyStatement_mediaId_idx" ON "CompanyStatement"("mediaId");

-- AddForeignKey
ALTER TABLE "CompanyStatement" ADD CONSTRAINT "CompanyStatement_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;


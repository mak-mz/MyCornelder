-- AlterTable
ALTER TABLE "MediaAsset" ADD COLUMN     "data" BYTEA,
ADD COLUMN     "isPublic" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'image',
ALTER COLUMN "storageKey" DROP NOT NULL;

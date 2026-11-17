-- CreateTable
CREATE TABLE "MealChoice" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "course" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MealChoice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MealChoice_date_idx" ON "MealChoice"("date");

-- CreateIndex
CREATE UNIQUE INDEX "MealChoice_userId_date_key" ON "MealChoice"("userId", "date");

-- AddForeignKey
ALTER TABLE "MealChoice" ADD CONSTRAINT "MealChoice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

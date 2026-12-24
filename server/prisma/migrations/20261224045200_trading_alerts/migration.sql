-- AlterTable
ALTER TABLE "PushDevice" ADD COLUMN     "topics" TEXT[] DEFAULT ARRAY[]::TEXT[],
ALTER COLUMN "leadMinutes" DROP NOT NULL;

-- CreateTable
CREATE TABLE "PriceWatch" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "itemId" INTEGER NOT NULL,
    "side" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reachedAt" TIMESTAMP(3),

    CONSTRAINT "PriceWatch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PriceWatch_userId_itemId_side_key" ON "PriceWatch"("userId", "itemId", "side");

-- AddForeignKey
ALTER TABLE "PriceWatch" ADD CONSTRAINT "PriceWatch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

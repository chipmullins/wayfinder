-- CreateTable
CREATE TABLE "Goal" (
    "id" UUID NOT NULL,
    "gw2AccountId" UUID NOT NULL,
    "itemId" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "choices" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Goal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Goal_gw2AccountId_itemId_key" ON "Goal"("gw2AccountId", "itemId");

-- AddForeignKey
ALTER TABLE "Goal" ADD CONSTRAINT "Goal_gw2AccountId_fkey" FOREIGN KEY ("gw2AccountId") REFERENCES "Gw2Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

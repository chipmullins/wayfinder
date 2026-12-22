-- CreateTable
CREATE TABLE "DungeonDay" (
    "gw2AccountId" UUID NOT NULL,
    "day" DATE NOT NULL,
    "paths" TEXT[],

    CONSTRAINT "DungeonDay_pkey" PRIMARY KEY ("gw2AccountId","day")
);

-- CreateTable
CREATE TABLE "PushDevice" (
    "endpoint" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "leadMinutes" INTEGER NOT NULL,

    CONSTRAINT "PushDevice_pkey" PRIMARY KEY ("endpoint")
);

-- CreateIndex
CREATE INDEX "PushDevice_sessionId_idx" ON "PushDevice"("sessionId");

-- AddForeignKey
ALTER TABLE "DungeonDay" ADD CONSTRAINT "DungeonDay_gw2AccountId_fkey" FOREIGN KEY ("gw2AccountId") REFERENCES "Gw2Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PushDevice" ADD CONSTRAINT "PushDevice_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

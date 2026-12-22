-- CreateTable
CREATE TABLE "ProgressDay" (
    "gw2AccountId" UUID NOT NULL,
    "day" DATE NOT NULL,
    "points" INTEGER,
    "masteryPoints" INTEGER,
    "wvwRank" INTEGER,
    "playedSeconds" INTEGER,
    "wallet" JSONB,

    CONSTRAINT "ProgressDay_pkey" PRIMARY KEY ("gw2AccountId","day")
);

-- CreateTable
CREATE TABLE "Reading" (
    "gw2AccountId" UUID NOT NULL,
    "takenAt" TIMESTAMP(3) NOT NULL,
    "totals" JSONB NOT NULL,

    CONSTRAINT "Reading_pkey" PRIMARY KEY ("gw2AccountId")
);

-- CreateTable
CREATE TABLE "PlaySession" (
    "id" UUID NOT NULL,
    "gw2AccountId" UUID NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3) NOT NULL,
    "playedSeconds" INTEGER NOT NULL,
    "gains" JSONB NOT NULL,
    "before" JSONB,

    CONSTRAINT "PlaySession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlaySession_gw2AccountId_endedAt_idx" ON "PlaySession"("gw2AccountId", "endedAt");

-- AddForeignKey
ALTER TABLE "ProgressDay" ADD CONSTRAINT "ProgressDay_gw2AccountId_fkey" FOREIGN KEY ("gw2AccountId") REFERENCES "Gw2Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reading" ADD CONSTRAINT "Reading_gw2AccountId_fkey" FOREIGN KEY ("gw2AccountId") REFERENCES "Gw2Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlaySession" ADD CONSTRAINT "PlaySession_gw2AccountId_fkey" FOREIGN KEY ("gw2AccountId") REFERENCES "Gw2Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

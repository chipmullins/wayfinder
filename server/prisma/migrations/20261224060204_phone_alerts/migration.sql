-- AlterTable
ALTER TABLE "PushDevice" ALTER COLUMN "p256dh" DROP NOT NULL,
ALTER COLUMN "auth" DROP NOT NULL;

-- CreateTable
CREATE TABLE "SentAlert" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tag" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "waypoint" TEXT,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),

    CONSTRAINT "SentAlert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SentAlert_sentAt_idx" ON "SentAlert"("sentAt");

-- CreateIndex
CREATE UNIQUE INDEX "SentAlert_userId_tag_key" ON "SentAlert"("userId", "tag");

-- AddForeignKey
ALTER TABLE "SentAlert" ADD CONSTRAINT "SentAlert_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

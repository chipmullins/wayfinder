-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isSuperAdmin" BOOLEAN NOT NULL DEFAULT false;

-- Until now every admin could add and remove admins, so they all keep that.
UPDATE "User" SET "isSuperAdmin" = true WHERE "isAdmin";

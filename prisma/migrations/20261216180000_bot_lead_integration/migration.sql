-- CreateEnum
CREATE TYPE "BotContactChannel" AS ENUM ('WHATSAPP', 'EMAIL');

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "agentCount" INTEGER,
ADD COLUMN     "botContactChannel" "BotContactChannel",
ADD COLUMN     "currentTool" TEXT,
ADD COLUMN     "firstAdminEmail" TEXT,
ADD COLUMN     "instagram" TEXT,
ADD COLUMN     "phoneNormalized" TEXT;

-- AlterTable
ALTER TABLE "LeadActivity" ADD COLUMN     "byBot" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "Lead_phoneNormalized_idx" ON "Lead"("phoneNormalized");

-- Backfill: solo dígitos, para que la búsqueda por teléfono encuentre leads ya cargados.
UPDATE "Lead"
SET "phoneNormalized" = NULLIF(regexp_replace(COALESCE("phone", ''), '\D', '', 'g'), '')
WHERE "phone" IS NOT NULL;

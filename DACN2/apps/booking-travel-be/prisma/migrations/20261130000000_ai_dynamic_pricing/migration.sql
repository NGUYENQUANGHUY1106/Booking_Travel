CREATE TYPE "PricingSuggestionStatus" AS ENUM ('CREATED', 'APPLIED', 'DISMISSED', 'EXPIRED');

CREATE TABLE "PricingSuggestion" (
  "id" TEXT NOT NULL,
  "hotelId" TEXT NOT NULL,
  "roomId" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "startDate" DATE NOT NULL,
  "endDateExclusive" DATE NOT NULL,
  "pricingVersion" INTEGER NOT NULL,
  "algorithmVersion" VARCHAR(32) NOT NULL,
  "nights" JSONB NOT NULL,
  "status" "PricingSuggestionStatus" NOT NULL DEFAULT 'CREATED',
  "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "decidedAt" TIMESTAMP(3),
  "decidedById" TEXT,
  "appliedRuleIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "applyRequestId" TEXT,
  CONSTRAINT "PricingSuggestion_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "PricingSuggestion" ADD CONSTRAINT "PricingSuggestion_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "PricingSuggestion_ownerId_generatedAt_idx" ON "PricingSuggestion"("ownerId", "generatedAt");
CREATE INDEX "PricingSuggestion_roomId_status_expiresAt_idx" ON "PricingSuggestion"("roomId", "status", "expiresAt");
CREATE UNIQUE INDEX "PricingSuggestion_applyRequestId_key" ON "PricingSuggestion"("applyRequestId");

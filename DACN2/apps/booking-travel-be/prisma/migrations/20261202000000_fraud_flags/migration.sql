CREATE TYPE "FraudTargetType" AS ENUM ('USER', 'PAYMENT', 'REVIEW');
CREATE TYPE "FraudSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH');
CREATE TYPE "FraudFlagStatus" AS ENUM ('OPEN', 'REVIEWED', 'CONFIRMED', 'FALSE_POSITIVE', 'CLEARED');

CREATE TABLE "FraudDetectorConfig" (
  "id" VARCHAR(64) NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "ruleVersion" VARCHAR(32) NOT NULL,
  "updatedById" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FraudDetectorConfig_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FraudFlag" (
  "id" TEXT NOT NULL,
  "targetType" "FraudTargetType" NOT NULL,
  "targetId" TEXT NOT NULL,
  "hotelId" TEXT,
  "bookingId" TEXT,
  "paymentId" TEXT,
  "detectorId" VARCHAR(64) NOT NULL,
  "ruleVersion" VARCHAR(32) NOT NULL,
  "dedupKey" VARCHAR(128) NOT NULL,
  "windowStart" TIMESTAMP(3) NOT NULL,
  "windowEnd" TIMESTAMP(3) NOT NULL,
  "score" INTEGER NOT NULL,
  "severity" "FraudSeverity" NOT NULL,
  "reasonCodes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "evidenceRefs" JSONB NOT NULL,
  "featureSummary" JSONB NOT NULL,
  "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "dataAsOf" TIMESTAMP(3) NOT NULL,
  "lastEvaluatedAt" TIMESTAMP(3) NOT NULL,
  "status" "FraudFlagStatus" NOT NULL DEFAULT 'OPEN',
  "reviewerId" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "conclusion" VARCHAR(500),
  "revision" INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT "FraudFlag_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FraudDetectorConfigEvent" (
  "id" TEXT NOT NULL,
  "detectorId" VARCHAR(64) NOT NULL,
  "actorId" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FraudDetectorConfigEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FraudFlagEvent" (
  "id" TEXT NOT NULL,
  "flagId" TEXT NOT NULL,
  "action" VARCHAR(40) NOT NULL,
  "actorId" TEXT,
  "detail" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FraudFlagEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FraudFlag_dedupKey_key" ON "FraudFlag"("dedupKey");
CREATE INDEX "FraudFlag_status_severity_generatedAt_idx" ON "FraudFlag"("status", "severity", "generatedAt" DESC);
CREATE INDEX "FraudFlag_targetType_targetId_generatedAt_idx" ON "FraudFlag"("targetType", "targetId", "generatedAt" DESC);
CREATE INDEX "FraudFlag_detectorId_generatedAt_idx" ON "FraudFlag"("detectorId", "generatedAt" DESC);
CREATE INDEX "FraudFlagEvent_flagId_createdAt_idx" ON "FraudFlagEvent"("flagId", "createdAt");
CREATE INDEX "FraudDetectorConfigEvent_detectorId_createdAt_idx" ON "FraudDetectorConfigEvent"("detectorId", "createdAt");
ALTER TABLE "FraudFlagEvent" ADD CONSTRAINT "FraudFlagEvent_flagId_fkey" FOREIGN KEY ("flagId") REFERENCES "FraudFlag"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FraudDetectorConfigEvent" ADD CONSTRAINT "FraudDetectorConfigEvent_detectorId_fkey" FOREIGN KEY ("detectorId") REFERENCES "FraudDetectorConfig"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

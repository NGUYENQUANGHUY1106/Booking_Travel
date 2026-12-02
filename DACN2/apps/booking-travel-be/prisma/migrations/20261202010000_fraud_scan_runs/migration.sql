CREATE TABLE "FraudScanRun" (
  "id" TEXT NOT NULL,
  "dataAsOf" TIMESTAMP(3) NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMP(3) NOT NULL,
  "status" VARCHAR(16) NOT NULL,
  "flagsCount" INTEGER NOT NULL DEFAULT 0,
  "errorCode" VARCHAR(64),
  CONSTRAINT "FraudScanRun_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "FraudScanRun_startedAt_idx" ON "FraudScanRun"("startedAt" DESC);
CREATE INDEX "FraudScanRun_status_startedAt_idx" ON "FraudScanRun"("status", "startedAt" DESC);

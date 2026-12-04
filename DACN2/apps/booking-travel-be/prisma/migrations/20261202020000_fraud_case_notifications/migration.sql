ALTER TYPE "FraudFlagStatus" ADD VALUE IF NOT EXISTS 'ACTIONED';
ALTER TYPE "FraudFlagStatus" ADD VALUE IF NOT EXISTS 'CLOSED';

CREATE TYPE "FraudNoticeStatus" AS ENUM ('QUEUED', 'SENT', 'FAILED', 'CANCELLED');

ALTER TABLE "FraudFlag"
  ADD COLUMN "assigneeId" TEXT,
  ADD COLUMN "claimedAt" TIMESTAMP(3);

CREATE TABLE "FraudFlagView" (
  "flagId" TEXT NOT NULL,
  "adminId" TEXT NOT NULL,
  "viewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FraudFlagView_pkey" PRIMARY KEY ("flagId", "adminId")
);
CREATE INDEX "FraudFlagView_adminId_viewedAt_idx" ON "FraudFlagView"("adminId", "viewedAt");
ALTER TABLE "FraudFlagView" ADD CONSTRAINT "FraudFlagView_flagId_fkey" FOREIGN KEY ("flagId") REFERENCES "FraudFlag"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "FraudNotice" (
  "id" TEXT NOT NULL,
  "flagId" TEXT NOT NULL,
  "recipientId" TEXT NOT NULL,
  "actorId" TEXT,
  "eventType" VARCHAR(40) NOT NULL,
  "templateVersion" INTEGER NOT NULL DEFAULT 1,
  "channel" VARCHAR(16) NOT NULL DEFAULT 'IN_APP',
  "status" "FraudNoticeStatus" NOT NULL DEFAULT 'QUEUED',
  "idempotencyKey" VARCHAR(160) NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "body" VARCHAR(1000) NOT NULL,
  "purpose" VARCHAR(500),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "sentAt" TIMESTAMP(3),
  "failedAt" TIMESTAMP(3),
  "errorCode" VARCHAR(64),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FraudNotice_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FraudNotice_idempotencyKey_key" ON "FraudNotice"("idempotencyKey");
CREATE INDEX "FraudNotice_status_nextAttemptAt_idx" ON "FraudNotice"("status", "nextAttemptAt");
CREATE INDEX "FraudNotice_flagId_createdAt_idx" ON "FraudNotice"("flagId", "createdAt");
CREATE INDEX "FraudNotice_recipientId_createdAt_idx" ON "FraudNotice"("recipientId", "createdAt");
ALTER TABLE "FraudNotice" ADD CONSTRAINT "FraudNotice_flagId_fkey" FOREIGN KEY ("flagId") REFERENCES "FraudFlag"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "UserNotification" ADD COLUMN "fraudNoticeId" TEXT;
CREATE UNIQUE INDEX "UserNotification_fraudNoticeId_key" ON "UserNotification"("fraudNoticeId");
ALTER TABLE "UserNotification" ADD CONSTRAINT "UserNotification_fraudNoticeId_fkey" FOREIGN KEY ("fraudNoticeId") REFERENCES "FraudNotice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "AdminAuditEvent" (
  "id" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "actorRole" "UserRole" NOT NULL,
  "action" VARCHAR(80) NOT NULL,
  "entityType" VARCHAR(80) NOT NULL,
  "entityId" TEXT NOT NULL,
  "relatedIds" JSONB,
  "before" JSONB,
  "after" JSONB,
  "reason" VARCHAR(1000),
  "requestId" VARCHAR(100),
  "sourceEventId" TEXT,
  "source" VARCHAR(40) NOT NULL DEFAULT 'ADMIN_API',
  "outcome" VARCHAR(20) NOT NULL DEFAULT 'SUCCESS',
  "schemaVersion" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdminAuditEvent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AdminAuditEvent_sourceEventId_key" ON "AdminAuditEvent"("sourceEventId");
CREATE INDEX "AdminAuditEvent_createdAt_id_idx" ON "AdminAuditEvent"("createdAt" DESC, "id" DESC);
CREATE INDEX "AdminAuditEvent_actorId_createdAt_idx" ON "AdminAuditEvent"("actorId", "createdAt" DESC);
CREATE INDEX "AdminAuditEvent_entityType_entityId_createdAt_idx" ON "AdminAuditEvent"("entityType", "entityId", "createdAt" DESC);
CREATE INDEX "AdminAuditEvent_requestId_idx" ON "AdminAuditEvent"("requestId");

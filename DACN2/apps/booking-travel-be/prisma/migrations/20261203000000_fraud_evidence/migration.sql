CREATE TABLE "FraudEvidence" (
    "id" TEXT NOT NULL,
    "flagId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "reasonCode" VARCHAR(64) NOT NULL,
    "sourceType" VARCHAR(64) NOT NULL,
    "sourceId" TEXT NOT NULL,
    "sourceEventId" TEXT,
    "sourceField" VARCHAR(100),
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FraudEvidence_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "FraudFlag" ADD COLUMN "severityRank" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "FraudFlag" ADD COLUMN "workflowRank" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "FraudFlag" ADD COLUMN "lastChangedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
UPDATE "FraudFlag" SET
  "severityRank" = CASE "severity" WHEN 'HIGH' THEN 3 WHEN 'MEDIUM' THEN 2 ELSE 1 END,
  "workflowRank" = CASE "status" WHEN 'OPEN' THEN 2 WHEN 'REVIEWED' THEN 1 ELSE 0 END,
  "lastChangedAt" = "generatedAt";
CREATE INDEX "FraudFlag_severityRank_workflowRank_lastChangedAt_id_idx" ON "FraudFlag"("severityRank" DESC, "workflowRank" DESC, "lastChangedAt" DESC, "id" DESC);
CREATE INDEX "FraudFlagEvent_createdAt_id_idx" ON "FraudFlagEvent"("createdAt", "id");
CREATE UNIQUE INDEX "FraudEvidence_flagId_revision_sourceType_sourceId_key" ON "FraudEvidence"("flagId", "revision", "sourceType", "sourceId");
CREATE INDEX "FraudEvidence_sourceType_sourceId_idx" ON "FraudEvidence"("sourceType", "sourceId");
CREATE INDEX "FraudEvidence_flagId_revision_idx" ON "FraudEvidence"("flagId", "revision");
ALTER TABLE "FraudEvidence" ADD CONSTRAINT "FraudEvidence_flagId_fkey" FOREIGN KEY ("flagId") REFERENCES "FraudFlag"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Keep historic cases inspectable without rewriting their original evidence JSON.
INSERT INTO "FraudEvidence" ("id", "flagId", "revision", "reasonCode", "sourceType", "sourceId", "sourceEventId", "sourceField", "occurredAt")
SELECT concat(f.id, ':', e.ordinality), f.id, f.revision,
       COALESCE(f."reasonCodes"[1], f."detectorId"),
       e.value->>'entityType', e.value->>'entityId', e.value->>'eventId',
       e.value->>'source',
       COALESCE(NULLIF(e.value->>'occurredAt', '')::timestamptz, f."dataAsOf")
FROM "FraudFlag" f
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(f."evidenceRefs") = 'array' THEN f."evidenceRefs" ELSE '[]'::jsonb END
) WITH ORDINALITY AS e(value, ordinality)
WHERE e.value ? 'entityType' AND e.value ? 'entityId'
ON CONFLICT ("flagId", "revision", "sourceType", "sourceId") DO NOTHING;

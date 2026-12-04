CREATE TABLE "HotelAiSupportConfig" (
  "hotelId" TEXT NOT NULL PRIMARY KEY,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "updatedById" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE "HotelAiSupportConfig" ADD CONSTRAINT "HotelAiSupportConfig_hotelId_fkey" FOREIGN KEY ("hotelId") REFERENCES "Hotel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE TABLE "HotelAiSupportAudit" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "hotelId" TEXT NOT NULL,
  "actorId" TEXT,
  "action" VARCHAR(40) NOT NULL,
  "draftId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE "HotelAiSupportAudit" ADD CONSTRAINT "HotelAiSupportAudit_hotelId_fkey" FOREIGN KEY ("hotelId") REFERENCES "Hotel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "HotelAiSupportAudit_hotelId_createdAt_idx" ON "HotelAiSupportAudit"("hotelId", "createdAt");

ALTER TABLE "Conversation" ADD COLUMN "aiAwaitingOwner" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Conversation" ADD COLUMN "aiHandoffReason" VARCHAR(120);
ALTER TABLE "Conversation" ADD COLUMN "aiHandoffAt" TIMESTAMP(3);
ALTER TABLE "Message" ADD COLUMN "clientRequestId" VARCHAR(80);
CREATE UNIQUE INDEX "Message_clientRequestId_key" ON "Message"("clientRequestId");

CREATE TYPE "HotelAiDraftStatus" AS ENUM ('GENERATING', 'PENDING', 'HANDOFF', 'SENT', 'DISMISSED');
CREATE TABLE "HotelAiSupportDraft" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "conversationId" TEXT NOT NULL,
  "sourceMessageId" TEXT NOT NULL,
  "status" "HotelAiDraftStatus" NOT NULL DEFAULT 'GENERATING',
  "answer" VARCHAR(2000),
  "sourceRefs" JSONB NOT NULL DEFAULT '[]',
  "sourceVersion" INTEGER,
  "intent" VARCHAR(40) NOT NULL,
  "handoffReason" VARCHAR(120),
  "decidedById" TEXT,
  "decidedAt" TIMESTAMP(3),
  "sentMessageId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE "HotelAiSupportDraft" ADD CONSTRAINT "HotelAiSupportDraft_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HotelAiSupportDraft" ADD CONSTRAINT "HotelAiSupportDraft_sourceMessageId_fkey" FOREIGN KEY ("sourceMessageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE UNIQUE INDEX "HotelAiSupportDraft_sourceMessageId_key" ON "HotelAiSupportDraft"("sourceMessageId");
CREATE INDEX "HotelAiSupportDraft_conversationId_status_createdAt_idx" ON "HotelAiSupportDraft"("conversationId", "status", "createdAt");

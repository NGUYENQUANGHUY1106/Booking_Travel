CREATE TYPE "ChatMessageType" AS ENUM ('TEXT', 'IMAGE', 'FILE', 'LOCATION', 'BOOKING_CARD');

CREATE TABLE "ChatAttachment" (
  "id" TEXT NOT NULL,
  "conversationId" TEXT NOT NULL,
  "uploaderId" TEXT NOT NULL,
  "fileName" VARCHAR(120) NOT NULL,
  "mimeType" VARCHAR(64) NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "objectKey" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ChatAttachment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ChatAttachment_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ChatAttachment_objectKey_key" ON "ChatAttachment"("objectKey");
CREATE INDEX "ChatAttachment_conversationId_uploaderId_createdAt_idx" ON "ChatAttachment"("conversationId", "uploaderId", "createdAt");

ALTER TABLE "Message"
  ADD COLUMN "type" "ChatMessageType" NOT NULL DEFAULT 'TEXT',
  ADD COLUMN "payload" JSONB,
  ADD COLUMN "attachmentId" TEXT;
CREATE UNIQUE INDEX "Message_attachmentId_key" ON "Message"("attachmentId");
ALTER TABLE "Message" ADD CONSTRAINT "Message_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "ChatAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "RoomWatch" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "key" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "hotelId" TEXT NOT NULL,
  "roomId" TEXT,
  "checkIn" TEXT NOT NULL,
  "checkOut" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "adults" INTEGER NOT NULL,
  "children" INTEGER NOT NULL,
  "baseline" DECIMAL(16,2),
  "target" DECIMAL(16,2),
  "currency" TEXT,
  "lastPrice" DECIMAL(16,2),
  "lastSentAt" TIMESTAMP(3),
  "state" TEXT NOT NULL DEFAULT 'ACTIVE',
  "nextCheckAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  UNIQUE ("userId", "key")
);
CREATE INDEX "RoomWatch_state_nextCheckAt_idx" ON "RoomWatch" ("state", "nextCheckAt");

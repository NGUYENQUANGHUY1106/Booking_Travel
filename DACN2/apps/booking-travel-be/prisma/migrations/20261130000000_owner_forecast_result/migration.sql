CREATE TABLE "OwnerForecastResult" (
  "id" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "hotelId" TEXT,
  "roomId" TEXT,
  "horizonStart" DATE NOT NULL,
  "horizonEnd" DATE NOT NULL,
  "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "dataAsOf" TIMESTAMP(3) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "version" VARCHAR(64) NOT NULL,
  "result" JSONB NOT NULL,
  CONSTRAINT "OwnerForecastResult_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OwnerForecastResult_ownerId_hotelId_roomId_horizonStart_horizonEnd_generatedAt_idx"
  ON "OwnerForecastResult"("ownerId", "hotelId", "roomId", "horizonStart", "horizonEnd", "generatedAt");
CREATE INDEX "OwnerForecastResult_expiresAt_idx" ON "OwnerForecastResult"("expiresAt");
ALTER TABLE "OwnerForecastResult" ADD CONSTRAINT "OwnerForecastResult_hotelId_fkey"
  FOREIGN KEY ("hotelId") REFERENCES "Hotel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

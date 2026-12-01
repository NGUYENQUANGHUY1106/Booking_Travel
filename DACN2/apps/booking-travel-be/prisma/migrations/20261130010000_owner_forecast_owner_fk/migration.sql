ALTER TABLE "OwnerForecastResult" ADD CONSTRAINT "OwnerForecastResult_ownerId_fkey"
  FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

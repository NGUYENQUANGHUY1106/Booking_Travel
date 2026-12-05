CREATE TABLE "ReviewHelpful" (
  "reviewId" TEXT NOT NULL REFERENCES "Review"("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("reviewId", "userId")
);
CREATE INDEX "ReviewHelpful_userId_idx" ON "ReviewHelpful" ("userId");

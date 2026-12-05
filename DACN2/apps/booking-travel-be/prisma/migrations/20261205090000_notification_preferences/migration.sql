CREATE TABLE "NotificationPreference" (
  "userId" TEXT PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE,
  "dealsInApp" BOOLEAN NOT NULL DEFAULT true,
  "dealsPush" BOOLEAN NOT NULL DEFAULT true,
  "roomAlertsInApp" BOOLEAN NOT NULL DEFAULT true,
  "roomAlertsPush" BOOLEAN NOT NULL DEFAULT true,
  "chatInApp" BOOLEAN NOT NULL DEFAULT true,
  "chatPush" BOOLEAN NOT NULL DEFAULT true
);

ALTER TABLE "User"
  ADD COLUMN "displayLanguage" TEXT NOT NULL DEFAULT 'vi',
  ADD COLUMN "displayCurrency" TEXT NOT NULL DEFAULT 'VND',
  ADD CONSTRAINT "User_displayLanguage_supported" CHECK ("displayLanguage" IN ('vi', 'en')),
  ADD CONSTRAINT "User_displayCurrency_supported" CHECK ("displayCurrency" IN ('VND', 'USD'));

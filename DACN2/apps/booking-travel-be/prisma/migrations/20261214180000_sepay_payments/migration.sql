ALTER TYPE "BookingPaymentMethod" ADD VALUE 'SEPAY';

ALTER TABLE "PaymentWebhookReceipt"
  ADD COLUMN "receivedAmount" DECIMAL(14,2),
  ADD COLUMN "paymentCode" TEXT,
  ADD COLUMN "occurredAt" TIMESTAMP(3);

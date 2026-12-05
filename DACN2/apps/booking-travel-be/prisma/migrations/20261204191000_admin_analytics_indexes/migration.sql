CREATE INDEX "User_createdAt_idx" ON "User"("createdAt");
CREATE INDEX "Payment_method_status_paidAt_idx" ON "Payment"("method", "status", "paidAt");
CREATE INDEX "Payment_method_status_succeededAt_idx" ON "Payment"("method", "status", "succeededAt");
CREATE INDEX "RefundRequest_status_completedAt_idx" ON "RefundRequest"("status", "completedAt");

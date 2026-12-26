-- Finance query indexes: keep ledger reads efficient as each school's data grows.
CREATE INDEX IF NOT EXISTS "FeeStructure_schoolId_classId_billUntil_idx" ON "FeeStructure"("schoolId", "classId", "billUntil");
CREATE INDEX IF NOT EXISTS "Invoice_schoolId_studentId_idx" ON "Invoice"("schoolId", "studentId");
CREATE INDEX IF NOT EXISTS "Payment_schoolId_paidAt_idx" ON "Payment"("schoolId", "paidAt");
CREATE INDEX IF NOT EXISTS "Payment_invoiceId_schoolId_idx" ON "Payment"("invoiceId", "schoolId");

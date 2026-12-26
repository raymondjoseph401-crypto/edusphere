CREATE TABLE "FeeStructure" ("id" TEXT PRIMARY KEY, "schoolId" TEXT NOT NULL REFERENCES "School"("id"), "classId" TEXT NOT NULL REFERENCES "Class"("id"), "title" TEXT NOT NULL, "term" TEXT NOT NULL, "academicYear" TEXT NOT NULL, "amount" INTEGER NOT NULL CHECK ("amount">0), "billUntil" TIMESTAMP(3) NOT NULL);
ALTER TABLE "FeeStructure" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "Invoice" ("id" TEXT PRIMARY KEY, "schoolId" TEXT NOT NULL REFERENCES "School"("id"), "feeId" TEXT NOT NULL REFERENCES "FeeStructure"("id"), "studentId" TEXT NOT NULL REFERENCES "Student"("id"), "title" TEXT NOT NULL, "amount" INTEGER NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
ALTER TABLE "Invoice" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "Payment" ("id" TEXT PRIMARY KEY, "schoolId" TEXT NOT NULL REFERENCES "School"("id"), "receiptNo" SERIAL, "invoiceId" TEXT NOT NULL REFERENCES "Invoice"("id"), "amount" INTEGER NOT NULL CHECK ("amount">0), "method" TEXT NOT NULL, "reference" TEXT NOT NULL, "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
ALTER TABLE "Payment" ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX "Invoice_feeId_studentId_key" ON "Invoice"("feeId","studentId");
CREATE UNIQUE INDEX "Payment_receiptNo_key" ON "Payment"("receiptNo");
CREATE UNIQUE INDEX "Payment_schoolId_reference_key" ON "Payment"("schoolId","reference");

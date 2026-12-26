CREATE TYPE "Role" AS ENUM ('CHIEF_ADMIN','SCHOOL_ADMIN','TEACHER','STUDENT','PARENT','ACCOUNTANT');
CREATE TYPE "ExamStatus" AS ENUM ('DRAFT','PUBLISHED');
CREATE TABLE "School" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "websiteConfig" JSONB,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE TABLE "User" (
  "id" TEXT PRIMARY KEY,
  "schoolId" TEXT,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "role" "Role" NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "studentId" TEXT
);
CREATE TABLE "Session" (
  "tokenHash" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE TABLE "Class" (
  "id" TEXT PRIMARY KEY,
  "schoolId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "stream" TEXT NOT NULL DEFAULT ''
);
CREATE TABLE "Student" (
  "id" TEXT PRIMARY KEY,
  "schoolId" TEXT NOT NULL,
  "admissionNo" TEXT NOT NULL,
  "fullName" TEXT NOT NULL,
  "classId" TEXT,
  "archived" BOOLEAN NOT NULL DEFAULT false,
  "studentCode" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE TABLE "Subject" (
  "id" TEXT PRIMARY KEY,
  "schoolId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL
);
CREATE TABLE "GradingScale" (
  "id" TEXT PRIMARY KEY,
  "schoolId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "scheme" TEXT NOT NULL,
  "bands" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "Exam" (
  "id" TEXT PRIMARY KEY,
  "schoolId" TEXT NOT NULL,
  "classId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "academicYear" TEXT NOT NULL,
  "term" TEXT NOT NULL,
  "gradingScaleId" TEXT,
  "rankingEnabled" BOOLEAN NOT NULL DEFAULT false,
  "gradingScheme" TEXT NOT NULL DEFAULT 'INTERNATIONAL',
  "status" "ExamStatus" NOT NULL DEFAULT 'DRAFT',
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "publishedAt" TIMESTAMP(3)
);
CREATE TABLE "ExamSubject" (
  "id" TEXT PRIMARY KEY,
  "examId" TEXT NOT NULL,
  "subjectId" TEXT NOT NULL,
  "maximumMark" DOUBLE PRECISION NOT NULL DEFAULT 100,
  "weight" DOUBLE PRECISION NOT NULL DEFAULT 1
);
CREATE TABLE "StudentScore" (
  "id" TEXT PRIMARY KEY,
  "examId" TEXT NOT NULL,
  "examSubjectId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "marks" DOUBLE PRECISION NOT NULL,
  "teacherComment" TEXT,
  "enteredById" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "SchoolDomain" (
  "id" TEXT PRIMARY KEY,
  "schoolId" TEXT NOT NULL,
  "hostname" TEXT NOT NULL,
  "isPrimary" BOOLEAN NOT NULL DEFAULT false,
  "verifiedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "PlatformControl" (
  "id" TEXT PRIMARY KEY DEFAULT 'platform',
  "chiefAdminId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "School_slug_key" ON "School"("slug");
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX "User_studentId_key" ON "User"("studentId");
CREATE UNIQUE INDEX "Class_schoolId_name_stream_key" ON "Class"("schoolId","name","stream");
CREATE UNIQUE INDEX "Class_id_schoolId_key" ON "Class"("id","schoolId");
CREATE UNIQUE INDEX "Student_schoolId_admissionNo_key" ON "Student"("schoolId","admissionNo");
CREATE UNIQUE INDEX "Student_schoolId_studentCode_key" ON "Student"("schoolId","studentCode");
CREATE UNIQUE INDEX "Subject_schoolId_name_key" ON "Subject"("schoolId","name");
CREATE UNIQUE INDEX "Subject_schoolId_code_key" ON "Subject"("schoolId","code");
CREATE UNIQUE INDEX "GradingScale_schoolId_name_key" ON "GradingScale"("schoolId","name");
CREATE UNIQUE INDEX "ExamSubject_examId_subjectId_key" ON "ExamSubject"("examId","subjectId");
CREATE UNIQUE INDEX "StudentScore_examSubjectId_studentId_key" ON "StudentScore"("examSubjectId","studentId");
CREATE UNIQUE INDEX "SchoolDomain_hostname_key" ON "SchoolDomain"("hostname");
CREATE UNIQUE INDEX "PlatformControl_chiefAdminId_key" ON "PlatformControl"("chiefAdminId");
CREATE INDEX "Session_userId_idx" ON "Session"("userId");
CREATE INDEX "Student_schoolId_archived_idx" ON "Student"("schoolId","archived");
CREATE INDEX "Student_classId_idx" ON "Student"("classId");
CREATE INDEX "Exam_schoolId_classId_status_idx" ON "Exam"("schoolId","classId","status");
CREATE INDEX "StudentScore_examId_studentId_idx" ON "StudentScore"("examId","studentId");
CREATE INDEX "SchoolDomain_schoolId_idx" ON "SchoolDomain"("schoolId");
ALTER TABLE "Class" ADD CONSTRAINT "Class_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Student" ADD CONSTRAINT "Student_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Subject" ADD CONSTRAINT "Subject_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GradingScale" ADD CONSTRAINT "GradingScale_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SchoolDomain" ADD CONSTRAINT "SchoolDomain_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "User" ADD CONSTRAINT "User_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "User" ADD CONSTRAINT "User_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Student" ADD CONSTRAINT "Student_classId_schoolId_fkey" FOREIGN KEY ("classId","schoolId") REFERENCES "Class"("id","schoolId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_gradingScaleId_fkey" FOREIGN KEY ("gradingScaleId") REFERENCES "GradingScale"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ExamSubject" ADD CONSTRAINT "ExamSubject_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExamSubject" ADD CONSTRAINT "ExamSubject_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StudentScore" ADD CONSTRAINT "StudentScore_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StudentScore" ADD CONSTRAINT "StudentScore_examSubjectId_fkey" FOREIGN KEY ("examSubjectId") REFERENCES "ExamSubject"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StudentScore" ADD CONSTRAINT "StudentScore_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StudentScore" ADD CONSTRAINT "StudentScore_enteredById_fkey" FOREIGN KEY ("enteredById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PlatformControl" ADD CONSTRAINT "PlatformControl_chiefAdminId_fkey" FOREIGN KEY ("chiefAdminId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "School" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Session" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Class" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Student" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Subject" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "GradingScale" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Exam" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ExamSubject" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StudentScore" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SchoolDomain" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PlatformControl" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;

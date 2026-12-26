-- EduSphere multi-tenant foundation. Existing schools are backfilled before slug becomes required.
ALTER TYPE "Role" RENAME VALUE 'SUPER_ADMIN' TO 'CHIEF_ADMIN';
ALTER TABLE "School" ADD COLUMN "slug" TEXT;
ALTER TABLE "School" ADD COLUMN "websiteConfig" JSONB;
UPDATE "School" SET "slug" = lower(regexp_replace(trim("name"), '[^a-zA-Z0-9]+', '-', 'g')) || '-' || substr(md5("id"), 1, 6) WHERE "slug" IS NULL;
ALTER TABLE "School" ALTER COLUMN "slug" SET NOT NULL;
CREATE UNIQUE INDEX "School_slug_key" ON "School"("slug");
CREATE TABLE "SchoolDomain" (
  "id" TEXT NOT NULL,
  "schoolId" TEXT NOT NULL,
  "hostname" TEXT NOT NULL,
  "isPrimary" BOOLEAN NOT NULL DEFAULT false,
  "verifiedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SchoolDomain_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SchoolDomain_hostname_key" ON "SchoolDomain"("hostname");
CREATE INDEX "SchoolDomain_schoolId_idx" ON "SchoolDomain"("schoolId");
ALTER TABLE "SchoolDomain" ADD CONSTRAINT "SchoolDomain_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE TABLE "PlatformControl" (
  "id" TEXT NOT NULL DEFAULT 'platform',
  "chiefAdminId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PlatformControl_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PlatformControl_chiefAdminId_key" ON "PlatformControl"("chiefAdminId");
ALTER TABLE "PlatformControl" ADD CONSTRAINT "PlatformControl_chiefAdminId_fkey" FOREIGN KEY ("chiefAdminId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

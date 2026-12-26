# EduSphere Phase 4 – Examinations & Results (Initial Implementation)

## Added
- Examination and subject Prisma models.
- School-scoped examination and subject APIs.
- Manual marks-entry grid with validation.
- CSV marks import (CSV can be exported from Excel).
- Weighted average calculations and starter grading bands for CBC, Kenya 8-4-4 and international A–F.
- Optional class rankings.
- Draft-to-published result workflow with completeness validation.
- Student portal account provisioning and EduSphere Student ID login.
- Student results page restricted to the authenticated student's published results.

## Not yet included
- Native `.xlsx` parsing (only CSV import is wired into this first build).
- School-specific grading-scale editor and official CBC competency/strand rubrics.
- PDF report-card generation and bulk export.
- Student forced-password-change and self-service recovery.
- Full score-change audit history and authorized post-publication correction workflow.
- Automated integration tests against PostgreSQL.

## Database update
Run from `server/`:

    npx prisma format
    npx prisma migrate dev --name phase4_initial
    npx prisma generate

# EduSphere combined package

This package combines the Control Centre project and the multi-tenant migration work.

## Merge decisions
- The Control Centre archive is the integration base because it contains the Control UI (`client/src/control.jsx`), tenant helper (`server/src/tenant.js`), tenant tests, and a baseline migration.
- Where both archives contained the same file, the Control Centre version was retained. It includes the Control Centre integration, school activation status, `DIRECT_URL`, and the test script.
- The multi-tenant migration SQL and school-status migration SQL are retained under `server/prisma/old_migrations/` for reference. They are deliberately NOT active migrations in the fresh-install migration chain.
- `server/prisma/migrations/000000000000_baseline/migration.sql` is the consolidated fresh-database baseline. It creates the current schema, including the multi-tenant and platform-control tables.

## Important database warning
Do not run `npm run db` or `npm run seed` against an existing database. `npm run db` invokes `prisma migrate dev` and may prompt for a reset when migration history differs. `npm run seed` writes records. Back up any existing database before any migration work.

For a genuinely new, empty database, follow `START_HERE.md`. Do not apply the baseline to a database that already contains tables. Existing installations need a separately reviewed, data-preserving migration plan; the archived migration SQL is not automatically safe to run against an arbitrary existing database.

## What was combined
- Multi-tenant school host resolution and access checks
- Single Chief Administrator / platform control centre
- School activation/suspension endpoint
- School website entry and control interface
- Tenant helper and tests
- Consolidated Prisma baseline and archived migration history

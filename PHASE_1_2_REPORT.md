# EduSphere: assessment and changes
Stack: React/Vite client, one Express file, Prisma/PostgreSQL.

## Fixed
- Startup crash: `chief` used `auth`, `allow` and `text` before they were defined.
- Login and sessions are now limited to the account's own school host.
- CSRF check now covers platform routes too.
- `admin.<school>` hostnames resolve; schools can be suspended.
- Publishing no longer counts marks from archived or moved students.

## Outstanding
- **A fresh database cannot be migrated:** the original base migrations are not in the ZIP.
- Confirm your database has every value of the `Role` enum.
- Exam, score and subject relations lack database-level same-school constraints.
- No MFA, password recovery, audit log or custom-domain verification.
- Website updates replace the whole config.
- Control Centre, website editor, parent and teacher portals are not built.
- `admin.<custom domain>` must be routed by your host.

## Run (back up the database first)
    cd server && npm ci && npm test
    npx prisma migrate deploy && npx prisma generate && npm run dev

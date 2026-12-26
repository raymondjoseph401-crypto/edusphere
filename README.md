# EduSphere: Phase 1 foundation + Phase 2 application shell

## Architecture
React (Vite) -> REST API (Express) -> Prisma -> PostgreSQL. One database shared by all schools; every school record carries schoolId.

## Folders
server/prisma (schema, seed) · server/src/index.js (API and login) · client/src (main.jsx screens, index.css design system)
Phase 3 splits these into routes/, features/ and components/.

## Database
Now: School, User, Session, Class, Student.
Added with their modules: Guardian, Teacher, Subject, Enrollment, AcademicYear, Term, Attendance, Assessment, Grade (CBC strands), Invoice, Payment, Announcement, Notification, AuditLog.

## Design system
Navy #0B2447, royal #2451B7, paper #F7F8FA, ink #1F2630, emerald #0F7A5A. Source Sans 3. Thin borders, small corners.

## Product direction
Commercial multi-tenant SaaS for Kenyan and international schools, with per-school subscriptions and a premium navy/white/blue enterprise visual identity. Subscription billing and platform administration are future product modules, not yet implemented.

## Phase 2 status
The application shell and school administrator overview have been implemented. The dashboard currently displays only student and class counts because those are the only operational counts supported by the current schema and API. Other metrics are intentionally marked as planned rather than fabricated. See `PHASE_2_PLAN.md` and `PHASE_2_CHANGELOG.md`.

## Roadmap
1 Foundation · 2 Layout and dashboard · 3 Students, teachers, academics, attendance · 4 Fees and communication · 5 Reports · 6 Testing, security review and production readiness

## Setup (Linux; needs Node 20+)
    sudo apt update && sudo apt install -y postgresql unzip
    sudo service postgresql start
    sudo -u postgres psql -c "CREATE ROLE edusphere LOGIN CREATEDB PASSWORD 'change-me';"
    sudo -u postgres createdb -O edusphere edusphere

    cd server
    cp .env.example .env      # set your own passwords in this file
    npm install
    npm run db -- --name init
    npm run seed
    npm run dev

Second terminal:

    cd client
    npm install
    npm run dev               # open http://localhost:5173

## Why these choices
- Login uses a random token in an httpOnly cookie, stored hashed in the database, so sign-out really ends the session.
- The server takes schoolId from the signed-in user, never from the browser. This keeps schools apart.
- A student can only be placed in a class of the same school (enforced by the database).

## Verification status
The original Phase 1 README reported a client build and server syntax check, but database, migration, login and API were not tested. Phase 2 verification is still pending: dependency installation was blocked in this environment by npm registry DNS/network failures. Do not treat the project as production-ready until the Phase 2 acceptance checks have been run locally against PostgreSQL.

## Phase 4 implementation: examinations and results (initial build)

Added to the existing React/Express/Prisma project:
- School-scoped subject catalogue and examination creation.
- Examination class, academic year, term, grading framework, subjects and optional ranking configuration.
- Draft marks entry with server-side validation and transactional upserts.
- CSV import (Excel can export a worksheet as CSV; native `.xlsx` workbook parsing is not yet included).
- Weighted percentage calculations, default CBC / Kenya 8-4-4 / international grade bands, and optional class positions.
- Draft/published result state; students only query published results.
- Admin action to provision a student portal account with a unique EduSphere student code and one-time temporary password.
- Student login accepts either email or EduSphere student code; student accounts can view their own published results.

### Apply the database changes
The Prisma schema has changed. From `server/`, run:

    npm install
    npx prisma format
    npx prisma migrate dev --name phase4_initial
    npx prisma generate

If this is an existing Phase 2 development database created without a committed migration history, use `npx prisma db push` instead of `migrate dev` to sync the schema, then run `npx prisma generate`. For a fresh database, use the migration command above. Then restart the API. Existing student records are preserved; student codes are generated when a new student is registered or when an admin provisions a portal account for an existing student.

### Important implementation limits
- The included grading bands are starter defaults, not a legally or academically approved universal standard. Before a school uses results operationally, configure and approve its exact grading thresholds and competency descriptors. The grading-scale model is present; a dedicated scale editor is a follow-up task.
- Spreadsheet import currently accepts CSV exported from Excel. Native `.xlsx` import, downloadable report-card PDFs, password-change flow, and parent/guardian recovery are follow-up tasks.
- Student account credentials are shown once at provisioning. Deliver them through a secure channel and require a password-change workflow before production deployment.
- Run the acceptance tests against PostgreSQL before deployment. This package has not been verified against a live database in this environment.

## Phase 5 finance module (initial implementation)

- School administrators and accountants can set up class fee structures; invoices are generated for active students on creation and by an hourly server-side billing job until the billing deadline.
- Authorized school finance users can record cash, bank, or M-Pesa payments against invoices. Overpayments are rejected, payment references are unique per school, and receipts are numbered when a payment record is successfully created.
- Finance users can review the school ledger and download a CSV export. Receipts and student fee statements are downloadable as PDFs.
- Students have a separate **My fees** portal view with their own invoices, payments, balances, downloadable statement, and receipts.
- Finance queries are scoped by the authenticated school and, for student routes, the student's own account.

**M-Pesa limitation:** this is manual M-Pesa payment recording only. Safaricom Daraja/STK Push, callback validation, idempotent callback processing, and automated reconciliation are not implemented. A receipt is created when an authorized finance user records a payment; it does not verify an M-Pesa transaction with Safaricom. Automated billing creates invoices, not automatic payment charges. Billing schedules, payment provider automation, and production acceptance testing remain follow-up work; see `PHASE_5_FINANCE_UPGRADE.md`.

## Multi-tenant architecture migration (Phase 5 foundation)

This build adds the first multi-tenant infrastructure layer on top of Phase 4:

- Every school has a unique `slug` and a `SchoolDomain` hostname registry.
- `*.EDUSPHERE_ROOT_DOMAIN` subdomains resolve to a school by slug. Custom hostnames resolve only when a domain record is marked verified.
- Public school website data is served by `GET /api/public/site`; the public homepage is rendered at `/` on a school hostname.
- `/portal` is the student/parent entry point. Student navigation is separated from school-administration navigation after authentication.
- `/school-admin` is the school staff sign-in entry point.
- `control.<root-domain>` is reserved for the Chief Administrator. The `PlatformControl` singleton binds the one designated account.
- School-owned API requests are checked against the authenticated user's `schoolId`; tenant-host requests additionally require that the user's school matches the hostname tenant.
- School administrators can update their own public website configuration through `GET/PATCH /api/school/website`. The Chief Administrator can provision schools and initiate custom-domain records.

### Migration and deployment

1. Back up the production PostgreSQL database.
2. Set `EDUSPHERE_ROOT_DOMAIN`, `EDUSPHERE_CONTROL_HOST`, `CLIENT_URL`, and `DATABASE_URL` in the server environment.
3. Apply the migration with `npx prisma migrate deploy`, then run `npx prisma generate`.
4. Existing school rows are backfilled with stable unique slugs by the migration. Review those generated slugs and update them before announcing school URLs if desired.
5. Configure wildcard DNS for `*.your-root-domain` to point to the application ingress, plus a separate DNS record for `control.your-root-domain`.
6. Set a long random `CHIEF_ADMIN_BOOTSTRAP_TOKEN`. Call `POST /api/platform/bootstrap-chief` once on the control host with header `x-bootstrap-token` and JSON `{ "name": "...", "email": "...", "password": "at-least-14-characters" }`.
7. Remove `CHIEF_ADMIN_BOOTSTRAP_TOKEN` from the deployment environment after successful bootstrap. There is no public Chief Administrator registration.
8. Add each custom hostname through the Chief Administrator API. The DNS ownership verification and TLS certificate issuance must be completed by the hosting/DNS layer before marking its `SchoolDomain.verifiedAt` timestamp; pending custom domains intentionally do not resolve to a tenant.
9. Configure HTTPS and secure cookies for all domains. In production, serve the platform control app only on the configured control hostname.

### Netlify + Render + Supabase deployment setup

The repository includes a Netlify build configuration (`netlify.toml`) and a Render Blueprint (`render.yaml`). Netlify serves the Vite client and proxies `/api/*` to `https://edusphere-api.onrender.com`; Render runs the Express API and applies Prisma migrations during its build. The Render service name must remain `edusphere-api` unless the Netlify proxy target is updated to match.

1. Create a new, empty Supabase project. In Supabase **Connect**, use the transaction pooler connection string (port `6543`, with `?pgbouncer=true`) for `DATABASE_URL`, and the session pooler connection string (port `5432`) for `DIRECT_URL`. The Prisma schema uses `DATABASE_URL` for application queries and `DIRECT_URL` for migrations.
2. In Netlify, import this GitHub repository. The build settings are read from `netlify.toml`; deploy once and note the assigned `*.netlify.app` hostname.
3. In Render, create a Blueprint from this repository and set the required environment values before the first build: Supabase `DATABASE_URL` and `DIRECT_URL`, `CLIENT_URL` to the Netlify URL (including `https://`), `EDUSPHERE_CONTROL_HOST` to the Netlify hostname, `EDUSPHERE_ROOT_DOMAIN` to a domain you own, and a long random `CHIEF_ADMIN_BOOTSTRAP_TOKEN`.
4. After Render deploys, verify `https://edusphere-api.onrender.com/api/health` returns `{"status":"ok","service":"edusphere-api"}`. The API trusts the Render proxy hop so tenant routing can use the original forwarded host.
5. Bootstrap the Chief Administrator once through the Netlify site’s `/api/platform/bootstrap-chief` endpoint, then remove the bootstrap token from Render.

Enter database connection strings only in Render's environment settings; do not commit them or send them in chat. Do not use the local demo credentials or seed data in production. Netlify and Render must both be configured before the application’s API-backed sign-in and school workflows work. A custom root domain and wildcard DNS are additionally required before school subdomains can be used; the Netlify hostname alone is suitable only for initial platform setup.

### Important migration boundary

This is an architecture foundation, not a finished production multi-tenant release. The current React build has a public school homepage shell and distinct student navigation, while the Chief Administrator user interface, domain ownership verification automation, custom-domain TLS automation, full school website editor, dedicated portal layouts, and end-to-end tenant-isolation tests remain to be completed. Do not expose it to real schools until those items are implemented and security-tested. Existing Phase 4 database records must be backed up before migration.

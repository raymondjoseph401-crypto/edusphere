# EduSphere — Phase 2 implementation plan

## Product decisions
- Market: Kenyan and international schools.
- Commercial model: recurring subscription per school.
- Positioning: premium enterprise SaaS.
- Visual system: navy `#0B2447`, royal blue `#2451B7`, white, paper `#F7F8FA`, ink `#1F2630`, emerald `#0F7A5A`.
- Existing stack retained: React 18, Vite, Express, Prisma and PostgreSQL.

## Phase 2 objective
Deliver the authenticated application shell and a responsive School Administrator overview that uses the existing database-backed dashboard API. This phase does not pretend that future modules are already implemented.

## Work packages

### P2.1 — Application shell (implemented)
- Premium branded login screen.
- Authenticated workspace layout.
- Collapsible desktop sidebar and mobile drawer.
- Workspace identity and current-user details.
- Navigation groups, breadcrumb and navigation filter.
- Sign-out action and request error feedback.
- Responsive layout and keyboard focus states.

### P2.2 — School overview (implemented)
- Greeting and current date.
- Student and class counts from the existing API.
- Clear unavailable states for teacher and fee metrics until those modules exist.
- Refresh action and API error state.
- School snapshot and implementation next steps.
- API health endpoint.

### P2.3 — Verification (pending environment)
- Install dependencies with `npm ci` in both `client` and `server`.
- Generate Prisma Client and apply migrations against a real PostgreSQL database.
- Seed a demo school using a strong locally configured password.
- Run frontend production build and server syntax checks.
- Verify login, `/api/auth/me`, dashboard counts, logout and unauthorized requests.
- Verify tenant isolation using two separate schools and their records.
- Run responsive checks at mobile, tablet and desktop widths.

## Current scope boundaries
- Students, teachers, classes CRUD, academics, attendance, finance, reports, notifications, subscriptions and super-admin management remain future modules.
- Navigation entries for future modules are explicitly marked as planned and show an informative placeholder rather than fake functionality.
- Teacher, parent, finance and attendance metrics are not fabricated.
- Existing Prisma data model remains intentionally small in Phase 2; no speculative migrations for all future modules.

## Detailed delivery sequence
1. Verify the existing Phase 1 runtime and database setup.
2. Complete the shell and responsive navigation.
3. Complete school administrator overview using real API data.
4. Validate session handling and error states.
5. Run build, API and tenant-isolation tests.
6. Freeze Phase 2 and begin Phase 3 domain design for student, teacher and academic workflows.

## Acceptance criteria
- Existing login flow remains functional.
- Authenticated user can identify the active school and role.
- School administrator sees real student and class totals for their own school only.
- Dashboard refreshes from the API and communicates failures clearly.
- Unimplemented modules are not presented as working features.
- Sidebar works on mobile and desktop.
- No frontend build errors or server syntax errors.
- Database migration and end-to-end checks are recorded before production claims are made.

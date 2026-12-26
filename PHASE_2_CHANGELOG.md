# Phase 2 changelog

## Implemented in this delivery
- Replaced the minimal authenticated home screen with a premium enterprise application shell.
- Added desktop sidebar, collapsible navigation, mobile navigation drawer, navigation filter and breadcrumb.
- Added redesigned login and loading states.
- Added administrator dashboard cards for the two metrics currently supported by the schema/API: active students and classes.
- Marked teacher and finance metrics as unavailable until their modules are built.
- Added school snapshot, next-step panel, refresh and API error handling.
- Added `/api/health` endpoint and dashboard response timestamp.
- Added indexes for common student tenant/archive and class lookups.
- Added Phase 2 scope, delivery sequence and acceptance criteria.

## Not yet verified
- PostgreSQL connection and Prisma migration.
- Login/session lifecycle against a running database.
- Browser end-to-end behaviour.
- Two-school tenant-isolation test.
- Production deployment.

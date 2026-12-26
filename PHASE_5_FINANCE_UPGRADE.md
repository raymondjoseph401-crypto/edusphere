# EduSphere Phase 5 — Finance Upgrade

## Implemented in this upgrade
- Finance summary metrics: billed, collected, outstanding, invoice count, payment count and collection rate.
- Accountant-specific navigation and access to finance workflows without granting access to student or examination administration.
- School-scoped class lookup for billing.
- Improved ledger aggregation with batched student/payment reads and per-invoice paid/balance values.
- Invoice search, payment history, payment method/reference visibility and receipt links.
- CSV export of the school's invoice ledger.
- Payment validation within a serializable database transaction, with retries for Prisma serialization conflicts.
- Student statement now includes paid amounts and balances.
- Receipt access remains restricted to the authenticated user's school and, for students, their own invoices.
- Added indexes for school-scoped finance queries.

## Important production limitations
- M-Pesa is still manual transaction entry. Live Safaricom Daraja STK Push, callback signature/validation, idempotency and automated reconciliation are not implemented.
- Accountant user provisioning and granular finance permissions are not part of this patch; an existing ACCOUNTANT account is required.
- The project has not been tested against a live PostgreSQL database or deployed hosting environment in this workspace.
- Database migration must be applied using the deployment pipeline (`npx prisma migrate deploy`) after backup and staging verification. Do not run `prisma migrate dev` or the seed script against production.

## Deploy
1. Commit and push the updated project.
2. Confirm the API service root directory is `server`.
3. Build command: `npm ci && npx prisma generate && npx prisma migrate deploy`.
4. Start command: `node src/index.js`.
5. Build the client from `client` using `npm ci && npm run build` and deploy the generated `dist` directory according to the existing hosting setup.
6. Test billing, partial payment, full settlement, duplicate references, overpayment rejection, student isolation and cross-school access on staging.

# Start here (use a NEW, empty Supabase project)
1. Copy `server/.env.example` to `server/.env`. From Supabase "Connect": DATABASE_URL = transaction pooler (port 6543, add `?pgbouncer=true`); DIRECT_URL = session pooler (port 5432).
2. Also set CLIENT_URL, CHIEF_ADMIN_BOOTSTRAP_TOKEN (long random).
3. `cd server && npm ci && npm test && npx prisma migrate deploy && npx prisma generate && npm run dev`
4. Create the one Chief Admin (Git Bash):
   `curl -X POST localhost:4000/api/platform/bootstrap-chief -H "x-bootstrap-token: YOUR_TOKEN" -H "Content-Type: application/json" -d '{"name":"Your Name","email":"you@example.com","password":"at-least-14-characters"}'`
   Then delete the token from `.env`.
5. `cd client && npm ci && npm run dev`, open http://localhost:5173/platform

Do not use this on a database that already has tables. Old migrations are kept in `prisma/old_migrations`.

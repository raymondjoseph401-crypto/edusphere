import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
const db = new PrismaClient();
const { SEED_EMAIL: email, SEED_PASSWORD: password } = process.env;
if (!email || !password || password.length < 12) throw new Error('Set SEED_EMAIL and a SEED_PASSWORD of 12+ characters in .env');
if (!(await db.user.findUnique({ where: { email: email.toLowerCase() } }))) {
  const school = await db.school.create({ data: { name: 'Demo School', slug: 'demo-school', domains: { create: { hostname: 'demo-school.edusphere.com', isPrimary: true, verifiedAt: new Date() } } } });
  await db.user.create({ data: { email: email.toLowerCase(), name: 'School Admin', role: 'SCHOOL_ADMIN',
    schoolId: school.id, passwordHash: await bcrypt.hash(password, 12) } });
}
await db.$disconnect();

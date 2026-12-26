import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookies from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { z } from 'zod';
import { PrismaClient } from '@prisma/client';
import { classifyHost, canAccess, originAllowed } from './tenant.js';
import { fees } from './fees.js';

const db = new PrismaClient();
const app = express();
app.set('trust proxy', 1);
const hash = (t) => crypto.createHash('sha256').update(t).digest('hex');
const cookie = { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production' };
const publicUser = (u) => ({ name: u.name, role: u.role, school: u.school?.name, studentId: u.studentId || null, studentCode: u.student?.studentCode || null });
// Passes async errors to the error handler at the bottom
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

app.use(helmet(), cors({ origin: process.env.CLIENT_URL, credentials: true }), express.json({ limit: '20kb' }), cookies());

// Tenant identity comes from the hostname only, never from a browser-supplied schoolId.
const rootDomain = (process.env.EDUSPHERE_ROOT_DOMAIN || 'edusphere.com').toLowerCase();
const controlHost = (process.env.EDUSPHERE_CONTROL_HOST || `control.${rootDomain}`).toLowerCase();
const production = process.env.NODE_ENV === 'production';
app.use(wrap(async (req, res, next) => {
  const h = classifyHost(String(req.hostname || '').toLowerCase(), rootDomain, controlHost);
  req.hostType = h.type;
  req.isPlatformHost = h.type === 'platform';
  if (h.type === 'subdomain') req.tenant = await db.school.findUnique({ where: { slug: h.slug } });
  if (h.type === 'custom') req.tenant = await db.school.findFirst({ where: { domains: { some: { hostname: h.hostname, verifiedAt: { not: null } } } } });
  if ((h.type === 'subdomain' || h.type === 'custom') && !req.tenant?.active) return res.status(404).json({ error: 'School website not found.' });
  next();
}));
const ctx = (req) => ({ type: req.hostType, tenantId: req.tenant?.id });
app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'edusphere-api' }));

// Public school website data: deliberately excludes private student/staff information.
app.get('/api/public/site', (req, res) => {
  if (!req.tenant) return res.status(404).json({ error: 'No school website is configured for this domain.' });
  const config = req.tenant.websiteConfig || {};
  res.json({ school: { id: req.tenant.id, name: req.tenant.name, slug: req.tenant.slug }, website: config });
});

const text = (max) => z.string().trim().min(1).max(max);
// CSRF: refuse state-changing requests sent from any other origin
app.use((req, res, next) => ['GET', 'HEAD', 'OPTIONS'].includes(req.method) || originAllowed(req.headers.origin, req.get('host'), process.env.CLIENT_URL)
  ? next() : res.status(403).json({ error: 'Request origin not allowed' }));

const auth = wrap(async (req, res, next) => {
  const token = req.cookies.sid;
  const session = token && await db.session.findUnique({
    where: { tokenHash: hash(token) }, include: { user: { include: { school: true, student: true } } } });
  if (!session || session.expiresAt < new Date()) return res.status(401).json({ error: 'Please sign in' });
  req.user = session.user;
  if (!canAccess(req.user, ctx(req), production)) return res.status(403).json({ error: 'This account cannot be used here.' });
  next();
});
const allow = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'You do not have access' });

// One-time Chief Administrator bootstrap. Disable the bootstrap secret after initial setup.
app.post('/api/platform/bootstrap-chief', rateLimit({ windowMs: 60 * 60 * 1000, limit: 3 }), wrap(async (req, res) => {
  if (!process.env.CHIEF_ADMIN_BOOTSTRAP_TOKEN || req.get('x-bootstrap-token') !== process.env.CHIEF_ADMIN_BOOTSTRAP_TOKEN)
    return res.status(403).json({ error: 'Platform bootstrap is not authorised.' });
  const input = z.object({ name: text(120), email: z.string().email().max(120), password: z.string().min(14).max(72) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Provide a name, valid email and password of at least 14 characters.' });
  if (await db.platformControl.findUnique({ where: { id: 'platform' } })) return res.status(409).json({ error: 'The Chief Administrator has already been configured.' });
  const user = await db.user.create({ data: { name: input.data.name, email: input.data.email.toLowerCase(), passwordHash: await bcrypt.hash(input.data.password, 12), role: 'CHIEF_ADMIN' } });
  await db.platformControl.create({ data: { id: 'platform', chiefAdminId: user.id } });
  res.status(201).json({ message: 'Chief Administrator configured. Remove the bootstrap token from the environment now.' });
}));
const chief = [auth, allow('CHIEF_ADMIN'), async (req, res, next) => {
  const control = await db.platformControl.findUnique({ where: { id: 'platform' } });
  if (!control || control.chiefAdminId !== req.user.id) return res.status(403).json({ error: 'Only the designated Chief Administrator may access platform controls.' });
  if (!req.isPlatformHost && process.env.NODE_ENV === 'production') return res.status(404).json({ error: 'Not found.' });
  next();
}];
app.get('/api/platform/schools', chief, wrap(async (req, res) => res.json(await db.school.findMany({ include: { domains: true, _count: { select: { users: true, students: true } } }, orderBy: { createdAt: 'desc' } }))));
app.post('/api/platform/schools', chief, wrap(async (req, res) => {
  const input = z.object({ name: text(120), slug: z.string().regex(/^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])?$/), primaryDomain: z.string().min(3).max(253).optional() }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Provide a school name, valid slug and optional custom domain.' });
  const school = await db.school.create({ data: { name: input.data.name, slug: input.data.slug, domains: { create: [{ hostname: `${input.data.slug}.${rootDomain}`, isPrimary: true, verifiedAt: new Date() }, ...(input.data.primaryDomain ? [{ hostname: input.data.primaryDomain.toLowerCase(), isPrimary: false }] : [])] } }, include: { domains: true } });
  res.status(201).json(school);
}));
app.patch('/api/platform/schools/:id/website', chief, wrap(async (req, res) => {
  const websiteConfig = z.object({ tagline: z.string().max(180).optional(), logoUrl: z.string().url().max(500).optional(), primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(), secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(), about: z.string().max(5000).optional(), contactEmail: z.string().email().optional(), phone: z.string().max(40).optional(), address: z.string().max(300).optional(), announcements: z.array(z.object({ title: text(120), body: z.string().max(1000) })).max(20).optional() }).safeParse(req.body);
  if (!websiteConfig.success) return res.status(400).json({ error: 'Website settings are invalid.' });
  const result = await db.school.updateMany({ where: { id: req.params.id }, data: { websiteConfig: websiteConfig.data } });
  if (!result.count) return res.status(404).json({ error: 'School not found.' });
  res.json({ updated: true });
}));
app.patch('/api/platform/schools/:id/status', chief, wrap(async (req, res) => {
  const input = z.object({ active: z.boolean() }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Send active as true or false.' });
  const { count } = await db.school.updateMany({ where: { id: req.params.id }, data: input.data });
  res.status(count ? 204 : 404).end();
}));
app.post('/api/platform/schools/:id/domains', chief, wrap(async (req, res) => {
  const input = z.object({ hostname: z.string().min(3).max(253).transform(v => v.toLowerCase()) }).safeParse(req.body);
  if (!input.success || input.data.hostname.includes('/') || input.data.hostname.includes(' ')) return res.status(400).json({ error: 'Enter a valid hostname without a URL path.' });
  const school = await db.school.findUnique({ where: { id: req.params.id } }); if (!school) return res.status(404).json({ error: 'School not found.' });
  const domain = await db.schoolDomain.create({ data: { schoolId: school.id, hostname: input.data.hostname } });
  res.status(201).json({ ...domain, verificationRequired: true, dnsInstruction: 'Point this hostname to the EduSphere hosting target, then verify ownership before setting verifiedAt.' });
}));

const Login = z.object({ email: z.string().min(1).max(120), password: z.string().min(1).max(72) });
app.post('/api/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10 }), wrap(async (req, res) => {
  const input = Login.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Enter a valid email and password' });
  const identifier = input.data.email.trim();
  const user = await db.user.findFirst({ where: { OR: [{ email: identifier.toLowerCase() }, { student: { studentCode: identifier.toUpperCase(), ...(req.tenant && { schoolId: req.tenant.id }) } }] }, include: { school: true, student: true } });
  if (!user || !(await bcrypt.compare(input.data.password, user.passwordHash)) || !canAccess(user, ctx(req), production))
    return res.status(401).json({ error: 'Email or password is incorrect' });
  const token = crypto.randomBytes(32).toString('hex');
  const maxAge = 8 * 60 * 60 * 1000;
  await db.session.create({ data: { tokenHash: hash(token), userId: user.id, expiresAt: new Date(Date.now() + maxAge) } });
  res.cookie('sid', token, { ...cookie, maxAge }).json(publicUser(user));
}));
app.post('/api/auth/logout', auth, wrap(async (req, res) => {
  await db.session.delete({ where: { tokenHash: hash(req.cookies.sid) } });
  res.clearCookie('sid', cookie).status(204).end();
}));
app.get('/api/auth/me', auth, (req, res) => res.json(publicUser(req.user)));
// Every school query filters by the signed-in user's schoolId, never one sent by the browser
app.get('/api/dashboard', auth, allow('SCHOOL_ADMIN'), wrap(async (req, res) => {
  const schoolId = req.user.schoolId;
  if (!schoolId) return res.status(403).json({ error: 'A school workspace is required' });
  const [students, classes] = await Promise.all([
    db.student.count({ where: { schoolId, archived: false } }),
    db.class.count({ where: { schoolId } }),
  ]);
  res.json({ students, classes, generatedAt: new Date().toISOString() });
}));
const admin = [auth, allow('SCHOOL_ADMIN'), (req, res, next) =>
  !req.user.schoolId ? res.status(403).json({ error: 'A school workspace is required' }) : req.tenant && req.tenant.id !== req.user.schoolId ? res.status(403).json({ error: 'This account belongs to a different school.' }) : next()];
app.get('/api/school/website', admin, wrap(async (req,res)=>{ const school=await db.school.findUnique({where:{id:req.user.schoolId},select:{name:true,slug:true,websiteConfig:true,domains:{select:{hostname:true,isPrimary:true,verifiedAt:true}}}}); res.json(school); }));
app.patch('/api/school/website', admin, wrap(async (req,res)=>{
  const input=z.object({tagline:z.string().max(180).optional(),logoUrl:z.string().url().max(500).optional(),primaryColor:z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),secondaryColor:z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),about:z.string().max(5000).optional(),contactEmail:z.string().email().optional(),phone:z.string().max(40).optional(),address:z.string().max(300).optional(),announcements:z.array(z.object({title:text(120),body:z.string().max(1000)})).max(20).optional()}).safeParse(req.body);
  if(!input.success)return res.status(400).json({error:'Website settings are invalid.'});
  const school=await db.school.update({where:{id:req.user.schoolId},data:{websiteConfig:input.data},select:{name:true,slug:true,websiteConfig:true}}); res.json(school);
}));
const StudentInput = z.object({ admissionNo: text(30), fullName: text(120), classId: z.string().max(40).nullable() });
const ClassInput = z.object({ name: text(40), stream: z.string().trim().max(40).default('') });
const parse = (schema, body, res) => {
  const r = schema.safeParse(body);
  if (!r.success) res.status(400).json({ error: 'Check the form fields and try again' });
  return r.success ? r.data : null;
};

app.get('/api/classes', admin, wrap(async (req, res) =>
  res.json(await db.class.findMany({ where: { schoolId: req.user.schoolId }, orderBy: [{ name: 'asc' }, { stream: 'asc' }] }))));
app.post('/api/classes', admin, wrap(async (req, res) => {
  const data = parse(ClassInput, req.body, res);
  if (data) res.status(201).json(await db.class.create({ data: { ...data, schoolId: req.user.schoolId } }));
}));

app.get('/api/students', admin, wrap(async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 80);
  const page = Math.min(Math.max(parseInt(req.query.page, 10) || 1, 1), 10000);
  const where = { schoolId: req.user.schoolId, archived: req.query.archived === 'true',
    ...(q && { OR: ['fullName', 'admissionNo'].map((k) => ({ [k]: { contains: q, mode: 'insensitive' } })) }) };
  const [items, total] = await Promise.all([
    db.student.findMany({ where, include: { class: true }, orderBy: [{ fullName: 'asc' }, { id: 'asc' }], skip: (page - 1) * 20, take: 20 }),
    db.student.count({ where }),
  ]);
  res.json({ items, total, page, pages: Math.max(Math.ceil(total / 20), 1) });
}));
app.post('/api/students', admin, wrap(async (req, res) => {
  const data = parse(StudentInput, req.body, res);
  if (data) res.status(201).json(await db.student.create({ data: { ...data, schoolId: req.user.schoolId, studentCode: `ES-${crypto.randomBytes(4).toString('hex').toUpperCase()}` } }));
}));

// Examinations & results: all reads/writes are scoped to the authenticated school.
const SubjectInput = z.object({ name: text(80), code: text(20) });
app.get('/api/subjects', admin, wrap(async (req, res) => res.json(await db.subject.findMany({ where: { schoolId: req.user.schoolId }, orderBy: { name: 'asc' } }))));
app.post('/api/subjects', admin, wrap(async (req, res) => {
  const data = parse(SubjectInput, req.body, res); if (!data) return;
  res.status(201).json(await db.subject.create({ data: { ...data, schoolId: req.user.schoolId } }));
}));
const ExamInput = z.object({ title: text(100), classId: text(40), academicYear: text(20), term: text(30), gradingScheme: z.enum(['CBC','KENYA_844','INTERNATIONAL']), rankingEnabled: z.boolean().default(false), subjects: z.array(z.object({ subjectId: text(40), maximumMark: z.number().positive().max(10000), weight: z.number().positive().max(100) })).min(1).max(40) });
const defaultBands = {
  INTERNATIONAL: [{min:90,grade:'A'},{min:80,grade:'B'},{min:70,grade:'C'},{min:60,grade:'D'},{min:0,grade:'F'}],
  KENYA_844: [{min:80,grade:'A'},{min:75,grade:'A-'},{min:70,grade:'B+'},{min:65,grade:'B'},{min:60,grade:'B-'},{min:55,grade:'C+'},{min:50,grade:'C'},{min:45,grade:'C-'},{min:40,grade:'D+'},{min:35,grade:'D'},{min:30,grade:'D-'},{min:0,grade:'E'}],
  CBC: [{min:80,grade:'Exceeding Expectations'},{min:60,grade:'Meeting Expectations'},{min:40,grade:'Approaching Expectations'},{min:0,grade:'Below Expectations'}]
};
const gradeFor = (pct, scheme) => defaultBands[scheme].find(b => pct >= b.min)?.grade || '—';
app.get('/api/exams', admin, wrap(async (req,res) => {
  const exams = await db.exam.findMany({ where:{schoolId:req.user.schoolId}, include:{ class:true, subjects:{include:{subject:true}}, _count:{select:{scores:true}} }, orderBy:{createdAt:'desc'} });
  res.json(exams);
}));
app.post('/api/exams', admin, wrap(async (req,res) => {
  const data = parse(ExamInput, req.body, res); if (!data) return;
  const cls = await db.class.findFirst({where:{id:data.classId,schoolId:req.user.schoolId}});
  const subjects = await db.subject.findMany({where:{id:{in:data.subjects.map(x=>x.subjectId)},schoolId:req.user.schoolId}});
  if (!cls || subjects.length !== data.subjects.length) return res.status(400).json({error:'Choose a class and subjects belonging to your school.'});
  const exam = await db.exam.create({data:{schoolId:req.user.schoolId,classId:data.classId,title:data.title,academicYear:data.academicYear,term:data.term,rankingEnabled:data.rankingEnabled,gradingScheme:data.gradingScheme,createdById:req.user.id,subjects:{create:data.subjects}},include:{class:true,subjects:{include:{subject:true}}}});
  res.status(201).json(exam);
}));
app.get('/api/exams/:id/results', admin, wrap(async(req,res)=>{
  const exam = await db.exam.findFirst({where:{id:req.params.id,schoolId:req.user.schoolId},include:{class:true,subjects:{include:{subject:true,scores:{include:{student:true}}}}}});
  if(!exam) return res.status(404).json({error:'Examination not found'});
  const students = await db.student.findMany({where:{schoolId:req.user.schoolId,classId:exam.classId,archived:false},orderBy:{fullName:'asc'}});
  const rows = students.map(student=>{
    const marks = exam.subjects.map(es=>{const score=es.scores.find(x=>x.studentId===student.id);return {examSubjectId:es.id,subjectId:es.subjectId,subject:es.subject.name,marks:score?.marks ?? null,maximumMark:es.maximumMark,weight:es.weight};});
    const completed=marks.filter(m=>m.marks!==null); const weighted=completed.reduce((a,m)=>a+(m.marks/m.maximumMark*100)*m.weight,0); const weights=completed.reduce((a,m)=>a+m.weight,0); const average=weights?weighted/weights:null;
    return {studentId:student.id,studentCode:student.studentCode,admissionNo:student.admissionNo,fullName:student.fullName,marks,average:average===null?null:Number(average.toFixed(2)),grade:average===null?null:gradeFor(average,exam.gradingScheme||'INTERNATIONAL')};
  });
  const ranked = exam.rankingEnabled ? [...rows].filter(r=>r.average!==null).sort((a,b)=>b.average-a.average).reduce((a,r,i)=>({...a,[r.studentId]:i+1}),{}) : {};
  res.json({exam,rows:rows.map(r=>({...r,position:ranked[r.studentId]||null}))});
}));
const ScoresInput = z.object({scores:z.array(z.object({studentId:text(40),examSubjectId:text(40),marks:z.number().min(0).max(10000)})).min(1).max(5000)});
app.put('/api/exams/:id/scores', admin, wrap(async(req,res)=>{
  const data=parse(ScoresInput,req.body,res); if(!data)return;
  const exam=await db.exam.findFirst({where:{id:req.params.id,schoolId:req.user.schoolId},include:{subjects:true}});
  if(!exam)return res.status(404).json({error:'Examination not found'});
  if(exam.status==='PUBLISHED')return res.status(409).json({error:'Published results are locked. Unpublish or authorize a correction first.'});
  const subjects=new Map(exam.subjects.map(s=>[s.id,s]));
  const students=await db.student.findMany({where:{id:{in:data.scores.map(s=>s.studentId)},schoolId:req.user.schoolId,classId:exam.classId,archived:false},select:{id:true}});
  const validStudents=new Set(students.map(s=>s.id));
  for(const score of data.scores){const subject=subjects.get(score.examSubjectId);if(!subject||!validStudents.has(score.studentId))return res.status(400).json({error:'A score references a student or subject outside this examination.'});if(score.marks>subject.maximumMark)return res.status(400).json({error:`Marks cannot exceed ${subject.maximumMark} for this subject.`});}
  await db.$transaction(data.scores.map(s=>db.studentScore.upsert({where:{examSubjectId_studentId:{examSubjectId:s.examSubjectId,studentId:s.studentId}},create:{...s,examId:exam.id,enteredById:req.user.id},update:{marks:s.marks,enteredById:req.user.id}})));
  res.json({saved:data.scores.length});
}));
app.post('/api/exams/:id/publish', admin, wrap(async(req,res)=>{
  const exam=await db.exam.findFirst({where:{id:req.params.id,schoolId:req.user.schoolId},include:{subjects:true}});
  if(!exam)return res.status(404).json({error:'Examination not found'});
  const studentCount=await db.student.count({where:{schoolId:req.user.schoolId,classId:exam.classId,archived:false}});
  const scoreCount=await db.studentScore.count({where:{examId:exam.id,student:{schoolId:req.user.schoolId,classId:exam.classId,archived:false}}});
  const expectedCount=studentCount*exam.subjects.length;
  if(!scoreCount||!studentCount)return res.status(400).json({error:'Enter student scores before publishing.'});
  if(scoreCount<expectedCount)return res.status(400).json({error:`Results are incomplete: ${scoreCount} of ${expectedCount} student-subject marks have been entered.`});
  const updated=await db.exam.update({where:{id:exam.id},data:{status:'PUBLISHED',publishedAt:new Date()}});
  res.json({status:updated.status,publishedAt:updated.publishedAt});
}));
app.get('/api/student/results', auth, allow('STUDENT'), wrap(async(req,res)=>{
  if(!req.user.studentId)return res.status(403).json({error:'This account is not linked to a student record.'});
  const exams=await db.exam.findMany({where:{schoolId:req.user.schoolId,status:'PUBLISHED',scores:{some:{studentId:req.user.studentId}}},include:{class:true,subjects:{include:{subject:true,scores:{where:{studentId:req.user.studentId}}}}},orderBy:{publishedAt:'desc'}});
  res.json(exams.map(exam=>{const marks=exam.subjects.map(es=>({subject:es.subject.name,marks:es.scores[0]?.marks??null,maximumMark:es.maximumMark,weight:es.weight}));const completed=marks.filter(m=>m.marks!==null);const average=completed.length?Number((completed.reduce((a,m)=>a+m.marks/m.maximumMark*100*m.weight,0)/completed.reduce((a,m)=>a+m.weight,0)).toFixed(2)):null;return {id:exam.id,title:exam.title,academicYear:exam.academicYear,term:exam.term,class:exam.class.name,marks,average,grade:average===null?null:gradeFor(average,exam.gradingScheme||'INTERNATIONAL'),publishedAt:exam.publishedAt};}));
}));

app.post('/api/students/:id/account', admin, wrap(async(req,res)=>{
  const student=await db.student.findFirst({where:{id:req.params.id,schoolId:req.user.schoolId,archived:false},include:{user:true}});
  if(!student)return res.status(404).json({error:'Student not found'});
  if(student.user)return res.status(409).json({error:'This student already has a portal account.'});
  const studentCode=student.studentCode||`ES-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const temporaryPassword=crypto.randomBytes(6).toString('base64url');
  const passwordHash=await bcrypt.hash(temporaryPassword,12);
  await db.$transaction(async tx=>{
    await tx.student.update({where:{id:student.id},data:{studentCode}});
    await tx.user.create({data:{schoolId:req.user.schoolId,name:student.fullName,email:`${student.id}@students.edusphere.local`,passwordHash,role:'STUDENT',studentId:student.id}});
  });
  res.status(201).json({studentCode,temporaryPassword,message:'Share these credentials securely. The student should change the password after signing in.'});
}));
app.patch('/api/students/:id', admin, wrap(async (req, res) => {
  const data = parse(StudentInput.partial().extend({ archived: z.boolean().optional() }), req.body, res);
  if (!data) return;
  // Matching on schoolId as well as id stops one school editing another's student
  const { count } = await db.student.updateMany({ where: { id: req.params.id, schoolId: req.user.schoolId }, data });
  if (!count) return res.status(404).json({ error: 'Student not found' });
  res.status(204).end();
}));

fees(app, { db, wrap, auth, allow });

app.use((err, req, res, next) => {
  if (err.code === 'P2002') return res.status(409).json({ error: 'That record already exists' });
  if (err.code === 'P2003') return res.status(400).json({ error: 'Choose a class from your school' }); console.error(err); res.status(500).json({ error: 'Something went wrong. Try again.' }); });
app.listen(process.env.PORT || 4000, () => console.log('API ready'));

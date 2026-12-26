import { z } from 'zod';
import { pdf } from './pdf.js';
const s = z.string().trim().min(1).max(80);
const money = z.coerce.number().int().positive().max(100_000_000);
const Fee = z.object({ classId: s, title: s, term: s, academicYear: s, amount: money, billUntil: z.coerce.date() });
const Pay = z.object({ invoiceId: s, amount: money, method: z.enum(['CASH', 'BANK', 'MPESA']), reference: z.string().trim().min(1).max(100) });
const receipt = (n) => `RCT-${String(n).padStart(6, '0')}`;
const csvCell = (v) => {
  const text = String(v ?? '');
  const safe = /^[\t\r ]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
};
export function fees(app, { db, wrap, auth, allow }) {
  const requireSchool = (req, res, next) => req.user.schoolId
    ? next() : res.status(403).json({ error: 'A school workspace is required.' });
  const finance = [auth, allow('SCHOOL_ADMIN', 'ACCOUNTANT'), requireSchool];
  const student = [auth, allow('STUDENT'), requireSchool, (req, res, next) => req.user.studentId
    ? next() : res.status(403).json({ error: 'A student account is required.' })];
  async function bill(where = {}) {
    const structures = await db.feeStructure.findMany({ where: { ...where, billUntil: { gte: new Date() } } });
    for (const f of structures) {
      const students = await db.student.findMany({ where: { schoolId: f.schoolId, classId: f.classId, archived: false }, select: { id: true } });
      if (students.length) await db.invoice.createMany({ skipDuplicates: true, data: students.map((x) => ({ schoolId: f.schoolId, feeId: f.id, studentId: x.id, title: `${f.title} (${f.term} ${f.academicYear})`, amount: f.amount })) });
    }
  }
  const timer = setInterval(() => bill().catch((e) => console.error('Scheduled fee billing failed:', e)), 3600_000); timer.unref?.();
  async function ledger(where) {
    const invoices = await db.invoice.findMany({ where, orderBy: { createdAt: 'asc' } });
    if (!invoices.length) return { invoices: [], payments: [] };
    const ids = invoices.map((i) => i.id);
    const [payments, students] = await Promise.all([
      db.payment.findMany({ where: { schoolId: where.schoolId, invoiceId: { in: ids } }, orderBy: { paidAt: 'desc' } }),
      db.student.findMany({ where: { schoolId: where.schoolId, id: { in: invoices.map((i) => i.studentId) } }, select: { id: true, fullName: true, admissionNo: true } }),
    ]);
    const paid = new Map(); for (const p of payments) paid.set(p.invoiceId, (paid.get(p.invoiceId) || 0) + p.amount);
    const byId = new Map(students.map((x) => [x.id, x]));
    return { invoices: invoices.map((i) => ({ ...i, student: byId.get(i.studentId)?.fullName || 'Unknown student', admissionNo: byId.get(i.studentId)?.admissionNo || '', paid: paid.get(i.id) || 0, balance: i.amount - (paid.get(i.id) || 0) })), payments: payments.map((p) => ({ ...p, receipt: receipt(p.receiptNo) })) };
  }
  const own = (req) => ({ schoolId: req.user.schoolId, studentId: req.user.studentId || 'none' });
  app.get('/api/fees/classes', finance, wrap(async (req, res) => res.json(await db.class.findMany({ where: { schoolId: req.user.schoolId }, orderBy: [{ name: 'asc' }, { stream: 'asc' }] }))));
  app.get('/api/fees', finance, wrap(async (req, res) => {
    const data = await ledger({ schoolId: req.user.schoolId });
    const totalBilled = data.invoices.reduce((a, i) => a + i.amount, 0), totalCollected = data.payments.reduce((a, p) => a + p.amount, 0), totalOutstanding = data.invoices.reduce((a, i) => a + i.balance, 0);
    res.json({ ...data, summary: { totalBilled, totalCollected, totalOutstanding, invoiceCount: data.invoices.length, paymentCount: data.payments.length, collectionRate: totalBilled ? Math.round(totalCollected / totalBilled * 10000) / 100 : 0 } });
  }));
  app.get('/api/fees/export.csv', finance, wrap(async (req, res) => {
    const data = await ledger({ schoolId: req.user.schoolId });
    const rows = [['Admission No', 'Student', 'Invoice', 'Billed (KES)', 'Paid (KES)', 'Balance (KES)'], ...data.invoices.map((i) => [i.admissionNo, i.student, i.title, i.amount, i.paid, i.balance])];
    res.type('text/csv').attachment('edusphere-fees-ledger.csv').send(rows.map((r) => r.map(csvCell).join(',')).join('\r\n'));
  }));
  app.post('/api/fees', finance, wrap(async (req, res) => {
    const d = Fee.safeParse(req.body); if (!d.success) return res.status(400).json({ error: 'Check the fee details.' });
    const schoolId = req.user.schoolId;
    if (!(await db.class.findFirst({ where: { id: d.data.classId, schoolId } }))) return res.status(404).json({ error: 'Class not found in this school.' });
    d.data.billUntil.setUTCHours(23, 59, 59, 999);
    const f = await db.feeStructure.create({ data: { ...d.data, schoolId } }); await bill({ id: f.id, schoolId }); res.status(201).json(f);
  }));
  app.post('/api/fees/payments', finance, wrap(async (req, res) => {
    const d = Pay.safeParse(req.body); if (!d.success) return res.status(400).json({ error: 'Check the payment details.' });
    let payment;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        payment = await db.$transaction(async (tx) => {
          const inv = await tx.invoice.findFirst({ where: { id: d.data.invoiceId, schoolId: req.user.schoolId } }); if (!inv) return null;
          const paid = await tx.payment.aggregate({ where: { invoiceId: inv.id, schoolId: req.user.schoolId }, _sum: { amount: true } });
          if (d.data.amount > inv.amount - (paid._sum.amount || 0)) return null;
          return tx.payment.create({ data: { ...d.data, schoolId: req.user.schoolId } });
        }, { isolationLevel: 'Serializable' }); break;
      } catch (e) { if (e.code !== 'P2034' || attempt === 2) throw e; }
    }
    if (!payment) return res.status(400).json({ error: 'Invoice not found, or the amount exceeds its outstanding balance.' });
    res.status(201).json({ id: payment.id, receipt: receipt(payment.receiptNo) });
  }));
  app.get('/api/student/fees', student, wrap(async (req, res) => { await bill({ schoolId: req.user.schoolId }); res.json(await ledger(own(req))); }));
  app.get('/api/student/fees/statement.pdf', student, wrap(async (req, res) => {
    const { invoices, payments } = await ledger(own(req));
    res.attachment('fee-statement.pdf').send(pdf(['FEE STATEMENT', req.user.name, new Date().toDateString(), '', 'CHARGES', ...invoices.map((i) => `${i.title}: KES ${i.amount}, paid ${i.paid}, balance ${i.balance}`), '', 'PAYMENTS', ...payments.map((p) => `${p.paidAt.toISOString().slice(0, 10)}  ${p.receipt}  KES ${p.amount}`), '', `TOTAL BALANCE: KES ${invoices.reduce((a, i) => a + i.balance, 0)}`]));
  }));
  app.get('/api/receipts/:id.pdf', auth, allow('STUDENT', 'SCHOOL_ADMIN', 'ACCOUNTANT'), requireSchool, wrap(async (req, res) => {
    const p = await db.payment.findFirst({ where: { id: req.params.id, schoolId: req.user.schoolId } });
    const inv = p && await db.invoice.findFirst({ where: { id: p.invoiceId, schoolId: req.user.schoolId, ...(req.user.role === 'STUDENT' ? own(req) : {}) } });
    if (!inv) return res.status(404).json({ error: 'Receipt not found.' });
    const st = await db.student.findFirst({ where: { id: inv.studentId, schoolId: inv.schoolId } });
    res.attachment(`${receipt(p.receiptNo)}.pdf`).send(pdf(['OFFICIAL RECEIPT', receipt(p.receiptNo), `School: ${req.user.school?.name || 'EduSphere School'}`, `Student: ${st?.fullName} (${st?.admissionNo})`, `For: ${inv.title}`, `Amount: KES ${p.amount}`, `Method: ${p.method}  Ref: ${p.reference}`, `Date: ${p.paidAt.toDateString()}`]));
  }));
}

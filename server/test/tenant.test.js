import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyHost, canAccess, originAllowed } from '../src/tenant.js';
const h = (x) => classifyHost(x, 'edusphere.com', 'control.edusphere.com');
test('hosts', () => {
  assert.equal(h('control.edusphere.com').type, 'platform');
  assert.equal(h('www.edusphere.com').type, 'root');
  assert.equal(h('admin.green.edusphere.com').slug, 'green');
  assert.equal(h('www.green.ac.ke').type, 'custom');
});
test('two schools stay isolated', () => {
  const u = { role: 'SCHOOL_ADMIN', schoolId: 'A' };
  assert.ok(canAccess(u, { type: 'subdomain', tenantId: 'A' }, true));
  assert.ok(!canAccess(u, { type: 'subdomain', tenantId: 'B' }, true));
  assert.ok(!canAccess(u, { type: 'platform' }, true));
  assert.ok(!canAccess({ ...u, school: { active: false } }, { type: 'subdomain', tenantId: 'A' }, true));
  assert.ok(!canAccess({ role: 'CHIEF_ADMIN' }, { type: 'subdomain', tenantId: 'A' }, true));
});
test('origins', () => {
  assert.ok(originAllowed('https://control.edusphere.com', 'control.edusphere.com'));
  assert.ok(!originAllowed('https://green.edusphere.com', 'control.edusphere.com'));
});

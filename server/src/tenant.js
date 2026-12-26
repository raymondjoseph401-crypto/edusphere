// Pure tenancy rules, kept free of Express/Prisma so they can be tested.
export function classifyHost(host, root, control) {
  if (host === control) return { type: 'platform' };
  if (host === 'localhost' || host === '127.0.0.1') return { type: 'local' };
  if (host === root || host === `www.${root}`) return { type: 'root' };
  if (host.endsWith(`.${root}`)) return { type: 'subdomain', slug: host.slice(0, -root.length - 1).replace(/^admin\./, '') };
  return { type: 'custom', hostname: host.replace(/^admin\./, '') };
}
export function canAccess(user, { type, tenantId }, production) {
  if (type === 'local' && !production) return true;
  if (user.role === 'CHIEF_ADMIN') return type === 'platform';
  return !!user.schoolId && user.schoolId === tenantId && user.school?.active !== false;
}
export function originAllowed(origin, host, clientUrl) {
  if (!origin || origin === clientUrl) return true;
  try { return new URL(origin).host === host; } catch { return false; }
}

import * as fs from 'fs';
import * as path from 'path';
import { hasAccess, ACCESS, type AccessPrincipal } from './access';

/**
 * Two things are tested here, and the second is the one that matters.
 *
 * `hasAccess` decides a user's access two different ways. A user who holds a DB
 * role is judged on permission codes; a user who holds none is judged on the
 * legacy `User.role` enum, which is what those endpoints allowed before the
 * permission matrix existed. Check only `permissions` and the app hides screens
 * from exactly the users who are still authorised by the old enum.
 *
 * And this file is a *copy* of backend/src/auth/access.ts. Its own header says
 * "keep this table in step" — which is a comment, and comments do not fail a
 * build. If the backend tightens a rule and this copy is not updated, the app
 * offers a worker a screen whose every call returns 403; if the backend relaxes
 * one, the app hides a screen the worker is entitled to. The drift test below
 * reads both files and compares them.
 */

const legacy = (role: string): AccessPrincipal => ({ role, roleKey: null, permissions: [], rbacAssigned: false });
const dbRole = (permissions: string[], role = 'REQUESTER'): AccessPrincipal =>
  ({ role, roleKey: 'SOME_ROLE', permissions, rbacAssigned: true });

describe('hasAccess', () => {
  test('nobody is not authorised', () => {
    expect(hasAccess(null, ACCESS.putaway)).toBe(false);
    expect(hasAccess(undefined, ACCESS.putaway)).toBe(false);
  });

  test('SUPER_ADMIN passes regardless of permissions', () => {
    expect(hasAccess({ roleKey: 'SUPER_ADMIN', permissions: [], rbacAssigned: true }, ACCESS.adjustment)).toBe(true);
  });

  test('a user with a DB role is judged on permission codes, not the legacy enum', () => {
    // SYSTEM_ADMIN in the legacy column, but the DB role is what counts now.
    expect(hasAccess(dbRole([], 'SYSTEM_ADMIN'), ACCESS.putaway)).toBe(false);
    expect(hasAccess(dbRole(['putaway.manage'], 'REQUESTER'), ACCESS.putaway)).toBe(true);
  });

  test('any ONE of a rule’s permission codes is enough', () => {
    expect(hasAccess(dbRole(['putaway.manage']), ACCESS.cycleCount)).toBe(true);
    expect(hasAccess(dbRole(['inventory.adjust']), ACCESS.cycleCount)).toBe(true);
    expect(hasAccess(dbRole(['request.read']), ACCESS.cycleCount)).toBe(false);
  });

  test('a user with NO DB role falls back to the legacy enum', () => {
    // This is the case that breaks if anyone "simplifies" this to permissions only.
    expect(hasAccess(legacy('WAREHOUSE_STAFF'), ACCESS.putaway)).toBe(true);
    expect(hasAccess(legacy('REQUESTER'), ACCESS.putaway)).toBe(false);
  });

  test('supervisor-only rules reject warehouse staff', () => {
    expect(hasAccess(legacy('WAREHOUSE_STAFF'), ACCESS.adjustment)).toBe(false);
    expect(hasAccess(legacy('WAREHOUSE_SUPERVISOR'), ACCESS.adjustment)).toBe(true);
  });

  test('an empty permission list never grants a DB-role user anything', () => {
    for (const rule of Object.values(ACCESS)) {
      expect(hasAccess(dbRole([]), rule)).toBe(false);
    }
  });

  test('a legacy user with no role at all is refused', () => {
    expect(hasAccess({ role: null, roleKey: null, rbacAssigned: false }, ACCESS.putaway)).toBe(false);
  });
});

describe('this table has not drifted from the backend', () => {
  const backendSrc = path.join(__dirname, '..', '..', '..', 'backend', 'src', 'auth', 'access.ts');

  /** Pull `key: { permissions: [...], legacyRoles: ... }` out of an ACCESS table. */
  function parseTable(file: string): Record<string, { permissions: string[]; legacyRoles: string }> {
    const src = fs.readFileSync(file, 'utf8');
    const start = src.indexOf('export const ACCESS');
    const body = src.slice(start, src.indexOf('\n};', start));
    const out: Record<string, { permissions: string[]; legacyRoles: string }> = {};
    const re = /^\s{2}([a-zA-Z][a-zA-Z0-9]*):\s*\{([\s\S]*?)\},?\s*$/gm;
    for (const m of body.matchAll(re)) {
      const perms = [...m[2].matchAll(/'([a-z][a-z.]*)'/g)].map((x) => x[1]);
      const roles = /legacyRoles:\s*([^,}]+)/.exec(m[2]);
      out[m[1]] = { permissions: perms, legacyRoles: (roles?.[1] ?? '').trim() };
    }
    return out;
  }

  test('the backend table is readable from here', () => {
    expect(fs.existsSync(backendSrc)).toBe(true);
    expect(Object.keys(parseTable(backendSrc)).length).toBeGreaterThan(10);
  });

  test('every rule the app mirrors has the backend’s permission codes', () => {
    const backend = parseTable(backendSrc);
    const drift: string[] = [];
    for (const [key, rule] of Object.entries(ACCESS)) {
      const theirs = backend[key];
      if (!theirs) continue; // app-only grouping; the behaviour tests cover it
      const mine = [...rule.permissions].sort();
      const ref = [...theirs.permissions].sort();
      if (JSON.stringify(mine) !== JSON.stringify(ref)) {
        drift.push(`${key}: app ${JSON.stringify(mine)} vs backend ${JSON.stringify(ref)}`);
      }
    }
    expect(drift).toEqual([]);
  });

  test('a rule the app gates on still exists in the backend', () => {
    const backend = parseTable(backendSrc);
    // Not every app key has to exist there, but the ones that did must not vanish
    // silently — that would mean gating on a rule the server no longer knows.
    const shared = ['receiving', 'putaway', 'fulfillment', 'cycleCount', 'doa'];
    expect(shared.filter((k) => !(k in backend))).toEqual([]);
  });
});

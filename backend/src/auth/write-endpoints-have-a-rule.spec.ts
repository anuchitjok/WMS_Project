import * as fs from 'fs';
import * as path from 'path';

/**
 * Every guard in this codebase fails open.
 *
 *   AccessGuard:      `if (!rule) return true;`
 *   PermissionsGuard: `if (!required || required.length === 0) return true;`
 *   RetiredGuard:     metadata-driven, so a missing @Retired is simply exempt
 *
 * That is a deliberate design - it lets a controller opt in per endpoint - but
 * it means a forgotten decorator does not fail loudly. It silently becomes "any
 * authenticated user may do this". The November QA already found one instance of
 * exactly that shape (WMS-01-001: `POST /cycle-count/:id/cancel` missing
 * @Retired), and a reader cannot tell a deliberate omission from an oversight.
 *
 * So this test states the intent in code: a write endpoint either carries an
 * access rule, or it is named below with a reason. Add a POST/PUT/PATCH/DELETE
 * without one and this fails, naming the file and line.
 */

const RULE = /@(Access|Roles|RequirePermissions|Public|Retired)\b/;
// Guards that carry their own rule internally rather than taking it as metadata.
const SELF_GUARDING = /@UseGuards\([^)]*(ImportAccessGuard|UserWarehouseAccessGuard)/;

/**
 * Endpoints that are correctly open to any authenticated caller. Each was read
 * and judged; the reason is the point of the entry, so keep it accurate.
 */
const REVIEWED: Record<string, string> = {
  'src/auth/auth.controller.ts:login': 'the login itself - it cannot require a login',
  'src/auth/auth.controller.ts:change-password': 'acts on the caller’s own account',
  'src/auth/auth.controller.ts:logout': 'acts on the caller’s own session',
  'src/notifications/notifications.controller.ts::id/read': 'marks the caller’s own notification read',
  'src/notifications/notifications.controller.ts:read-all': 'marks the caller’s own notifications read',
  'src/requests/requests.controller.ts:': 'a requester raising a withdrawal request is the point of the role',
  'src/requests/requests.controller.ts::id/submit': 'the requester submits their own request',
  'src/requests/requests.controller.ts::id/cancel': 'the requester cancels their own request',
  'src/documents/documents.controller.ts:ref/:ref/confirm-receipt': 'the requester confirms their own receipt; the service scopes it by user',
  'src/warehouse-master/warehouse-master.controller.ts:space-simulate': 'read-only simulator, nothing is saved',
  'src/labels/labels.controller.ts::type/print': 'renders a label PDF; operational, and no state changes',
  'src/scan/scan.controller.ts:scan': 'scan.service checks hasAccess per resolved action',
  'src/scan/scan.controller.ts:scan/validate': 'scan.service checks hasAccess per resolved action',
  'src/scan/scan.controller.ts:scan/batch': 'scan.service checks hasAccess per resolved action',
};

function controllers(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) controllers(p, out);
    else if (e.name.endsWith('.controller.ts')) out.push(p);
  }
  return out;
}

describe('every write endpoint carries an access rule', () => {
  const files = controllers(path.join(__dirname, '..'));
  const unruled: string[] = [];
  let scanned = 0;

  for (const file of files) {
    const rel = path.relative(path.join(__dirname, '..', '..'), file).split(path.sep).join('/');
    const src = fs.readFileSync(file, 'utf8');
    const classAt = src.indexOf('export class');
    const header = classAt > 0 ? src.slice(0, classAt) : '';
    const classRule = RULE.test(header);
    const lines = src.split('\n');

    lines.forEach((line, i) => {
      const m = /@(Post|Put|Patch|Delete)\(\s*'?([^')]*)'?/.exec(line);
      if (!m) return;
      scanned++;

      // The decorators for one handler can sit on the route line itself, above
      // it, or just below. Gather all three before deciding.
      const window = [line];
      for (let j = i - 1; j >= 0 && !/@(Post|Put|Patch|Delete|Get)\(/.test(lines[j]); j--) window.push(lines[j]);
      window.push(...lines.slice(i + 1, i + 4));
      const w = window.join('\n');

      if (RULE.test(w) || SELF_GUARDING.test(w) || classRule) return;
      const key = `${rel}:${m[2] ?? ''}`;
      if (key in REVIEWED) return;
      unruled.push(`${rel}:${i + 1}  @${m[1]}('${m[2] ?? ''}')`);
    });
  }

  it('scans the whole controller surface', () => {
    expect(files.length).toBeGreaterThan(40);
    expect(scanned).toBeGreaterThan(200);
  });

  it('leaves no write endpoint without a rule or a recorded reason', () => {
    expect(unruled).toEqual([]);
  });

  it('keeps the reviewed list honest - no entry for an endpoint that no longer exists', () => {
    const all = new Set<string>();
    for (const file of files) {
      const rel = path.relative(path.join(__dirname, '..', '..'), file).split(path.sep).join('/');
      for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
        const m = /@(Post|Put|Patch|Delete)\(\s*'?([^')]*)'?/.exec(line);
        if (m) all.add(`${rel}:${m[2] ?? ''}`);
      }
    }
    expect(Object.keys(REVIEWED).filter((k) => !all.has(k))).toEqual([]);
  });
});

import { getDb } from '../lib/db';
import { newClientScanId } from '../lib/device';
import { scanService, type ScanContext, type ScanResultCode, type ScanWorkflow } from './scan.service';
import { classify, matchResult, type OutboxStatus } from './outbox-rules';

export type { OutboxStatus };

/**
 * The outbox: scans made while the device could not reach the server.
 *
 * Rules this follows, in order of importance:
 *
 *  1. A queued scan is NOT done. Nothing in the UI may report success, or show
 *     stock as moved, before the server has accepted it. Queued work is shown
 *     as queued, with a count the worker can see from any screen.
 *  2. One clientScanId per scan, generated when it is queued and never changed.
 *     POST /scan is idempotent on it, so a replay after a flaky connection
 *     returns the first outcome instead of doing the work twice. This is the
 *     opposite of the live path, where a retry gets a NEW id.
 *  3. The server decides. A refusal (NOT_FOUND, FORBIDDEN, DUPLICATE,
 *     RETIRED, or an error) is kept with its message and left for the worker
 *     to look at — never retried in a loop, never quietly dropped.
 *  4. Order is preserved. Scans go up oldest first, one request, so the server
 *     sees them in the order they happened.
 */
export interface OutboxRow {
  clientScanId: string;
  workflow: ScanWorkflow;
  rawValue: string;
  context: ScanContext | null;
  /** What this scan was, in the worker's words — "Pick DEMO-FT-0021". */
  label: string | null;
  createdAt: number;
  status: OutboxStatus;
  attempts: number;
  lastAttemptAt: number | null;
  resultCode: ScanResultCode | null;
  message: string | null;
}

interface Raw {
  client_scan_id: string;
  workflow: string;
  raw_value: string;
  context: string | null;
  label: string | null;
  created_at: number;
  status: string;
  attempts: number;
  last_attempt_at: number | null;
  result_code: string | null;
  message: string | null;
}

function toRow(r: Raw): OutboxRow {
  let context: ScanContext | null = null;
  try {
    context = r.context ? (JSON.parse(r.context) as ScanContext) : null;
  } catch {
    context = null; // a corrupt row must not stop the queue draining
  }
  return {
    clientScanId: r.client_scan_id,
    workflow: r.workflow as ScanWorkflow,
    rawValue: r.raw_value,
    context,
    label: r.label,
    createdAt: r.created_at,
    status: r.status as OutboxStatus,
    attempts: r.attempts,
    lastAttemptAt: r.last_attempt_at,
    resultCode: r.result_code as ScanResultCode | null,
    message: r.message,
  };
}

export const outbox = {
  /**
   * Queue a scan. Returns the id the server will see.
   *
   * `clientScanId` may be passed in, and the live path does pass it: a scan
   * that was sent and whose answer never arrived is queued under THE SAME id,
   * so the replay is recognised as that scan rather than doing the work twice.
   */
  async enqueue(args: {
    workflow: ScanWorkflow;
    rawValue: string;
    context?: ScanContext;
    label?: string;
    clientScanId?: string;
  }): Promise<OutboxRow> {
    const db = await getDb();
    const clientScanId = args.clientScanId ?? newClientScanId();
    const createdAt = Date.now();
    await db.runAsync(
      // The id is the primary key, so re-queuing one that is already there
      // refreshes it instead of creating a second copy of the same scan.
      `INSERT OR REPLACE INTO outbox (client_scan_id, workflow, raw_value, context, label, created_at, status)
       VALUES (?, ?, ?, ?, ?, ?, 'PENDING')`,
      clientScanId,
      args.workflow,
      args.rawValue,
      args.context ? JSON.stringify(args.context) : null,
      args.label ?? null,
      createdAt,
    );
    return {
      clientScanId, workflow: args.workflow, rawValue: args.rawValue,
      context: args.context ?? null, label: args.label ?? null,
      createdAt, status: 'PENDING', attempts: 0, lastAttemptAt: null,
      resultCode: null, message: null,
    };
  },

  async list(statuses?: OutboxStatus[]): Promise<OutboxRow[]> {
    const db = await getDb();
    const rows = statuses?.length
      ? await db.getAllAsync<Raw>(
          `SELECT * FROM outbox WHERE status IN (${statuses.map(() => '?').join(',')}) ORDER BY created_at ASC`,
          ...statuses,
        )
      : await db.getAllAsync<Raw>('SELECT * FROM outbox ORDER BY created_at ASC');
    return rows.map(toRow);
  },

  /** What the badge shows: work not yet accepted, and work that was refused. */
  async counts(): Promise<{ pending: number; failed: number; done: number }> {
    const db = await getDb();
    const rows = await db.getAllAsync<{ status: string; n: number }>(
      'SELECT status, COUNT(*) AS n FROM outbox GROUP BY status',
    );
    const by = new Map(rows.map((r) => [r.status, r.n]));
    return {
      pending: (by.get('PENDING') ?? 0) + (by.get('SENDING') ?? 0),
      failed: by.get('FAILED') ?? 0,
      done: (by.get('DONE') ?? 0) + (by.get('DUPLICATE') ?? 0),
    };
  },

  /**
   * Send everything pending, oldest first.
   *
   * One POST /scan/batch: the server applies the scans in order and answers
   * per scan, so each row gets its own outcome rather than the whole queue
   * sharing one verdict. A transport failure leaves every row PENDING — the
   * work is not lost and nothing is marked done on a guess.
   */
  async sync(): Promise<{ sent: number; accepted: number; refused: number; offline: boolean }> {
    const db = await getDb();
    const pending = await this.list(['PENDING']);
    if (!pending.length) return { sent: 0, accepted: 0, refused: 0, offline: false };

    const now = Date.now();
    await db.runAsync(
      `UPDATE outbox SET status = 'SENDING', attempts = attempts + 1, last_attempt_at = ?
       WHERE status = 'PENDING'`,
      now,
    );

    let answer;
    try {
      answer = await scanService.batch(
        pending.map((p) => ({
          workflow: p.workflow,
          rawValue: p.rawValue,
          ...(p.context ? { context: p.context } : {}),
          clientScanId: p.clientScanId,
        })),
      );
    } catch (e) {
      // The server was not reached, or answered an error for the whole batch.
      // Nothing is known about any single scan, so they all go back to PENDING.
      await db.runAsync(
        `UPDATE outbox SET status = 'PENDING', message = ? WHERE status = 'SENDING'`,
        describeTransport(e),
      );
      return { sent: pending.length, accepted: 0, refused: 0, offline: true };
    }

    let accepted = 0;
    let refused = 0;
    // The server preserves order, so results line up with what was sent. Match
    // on the event's clientScanId where it comes back, by position otherwise.
    for (let i = 0; i < pending.length; i++) {
      const row = pending[i];
      const r = matchResult(answer.results, row.clientScanId, i);
      const code = (r?.result ?? r?.event?.result ?? null) as ScanResultCode | null;
      const message = r?.message ?? r?.event?.message ?? null;
      const status = classify({ duplicate: r?.duplicate, result: code });
      if (status === 'DONE' || status === 'DUPLICATE') accepted++;
      else refused++;

      await db.runAsync(
        'UPDATE outbox SET status = ?, result_code = ?, message = ? WHERE client_scan_id = ?',
        status, code, message, row.clientScanId,
      );
    }
    return { sent: pending.length, accepted, refused, offline: false };
  },

  /**
   * Put a refused scan back in the queue, keeping its id.
   *
   * The id is kept on purpose: if the first attempt did land and only the
   * answer was lost, the retry comes back as a duplicate rather than doing the
   * work twice.
   */
  async retry(clientScanId: string): Promise<void> {
    const db = await getDb();
    await db.runAsync(
      `UPDATE outbox SET status = 'PENDING', message = NULL, result_code = NULL WHERE client_scan_id = ?`,
      clientScanId,
    );
  },

  /** Drop a scan the worker has decided against. Nothing is sent. */
  async discard(clientScanId: string): Promise<void> {
    const db = await getDb();
    await db.runAsync('DELETE FROM outbox WHERE client_scan_id = ?', clientScanId);
  },

  /** Clear the record of accepted scans. Pending and failed work is kept. */
  async clearSettled(): Promise<void> {
    const db = await getDb();
    await db.runAsync(`DELETE FROM outbox WHERE status IN ('DONE', 'DUPLICATE')`);
  },
};

function describeTransport(e: unknown): string {
  const err = e as { response?: { status?: number }; message?: string };
  if (err?.response?.status) return `Server answered ${err.response.status}. Will try again.`;
  return 'No connection to the server. Will try again.';
}

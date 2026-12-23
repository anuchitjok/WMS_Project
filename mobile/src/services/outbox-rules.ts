import type { ScanResultCode } from './scan.service';

/**
 * How a queued scan's answer becomes a row status.
 *
 * This lives on its own, with nothing but a type import, so it can be run
 * under node and tested (qa/unit-outbox.mjs). It is the part of the offline
 * queue that must never be wrong: get it wrong and either unfinished work is
 * marked done — the thing the spec forbids outright — or work that already
 * landed is sent again.
 */
export type OutboxStatus = 'PENDING' | 'SENDING' | 'DONE' | 'DUPLICATE' | 'FAILED';

export function classify(
  outcome: { duplicate?: boolean; result?: ScanResultCode | null } | undefined,
): OutboxStatus {
  // Already recorded on the server under this id: the work happened, once.
  if (outcome?.duplicate) return 'DUPLICATE';
  if (outcome?.result === 'SUCCESS') return 'DONE';
  // Everything else — NOT_FOUND, FORBIDDEN, OUT_OF_SCOPE, RETIRED, ERROR, or
  // no answer for this row at all — is left for the worker to look at. Never
  // retried on a timer, never treated as done.
  return 'FAILED';
}

/** Line each answer up with the scan it belongs to: by id, else by position. */
export function matchResult<T extends { event?: { clientScanId?: string | null } }>(
  results: T[] | undefined,
  clientScanId: string,
  index: number,
): T | undefined {
  return results?.find((x) => x.event?.clientScanId === clientScanId) ?? results?.[index];
}

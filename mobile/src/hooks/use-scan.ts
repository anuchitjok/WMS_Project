import { onlineManager, useMutation, useQueryClient } from '@tanstack/react-query';
import { newClientScanId } from '../lib/device';
import { STOCK_ROOTS } from '../lib/query-keys';
import { scanFeedback } from '../lib/scan-feedback';
import { describeScan, scanService, type ScanContext, type ScanOutcome, type ScanWorkflow } from '../services/scan.service';
import { outbox } from '../services/outbox';
import { useScannerStore } from '../store/scanner.store';

/** What a scan did. `queued` means the server has NOT accepted it yet. */
export type ScanAttempt =
  | { queued: false; outcome: ScanOutcome }
  | { queued: true; clientScanId: string; reason: 'offline' | 'unreachable' };

function isTransportFailure(e: unknown): boolean {
  const err = e as { response?: unknown; code?: string };
  // No response at all: the request never got an answer. A 4xx/5xx DID get
  // one, and that is the server's verdict, not something to queue.
  return !err?.response;
}

/**
 * A scan that changes something.
 *
 * `retry: false`, because POST /scan is only idempotent for the SAME
 * clientScanId — react-query's own retry would reuse the id and be recognised
 * as a duplicate, which is safe but reports "already scanned" for a scan that
 * never landed. A retry is the worker scanning again, with a new id.
 *
 * The outcome is never thrown: FORBIDDEN, NOT_FOUND, DUPLICATE and RETIRED all
 * arrive as 200 with a result code, so the caller must read `result`, not just
 * the absence of an error.
 */
export function useWorkflowScan(workflow: ScanWorkflow, label?: string) {
  const qc = useQueryClient();
  const settleLast = useScannerStore((s) => s.settleLast);
  const record = useScannerStore((s) => s.record);

  return useMutation<ScanAttempt, Error, { rawValue: string; context?: ScanContext }>({
    mutationFn: async (args) => {
      record({ rawValue: args.rawValue, symbology: 'pending', result: null, at: Date.now() });

      // The id is minted HERE, before anything is sent, so a send whose answer
      // is lost can be queued under the same id and replayed safely.
      const clientScanId = newClientScanId();

      if (!onlineManager.isOnline()) {
        await outbox.enqueue({ workflow, rawValue: args.rawValue, context: args.context, label, clientScanId });
        return { queued: true, clientScanId, reason: 'offline' };
      }

      try {
        const outcome = await scanService.scan({
          workflow, rawValue: args.rawValue, context: args.context, clientScanId,
        });
        return { queued: false, outcome };
      } catch (e) {
        if (isTransportFailure(e)) {
          await outbox.enqueue({ workflow, rawValue: args.rawValue, context: args.context, label, clientScanId });
          return { queued: true, clientScanId, reason: 'unreachable' };
        }
        // The server answered and refused. That is its verdict: surface it.
        throw e as Error;
      }
    },
    retry: false,
    onSuccess: (attempt) => {
      if (attempt.queued) {
        settleLast('QUEUED');
        // A warning buzz, not a success one: nothing has been accepted yet.
        void scanFeedback('warn');
        qc.invalidateQueries({ queryKey: ['outbox'] });
        return;
      }
      const code = attempt.outcome.result ?? attempt.outcome.event?.result;
      settleLast(code ?? 'ERROR');
      void scanFeedback(describeScan(code).tone);
      // A scan that moved stock makes every stock view stale.
      if (code === 'SUCCESS') {
        for (const root of STOCK_ROOTS) qc.invalidateQueries({ queryKey: [root] });
      }
    },
    onError: () => {
      settleLast('ERROR');
      void scanFeedback('bad');
    },
  });
}

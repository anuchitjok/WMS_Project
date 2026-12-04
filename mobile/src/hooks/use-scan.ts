import { useMutation, useQueryClient } from '@tanstack/react-query';
import { STOCK_ROOTS } from '../lib/query-keys';
import { scanFeedback } from '../lib/scan-feedback';
import { describeScan, scanService, type ScanContext, type ScanWorkflow } from '../services/scan.service';
import { useScannerStore } from '../store/scanner.store';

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
export function useWorkflowScan(workflow: ScanWorkflow) {
  const qc = useQueryClient();
  const settleLast = useScannerStore((s) => s.settleLast);
  const record = useScannerStore((s) => s.record);

  return useMutation({
    mutationFn: (args: { rawValue: string; context?: ScanContext }) => {
      record({ rawValue: args.rawValue, symbology: 'pending', result: null, at: Date.now() });
      return scanService.scan({ workflow, rawValue: args.rawValue, context: args.context });
    },
    retry: false,
    onSuccess: (outcome) => {
      const code = outcome.result ?? outcome.event?.result;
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

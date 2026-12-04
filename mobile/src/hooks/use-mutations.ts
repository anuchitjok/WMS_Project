import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { STOCK_ROOTS } from '../lib/query-keys';

/**
 * A write that moves stock.
 *
 * Anything that changes stock can change inventory counts, the dashboard, the
 * put-away queue and the fulfillment board at once, so success invalidates
 * those roots rather than the one list the screen happens to show. Retries are
 * off: a write the server may already have applied must not be sent again
 * behind the user's back.
 */
export function useStockMutation<TArgs, TResult>(
  mutationFn: (args: TArgs) => Promise<TResult>,
  options: {
    onSuccess?: (result: TResult, args: TArgs) => void;
    /** Extra keys to refetch beyond the stock roots. */
    alsoInvalidate?: QueryKey[];
  } = {},
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    retry: false,
    onSuccess: (result, args) => {
      STOCK_ROOTS.forEach((root) => qc.invalidateQueries({ queryKey: [root] }));
      options.alsoInvalidate?.forEach((key) => qc.invalidateQueries({ queryKey: key }));
      options.onSuccess?.(result, args);
    },
  });
}

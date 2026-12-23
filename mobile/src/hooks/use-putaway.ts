import { useQuery } from '@tanstack/react-query';
import { putawayService } from '../services/putaway.service';
import { qk } from '../lib/query-keys';
import { useStockMutation } from './use-mutations';
import type { LocationBody } from '../types/api';

export function usePutawayPending() {
  return useQuery({
    queryKey: qk.putaway.pending(),
    queryFn: () => putawayService.pending(),
  });
}

export function useSlotSuggestions(stockItemId: string | undefined, warehouseId?: string) {
  return useQuery({
    queryKey: qk.putaway.suggestions(stockItemId ?? '', warehouseId),
    queryFn: () => putawayService.suggestions(stockItemId as string, { warehouseId, limit: 10 }),
    enabled: !!stockItemId,
  });
}

export function useConfirmPutaway() {
  return useStockMutation((args: { stockItemId: string; location: LocationBody }) =>
    putawayService.confirm(args.stockItemId, args.location),
  );
}

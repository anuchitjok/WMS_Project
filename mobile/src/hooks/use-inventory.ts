import { useQuery } from '@tanstack/react-query';
import { inventoryService } from '../services/inventory.service';
import { qk } from '../lib/query-keys';
import type { StockFilter } from '../types/api';

export function useInventoryList(filter: StockFilter = {}) {
  return useQuery({
    queryKey: qk.inventory.list(filter as Record<string, unknown>),
    queryFn: () => inventoryService.list(filter),
  });
}

export function useStockItem(id: string | undefined) {
  return useQuery({
    queryKey: qk.inventory.one(id ?? ''),
    queryFn: () => inventoryService.byId(id as string),
    enabled: !!id,
  });
}

/**
 * Look a barcode up. A barcode in another warehouse answers 403, not 404, so
 * the caller can tell "not yours" from "no such thing".
 */
export function useStockByBarcode(barcode: string | undefined) {
  return useQuery({
    queryKey: qk.inventory.byBarcode(barcode ?? ''),
    queryFn: () => inventoryService.byBarcode(barcode as string),
    enabled: !!barcode,
    // A wrong barcode is a dead end, not a flaky request.
    retry: false,
  });
}

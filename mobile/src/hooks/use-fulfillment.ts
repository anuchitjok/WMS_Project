import { useQuery } from '@tanstack/react-query';
import { fulfillmentService } from '../services/fulfillment.service';
import { qk } from '../lib/query-keys';
import { useStockMutation } from './use-mutations';
import type { PickException } from '../types/api';

export function useFulfillmentList(params: Record<string, string | number | undefined> = {}) {
  return useQuery({
    queryKey: qk.fulfillment.list(params),
    queryFn: () => fulfillmentService.list(params),
  });
}

export function useFulfillmentTask(id: string | undefined) {
  return useQuery({
    queryKey: qk.fulfillment.one(id ?? ''),
    queryFn: () => fulfillmentService.byId(id as string),
    enabled: !!id,
  });
}

export function useHandoverQueue() {
  return useQuery({
    queryKey: qk.fulfillment.handoverQueue(),
    queryFn: () => fulfillmentService.handoverQueue(),
  });
}

/** Where stock is reserved in this server — shown to the user, not guessed. */
export function useReservationMode() {
  return useQuery({
    queryKey: ['fulfillment', 'reservation-mode'],
    queryFn: () => fulfillmentService.reservationMode(),
    staleTime: 10 * 60 * 1000,
  });
}

export function useConfirmPick(taskId: string) {
  return useStockMutation(
    (args: { itemId: string; qty: number; barcode?: string }) =>
      fulfillmentService.confirmPick(taskId, args.itemId, { qty: args.qty, barcode: args.barcode }),
    { alsoInvalidate: [qk.fulfillment.one(taskId)] },
  );
}

export function useAdvanceTask(taskId: string) {
  return useStockMutation(
    (body: { notes?: string; barcode?: string; deviceId?: string } = {}) =>
      fulfillmentService.advance(taskId, body),
    { alsoInvalidate: [qk.fulfillment.one(taskId)] },
  );
}

export function useSetException(taskId: string) {
  return useStockMutation(
    (args: { status: PickException; reason?: string }) =>
      fulfillmentService.setException(taskId, args.status, args.reason),
    { alsoInvalidate: [qk.fulfillment.one(taskId)] },
  );
}

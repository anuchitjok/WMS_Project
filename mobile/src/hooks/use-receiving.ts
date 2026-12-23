import { useQuery } from '@tanstack/react-query';
import { receivingService, type InspectItem } from '../services/receiving.service';
import { qk } from '../lib/query-keys';
import { useStockMutation } from './use-mutations';

export function useReceivingList(status?: string) {
  return useQuery({
    queryKey: qk.receiving.list(status),
    queryFn: () => receivingService.list(status),
  });
}

export function useReceiving(id: string | undefined) {
  return useQuery({
    queryKey: qk.receiving.one(id ?? ''),
    queryFn: () => receivingService.byId(id as string),
    enabled: !!id,
  });
}

export function useInspectReceiving(id: string) {
  return useStockMutation((items: InspectItem[]) => receivingService.inspect(id, items), {
    alsoInvalidate: [qk.receiving.one(id)],
  });
}

/** Verification is what turns inspected goods into stock. */
export function useVerifyReceiving(id: string) {
  return useStockMutation(() => receivingService.verify(id), {
    alsoInvalidate: [qk.receiving.one(id)],
  });
}

import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { onlineManager, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { STOCK_ROOTS } from '../lib/query-keys';
import { outbox, type OutboxStatus } from '../services/outbox';

const OUTBOX_KEY = ['outbox'];

export function useOutboxCounts() {
  return useQuery({
    queryKey: [...OUTBOX_KEY, 'counts'],
    queryFn: () => outbox.counts(),
    // The queue is local, so this is cheap; it must not look stale after a sync.
    staleTime: 0,
  });
}

export function useOutboxList(statuses?: OutboxStatus[]) {
  return useQuery({
    queryKey: [...OUTBOX_KEY, 'list', statuses ?? 'all'],
    queryFn: () => outbox.list(statuses),
    staleTime: 0,
  });
}

/** Send the queue. Invalidates stock views only when something was accepted. */
export function useOutboxSync() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => outbox.sync(),
    retry: false,
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: OUTBOX_KEY });
      if (r.accepted > 0) for (const root of STOCK_ROOTS) qc.invalidateQueries({ queryKey: [root] });
    },
  });
}

export function useOutboxActions() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: OUTBOX_KEY });
  const retry = useMutation({ mutationFn: outbox.retry, retry: false, onSuccess: invalidate });
  const discard = useMutation({ mutationFn: outbox.discard, retry: false, onSuccess: invalidate });
  const clearSettled = useMutation({ mutationFn: () => outbox.clearSettled(), retry: false, onSuccess: invalidate });
  return { retry, discard, clearSettled };
}

/**
 * Drain the queue when there is somewhere to drain it to.
 *
 * Triggered by coming online and by the app coming to the foreground — the two
 * moments a handheld carried out of Wi-Fi range and back actually has a
 * connection again. Not on a timer: a loop that keeps posting a refused scan
 * would hide the refusal the worker needs to read.
 */
export function useAutoSync(): void {
  const sync = useOutboxSync();
  const inFlight = useRef(false);

  const drain = useCallback(async () => {
    if (inFlight.current || !onlineManager.isOnline()) return;
    const { pending } = await outbox.counts();
    if (!pending) return;
    inFlight.current = true;
    try {
      await sync.mutateAsync();
    } catch {
      // sync() already put the rows back to PENDING; nothing more to do here.
    } finally {
      inFlight.current = false;
    }
  }, [sync]);

  useEffect(() => {
    void drain();
    const offOnline = onlineManager.subscribe((online) => {
      if (online) void drain();
    });
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void drain();
    });
    return () => {
      offOnline();
      sub.remove();
    };
    // `drain` is stable enough: it only closes over the mutation object.
  }, []);
}

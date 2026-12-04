import { useCallback, useState } from 'react';
import type { QueryKey } from '@tanstack/react-query';
import { useQueryClient } from '@tanstack/react-query';

/**
 * Pull-to-refresh that reports its own spinner state.
 *
 * react-query's `isFetching` covers background refreshes too, so using it for
 * RefreshControl makes the control appear when the user did not pull. This
 * tracks only the refetch the user asked for.
 */
export function useRefresh(keys: QueryKey[]) {
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all(keys.map((key) => qc.refetchQueries({ queryKey: key })));
    } finally {
      setRefreshing(false);
    }
  }, [qc, JSON.stringify(keys)]);

  return { refreshing, onRefresh };
}

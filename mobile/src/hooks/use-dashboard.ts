import { useQuery } from '@tanstack/react-query';
import { dashboardService } from '../services/dashboard.service';
import { qk } from '../lib/query-keys';

export function useDashboardStats(warehouseId?: string) {
  return useQuery({
    queryKey: qk.dashboard.stats(warehouseId),
    queryFn: () => dashboardService.stats(warehouseId),
  });
}

export function useWorkQueue(warehouseId?: string) {
  return useQuery({
    queryKey: qk.dashboard.workQueue(warehouseId),
    queryFn: () => dashboardService.workQueue(warehouseId),
  });
}

export function useDashboardActivity(limit = 20) {
  return useQuery({
    queryKey: qk.dashboard.activity(limit),
    queryFn: () => dashboardService.activity(limit),
  });
}

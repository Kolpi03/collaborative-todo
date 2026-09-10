import { useQuery } from '@tanstack/react-query';
import { apiRequest, api } from '@/lib/api';
import { toQueryString } from '@/lib/utils';
import type { DashboardData, PaginationMeta, Task, TaskDetail, TaskFilters } from '@/types';

export function useTasks(organizationId: string | undefined, filters: TaskFilters) {
  return useQuery({
    queryKey: ['tasks', organizationId, filters],
    queryFn: async (): Promise<{ items: Task[]; meta?: PaginationMeta }> => {
      // Every filter is sent to the server; nothing is filtered in the browser.
      const query = toQueryString(filters as Record<string, unknown>);
      const response = await apiRequest<Task[]>(
        `/organizations/${organizationId}/tasks${query ? `?${query}` : ''}`,
      );
      return { items: response.data, meta: response.meta };
    },
    enabled: Boolean(organizationId),
    placeholderData: (previous) => previous,
  });
}

export function useTask(taskId: string | undefined) {
  return useQuery({
    queryKey: ['task', taskId],
    queryFn: () => api<TaskDetail>(`/tasks/${taskId}`),
    enabled: Boolean(taskId),
  });
}

export function useDashboard(organizationId: string | undefined) {
  return useQuery({
    queryKey: ['dashboard', organizationId],
    queryFn: () => api<DashboardData>(`/organizations/${organizationId}/dashboard`),
    enabled: Boolean(organizationId),
  });
}

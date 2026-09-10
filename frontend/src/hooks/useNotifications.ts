import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest, api } from '@/lib/api';
import type { NotificationItem, PaginationMeta } from '@/types';

export function useUnreadCount() {
  return useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => api<{ count: number }>('/notifications/unread-count'),
    // A slow poll is a safety net; the socket delivers the real-time updates.
    refetchInterval: 60_000,
  });
}

export function useNotifications(unreadOnly = false) {
  return useQuery({
    queryKey: ['notifications', 'list', unreadOnly],
    queryFn: async (): Promise<{ items: NotificationItem[]; meta?: PaginationMeta }> => {
      const response = await apiRequest<NotificationItem[]>(
        `/notifications?limit=50${unreadOnly ? '&isRead=false' : ''}`,
      );
      return { items: response.data, meta: response.meta };
    },
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api('/notifications/read-all', { method: 'PATCH' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

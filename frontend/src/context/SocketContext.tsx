import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import { tokenStore } from '@/lib/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import type { NotificationItem, Task } from '@/types';

interface SocketContextValue {
  socket: Socket | null;
  connected: boolean;
  joinOrganization: (organizationId: string) => void;
  leaveOrganization: (organizationId: string) => void;
}

const SocketContext = React.createContext<SocketContextValue>({
  socket: null,
  connected: false,
  joinOrganization: () => undefined,
  leaveOrganization: () => undefined,
});

const SOCKET_URL = import.meta.env.VITE_API_URL ?? window.location.origin;

/**
 * Owns the single Socket.IO connection and translates server events into
 * TanStack Query cache invalidations.
 *
 * Invalidating rather than patching the cache keeps one source of truth: the
 * server. A dropped or out-of-order event can never leave the UI showing
 * something the database does not contain.
 */
export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const socketRef = React.useRef<Socket | null>(null);
  const [connected, setConnected] = React.useState(false);

  React.useEffect(() => {
    if (!isAuthenticated || !tokenStore.access) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setConnected(false);
      return;
    }

    const socket = io(SOCKET_URL, {
      auth: { token: tokenStore.access },
      transports: ['websocket', 'polling'],
      reconnectionDelay: 1000,
      reconnectionAttempts: 10,
    });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    const invalidateTasks = () => {
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    };

    socket.on('task:created', invalidateTasks);
    socket.on('task:deleted', invalidateTasks);
    socket.on('task:completed', invalidateTasks);

    socket.on('task:updated', (task: Task) => {
      invalidateTasks();
      void queryClient.invalidateQueries({ queryKey: ['task', task.id] });
    });

    socket.on('task:assigned', (task: Task) => {
      invalidateTasks();
      toast.toast('You were assigned a task', { description: task.title, tone: 'info' });
    });

    const invalidateTaskDetail = (payload: { taskId?: string; id?: string }) => {
      const taskId = payload.taskId ?? payload.id;
      if (taskId) void queryClient.invalidateQueries({ queryKey: ['task', taskId] });
    };

    socket.on('comment:added', invalidateTaskDetail);
    socket.on('comment:updated', invalidateTaskDetail);
    socket.on('comment:deleted', invalidateTaskDetail);
    socket.on('attachment:added', invalidateTaskDetail);
    socket.on('attachment:deleted', invalidateTaskDetail);

    const invalidateMembers = () => {
      void queryClient.invalidateQueries({ queryKey: ['members'] });
      void queryClient.invalidateQueries({ queryKey: ['organizations'] });
    };
    socket.on('member:added', invalidateMembers);
    socket.on('member:removed', invalidateMembers);
    socket.on('member:role-changed', invalidateMembers);

    socket.on('activity:created', () => {
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    });

    socket.on(
      'notification:created',
      ({ notification, unreadCount }: { notification: NotificationItem; unreadCount: number }) => {
        // The badge is updated directly so it reacts instantly, while the list
        // itself is refetched for correctness.
        queryClient.setQueryData(['notifications', 'unread-count'], { count: unreadCount });
        void queryClient.invalidateQueries({ queryKey: ['notifications', 'list'] });
        toast.toast(notification.title, { description: notification.message, tone: 'info' });
      },
    );

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
    // `toast` is stable via useMemo; re-running on every render would reconnect.
  }, [isAuthenticated, user?.id, queryClient, toast]);

  const joinOrganization = React.useCallback((organizationId: string) => {
    socketRef.current?.emit('organization:join', organizationId);
  }, []);

  const leaveOrganization = React.useCallback((organizationId: string) => {
    socketRef.current?.emit('organization:leave', organizationId);
  }, []);

  const value = React.useMemo<SocketContextValue>(
    () => ({ socket: socketRef.current, connected, joinOrganization, leaveOrganization }),
    [connected, joinOrganization, leaveOrganization],
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket(): SocketContextValue {
  return React.useContext(SocketContext);
}

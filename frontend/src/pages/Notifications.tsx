import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common/states';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useUnreadCount,
} from '@/hooks/useNotifications';
import { cn, relativeTime } from '@/lib/utils';

export default function NotificationsPage() {
  const navigate = useNavigate();
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const { data, isLoading, isError, refetch } = useNotifications(unreadOnly);
  const { data: unread } = useUnreadCount();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();

  const items = data?.items ?? [];
  const unreadCount = unread?.count ?? 0;

  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader
        title="Notifications"
        description={unreadCount > 0 ? `${unreadCount} unread` : 'You are all caught up.'}
        actions={
          unreadCount > 0 ? (
            <Button variant="secondary" onClick={() => markAll.mutate()} loading={markAll.isPending}>
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </Button>
          ) : undefined
        }
      />

      <div className="flex gap-2">
        <Button variant={unreadOnly ? 'secondary' : 'primary'} size="sm" onClick={() => setUnreadOnly(false)}>
          All
        </Button>
        <Button variant={unreadOnly ? 'primary' : 'secondary'} size="sm" onClick={() => setUnreadOnly(true)}>
          Unread
        </Button>
      </div>

      <Card className="overflow-hidden">
        {isLoading ? (
          <LoadingState />
        ) : isError ? (
          <ErrorState onRetry={refetch} />
        ) : items.length === 0 ? (
          <EmptyState
            title={unreadOnly ? 'Nothing unread' : 'No notifications yet'}
            description="Assignments, comments and reminders on your tasks will appear here."
          />
        ) : (
          <ul className="divide-y divide-line">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  onClick={() => {
                    if (!item.isRead) markRead.mutate(item.id);
                    if (item.link) navigate(item.link);
                  }}
                  className={cn(
                    'flex w-full gap-3 px-5 py-4 text-left transition-colors hover:bg-paper',
                    !item.isRead && 'bg-pine-50/50',
                  )}
                >
                  <span
                    className={cn(
                      'mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full',
                      item.isRead ? 'bg-transparent' : 'bg-pine-500',
                    )}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-ink">{item.title}</span>
                    <span className="mt-0.5 block text-sm text-ink-muted">{item.message}</span>
                    <span className="mt-1 block text-2xs text-ink-faint">{relativeTime(item.createdAt)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

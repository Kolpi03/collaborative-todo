import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CalendarClock, Flame } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PriorityBadge, StatusBadge } from '@/components/ui/badge';
import { UserAvatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common/states';
import { useAuth } from '@/context/AuthContext';
import { useOrganizations } from '@/hooks/useOrganizations';
import { useDashboard } from '@/hooks/useTasks';
import { cn, describeDueDate, relativeTime } from '@/lib/utils';
import type { DashboardStats, Task } from '@/types';

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: organizations = [], isLoading: orgsLoading } = useOrganizations();
  const organization = organizations[0];
  const { data, isLoading, isError, refetch } = useDashboard(organization?.id);

  if (orgsLoading) return <LoadingState label="Loading your workspace" />;

  if (!organization) {
    return (
      <EmptyState
        title="You are not in an organization yet"
        description="Create one to start adding teams and tasks, or ask a colleague to invite you."
        action={<Button onClick={() => navigate('/organizations')}>Create an organization</Button>}
      />
    );
  }

  if (isLoading) return <LoadingState label="Building your dashboard" />;
  if (isError || !data) return <ErrorState description="The dashboard could not be loaded." onRetry={refetch} />;

  const { stats, recentTasks, upcomingDeadlines, recentActivity } = data;
  const firstName = user?.name.split(' ')[0] ?? 'there';

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Good to see you, ${firstName}`}
        description={organization.name}
        actions={
          <Button asChild variant="secondary">
            <Link to={`/organizations/${organization.id}/tasks`}>
              All tasks
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        }
      />

      <AttentionStrip stats={stats} organizationId={organization.id} />

      <StatGrid stats={stats} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Upcoming deadlines</CardTitle>
            <Link
              to={`/organizations/${organization.id}/tasks?sortBy=dueDate`}
              className="text-xs text-pine-600 hover:underline"
            >
              View all
            </Link>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {upcomingDeadlines.length === 0 ? (
              <EmptyState
                icon={CalendarClock}
                title="Nothing scheduled"
                description="Tasks with a due date will appear here, soonest first."
              />
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {upcomingDeadlines.map((task) => (
                  <TaskRow key={task.id} task={task} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {recentActivity.length === 0 ? (
              <EmptyState title="No activity yet" description="Changes your team makes will show up here." />
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {recentActivity.map((entry) => (
                  <li key={entry.id} className="flex gap-2.5 px-5 py-3">
                    <UserAvatar user={entry.user} size="xs" className="mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs leading-relaxed text-ink-muted">
                        <span className="font-medium text-ink">{entry.user.name}</span> {entry.message}
                      </p>
                      {entry.task && (
                        <Link
                          to={`/tasks/${entry.task.id}`}
                          className="mt-0.5 block truncate text-xs text-pine-600 hover:underline"
                        >
                          {entry.task.title}
                        </Link>
                      )}
                      <p className="mt-0.5 text-2xs text-ink-faint">{relativeTime(entry.createdAt)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recently created</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {recentTasks.length === 0 ? (
            <EmptyState title="No tasks yet" description="Create the first task to get things moving." />
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {recentTasks.map((task) => (
                <TaskRow key={task.id} task={task} />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * The most characteristic part of the dashboard: rather than opening with a
 * neutral grid of counts, it leads with the two numbers that actually demand
 * action today, and stays quiet when there is nothing wrong.
 */
function AttentionStrip({ stats, organizationId }: { stats: DashboardStats; organizationId: string }) {
  const needsAttention = stats.overdue > 0 || stats.dueToday > 0;

  if (!needsAttention) {
    return (
      <div className="flex items-center gap-3 rounded-card border border-pine-200 bg-pine-50 px-5 py-4">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-pine-600 text-white">
          <CalendarClock className="h-4 w-4" aria-hidden />
        </span>
        <div>
          <p className="text-sm font-medium text-pine-800">Nothing is overdue</p>
          <p className="text-xs text-pine-700">
            {stats.assignedToMe > 0
              ? `You have ${stats.assignedToMe} open ${stats.assignedToMe === 1 ? 'task' : 'tasks'} assigned to you.`
              : 'No open tasks are assigned to you right now.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {stats.overdue > 0 && (
        <Link
          to={`/organizations/${organizationId}/tasks?overdue=true`}
          className="flex items-center gap-4 rounded-card border border-danger-100 bg-danger-50 px-5 py-4 transition-colors hover:border-danger-500"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-danger-500 text-white">
            <AlertTriangle className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <p className="font-display text-2xl font-semibold text-danger-600 tabular">{stats.overdue}</p>
            <p className="text-xs font-medium text-danger-500">
              {stats.overdue === 1 ? 'task is overdue' : 'tasks are overdue'}
            </p>
          </div>
        </Link>
      )}

      {stats.dueToday > 0 && (
        <div className="flex items-center gap-4 rounded-card border border-gold-200 bg-gold-50 px-5 py-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gold-300 text-pine-900">
            <Flame className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <p className="font-display text-2xl font-semibold text-gold-500 tabular">{stats.dueToday}</p>
            <p className="text-xs font-medium text-gold-500">
              {stats.dueToday === 1 ? 'task is due today' : 'tasks are due today'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function StatGrid({ stats }: { stats: DashboardStats }) {
  const items = [
    { label: 'Total', value: stats.total },
    { label: 'To do', value: stats.todo },
    { label: 'In progress', value: stats.inProgress },
    { label: 'In review', value: stats.inReview },
    { label: 'Completed', value: stats.completed },
    { label: 'High priority', value: stats.highPriority },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {items.map((item) => (
        <div key={item.label} className="rounded-card border border-line bg-white px-4 py-3 shadow-card">
          <p className="font-display text-xl font-semibold text-ink tabular">{item.value}</p>
          <p className="mt-0.5 text-xs text-ink-muted">{item.label}</p>
        </div>
      ))}
      <div className="col-span-2 rounded-card border border-line bg-white px-4 py-3 shadow-card sm:col-span-3 lg:col-span-6">
        <div className="mb-1.5 flex items-center justify-between">
          <p className="text-xs font-medium text-ink-muted">Completion rate</p>
          <p className="text-xs font-semibold text-ink tabular">{stats.completionRate}%</p>
        </div>
        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-line"
          role="progressbar"
          aria-valuenow={stats.completionRate}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Completion rate"
        >
          <div
            className="h-full rounded-full bg-pine-500 transition-all"
            style={{ width: `${stats.completionRate}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function TaskRow({ task }: { task: Task }) {
  const due = describeDueDate(task.dueDate);

  return (
    <li>
      <Link to={`/tasks/${task.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-paper">
        <UserAvatar user={task.assignee} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink">{task.title}</p>
          <p className={cn('mt-0.5 text-xs', due.overdue ? 'font-medium text-danger-500' : 'text-ink-faint')}>
            {due.label}
          </p>
        </div>
        <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
          <PriorityBadge priority={task.priority} />
          <StatusBadge status={task.status} />
        </div>
      </Link>
    </li>
  );
}

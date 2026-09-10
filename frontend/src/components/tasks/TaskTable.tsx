import { Link } from 'react-router-dom';
import { MessageSquare, Paperclip, Bell } from 'lucide-react';
import { PriorityBadge, StatusBadge } from '@/components/ui/badge';
import { UserAvatar } from '@/components/ui/avatar';
import { cn, describeDueDate } from '@/lib/utils';
import type { Task } from '@/types';

/**
 * The task list is a table on wide screens and a stack of cards on narrow ones.
 * Both render from the same data; only the layout differs.
 */
export function TaskTable({ tasks }: { tasks: Task[] }) {
  return (
    <>
      {/* Desktop */}
      <table className="hidden w-full border-collapse lg:table">
        <thead>
          <tr className="border-b border-line text-left">
            {['Task', 'Status', 'Priority', 'Assignee', 'Due', ''].map((heading, index) => (
              <th
                key={heading || index}
                scope="col"
                className="px-4 py-2.5 text-2xs font-semibold uppercase tracking-wide text-ink-faint"
              >
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => {
            const due = describeDueDate(task.dueDate);
            return (
              <tr key={task.id} className="border-b border-line last:border-0 hover:bg-paper/70">
                <td className="max-w-0 px-4 py-3">
                  <Link
                    to={`/tasks/${task.id}`}
                    className="block truncate text-sm font-medium text-ink hover:text-pine-700 hover:underline"
                  >
                    {task.title}
                  </Link>
                  <span className="mt-0.5 block truncate text-xs text-ink-faint">
                    {task.team?.name ?? 'No team'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={task.status} />
                </td>
                <td className="px-4 py-3">
                  <PriorityBadge priority={task.priority} />
                </td>
                <td className="px-4 py-3">
                  <span className="flex items-center gap-2">
                    <UserAvatar user={task.assignee} size="xs" />
                    <span className="truncate text-sm text-ink-muted">
                      {task.assignee?.name ?? 'Unassigned'}
                    </span>
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={cn(
                      'text-sm',
                      due.overdue ? 'font-medium text-danger-500' : due.soon ? 'font-medium text-gold-400' : 'text-ink-muted',
                    )}
                  >
                    {due.label}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <TaskCounts task={task} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Mobile and tablet */}
      <ul className="divide-y divide-line lg:hidden">
        {tasks.map((task) => {
          const due = describeDueDate(task.dueDate);
          return (
            <li key={task.id} className="p-4">
              <Link to={`/tasks/${task.id}`} className="block">
                <p className="text-sm font-medium text-ink">{task.title}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={task.status} />
                  <PriorityBadge priority={task.priority} />
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <UserAvatar user={task.assignee} size="xs" />
                    <span className="truncate text-xs text-ink-muted">
                      {task.assignee?.name ?? 'Unassigned'}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'shrink-0 text-xs',
                      due.overdue ? 'font-medium text-danger-500' : 'text-ink-faint',
                    )}
                  >
                    {due.label}
                  </span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function TaskCounts({ task }: { task: Task }) {
  const counts = task._count;
  if (!counts) return null;

  const items = [
    { icon: MessageSquare, value: counts.comments, label: 'comments' },
    { icon: Paperclip, value: counts.attachments, label: 'attachments' },
    { icon: Bell, value: counts.reminders, label: 'reminders' },
  ].filter((item) => item.value > 0);

  if (items.length === 0) return null;

  return (
    <span className="flex items-center gap-2.5 text-ink-faint">
      {items.map(({ icon: Icon, value, label }) => (
        <span key={label} className="flex items-center gap-1 text-xs" title={`${value} ${label}`}>
          <Icon className="h-3 w-3" aria-hidden />
          <span className="tabular">{value}</span>
        </span>
      ))}
    </span>
  );
}

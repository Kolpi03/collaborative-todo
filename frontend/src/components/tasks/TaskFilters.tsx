import { Search, SlidersHorizontal, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  ALL_VALUE,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { humanize } from '@/lib/utils';
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type OrganizationMember,
  type TaskFilters as Filters,
  type TaskPriority,
  type TaskStatus,
  type Team,
} from '@/types';

/**
 * Filter bar. Every control writes into the filter object that is sent to the
 * server as a query string, so the browser never receives rows it filters away.
 */
export function TaskFilterBar({
  filters,
  onChange,
  search,
  onSearchChange,
  members,
  teams,
}: {
  filters: Filters;
  onChange: (next: Partial<Filters>) => void;
  search: string;
  onSearchChange: (value: string) => void;
  members: OrganizationMember[];
  teams: Team[];
}) {
  const statusValue = filters.status?.[0] ?? ALL_VALUE;
  const priorityValue = filters.priority?.[0] ?? ALL_VALUE;
  const assigneeValue = filters.assigneeId ?? ALL_VALUE;
  const teamValue = filters.teamId ?? ALL_VALUE;
  const sortValue = `${filters.sortBy ?? 'createdAt'}:${filters.sortOrder ?? 'desc'}`;

  const isFiltered =
    Boolean(filters.status?.length) ||
    Boolean(filters.priority?.length) ||
    Boolean(filters.assigneeId) ||
    Boolean(filters.teamId) ||
    Boolean(filters.overdue) ||
    search.length > 0;

  function clearAll() {
    onSearchChange('');
    onChange({
      status: undefined,
      priority: undefined,
      assigneeId: undefined,
      teamId: undefined,
      overdue: undefined,
      page: 1,
    });
  }

  return (
    <div className="space-y-3 rounded-card border border-line bg-white p-3 shadow-card">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" aria-hidden />
          <Input
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search titles and descriptions"
            className="pl-9"
            aria-label="Search tasks"
          />
        </div>

        <Button
          variant={filters.overdue ? 'primary' : 'secondary'}
          size="md"
          onClick={() => onChange({ overdue: filters.overdue ? undefined : true, page: 1 })}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Overdue only
        </Button>

        {isFiltered && (
          <Button variant="ghost" size="md" onClick={clearAll}>
            <X className="h-3.5 w-3.5" />
            Clear
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        <Select
          value={statusValue}
          onValueChange={(value) =>
            onChange({ status: value === ALL_VALUE ? undefined : [value as TaskStatus], page: 1 })
          }
        >
          <SelectTrigger aria-label="Filter by status">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>Any status</SelectItem>
            {TASK_STATUSES.map((status) => (
              <SelectItem key={status} value={status}>
                {humanize(status)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={priorityValue}
          onValueChange={(value) =>
            onChange({
              priority: value === ALL_VALUE ? undefined : [value as TaskPriority],
              page: 1,
            })
          }
        >
          <SelectTrigger aria-label="Filter by priority">
            <SelectValue placeholder="Priority" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>Any priority</SelectItem>
            {TASK_PRIORITIES.map((priority) => (
              <SelectItem key={priority} value={priority}>
                {humanize(priority)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={assigneeValue}
          onValueChange={(value) =>
            onChange({ assigneeId: value === ALL_VALUE ? undefined : value, page: 1 })
          }
        >
          <SelectTrigger aria-label="Filter by assignee">
            <SelectValue placeholder="Assignee" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>Anyone</SelectItem>
            <SelectItem value="unassigned">Unassigned</SelectItem>
            {members.map((member) => (
              <SelectItem key={member.user.id} value={member.user.id}>
                {member.user.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={teamValue}
          onValueChange={(value) =>
            onChange({ teamId: value === ALL_VALUE ? undefined : value, page: 1 })
          }
        >
          <SelectTrigger aria-label="Filter by team">
            <SelectValue placeholder="Team" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>All teams</SelectItem>
            <SelectItem value="none">No team</SelectItem>
            {teams.map((team) => (
              <SelectItem key={team.id} value={team.id}>
                {team.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={sortValue}
          onValueChange={(value) => {
            const [sortBy, sortOrder] = value.split(':');
            onChange({ sortBy, sortOrder: sortOrder as 'asc' | 'desc', page: 1 });
          }}
        >
          <SelectTrigger aria-label="Sort tasks">
            <SelectValue placeholder="Sort" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="createdAt:desc">Newest first</SelectItem>
            <SelectItem value="createdAt:asc">Oldest first</SelectItem>
            <SelectItem value="dueDate:asc">Due date, soonest</SelectItem>
            <SelectItem value="dueDate:desc">Due date, latest</SelectItem>
            <SelectItem value="priority:desc">Priority, highest</SelectItem>
            <SelectItem value="priority:asc">Priority, lowest</SelectItem>
            <SelectItem value="title:asc">Title A–Z</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

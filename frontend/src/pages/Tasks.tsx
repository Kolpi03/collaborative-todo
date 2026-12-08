import * as React from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, ErrorState, PageHeader, SkeletonRows } from '@/components/common/states';
import { TaskFilterBar } from '@/components/tasks/TaskFilters';
import { TaskFormDialog } from '@/components/tasks/TaskFormDialog';
import { TaskTable } from '@/components/tasks/TaskTable';
import { useMembers, useOrganization, useTeams } from '@/hooks/useOrganizations';
import { useTasks } from '@/hooks/useTasks';
import { useDebounced } from '@/hooks/useDebounced';
import { useSocket } from '@/context/SocketContext';
import { can } from '@/hooks/usePermissions';
import type { TaskFilters } from '@/types';

export default function TasksPage() {
  const { organizationId } = useParams();
  const [searchParams] = useSearchParams();
  const { connected, joinOrganization, leaveOrganization } = useSocket();

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const debouncedSearch = useDebounced(search);

  // `?overdue=true` lets the dashboard deep-link straight into this view.
  const [filters, setFilters] = React.useState<TaskFilters>({
    page: 1,
    limit: 20,
    sortBy: 'createdAt',
    sortOrder: 'desc',
    overdue: searchParams.get('overdue') === 'true' ? true : undefined,
  });

  // Joining the organization room scopes real-time events to this workspace.
  React.useEffect(() => {
    if (!organizationId) return;
    if (!connected) return;
    joinOrganization(organizationId);
    return () => leaveOrganization(organizationId);
  }, [connected, organizationId, joinOrganization, leaveOrganization]);

  const { data: organization } = useOrganization(organizationId);
  const { data: memberData } = useMembers(organizationId);
  const { data: teams = [] } = useTeams(organizationId);

  const query = React.useMemo<TaskFilters>(
    () => ({ ...filters, search: debouncedSearch || undefined }),
    [filters, debouncedSearch],
  );

  const { data, isLoading, isError, refetch, isFetching } = useTasks(organizationId, query);

  const tasks = data?.items ?? [];
  const meta = data?.meta;
  const members = memberData?.members ?? [];
  const canCreate = can(organization?.role, 'task:create');

  function updateFilters(next: Partial<TaskFilters>) {
    setFilters((current) => ({ ...current, ...next }));
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tasks"
        description={organization?.name}
        actions={
          canCreate ? (
            <Button onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              New task
            </Button>
          ) : undefined
        }
      />

      <TaskFilterBar
        filters={query}
        onChange={updateFilters}
        search={search}
        onSearchChange={(value) => {
          setSearch(value);
          setFilters((current) => ({ ...current, page: 1 }));
        }}
        members={members}
        teams={teams}
      />

      <Card className="overflow-hidden">
        {isLoading ? (
          <SkeletonRows rows={6} />
        ) : isError ? (
          <ErrorState description="Tasks could not be loaded." onRetry={refetch} />
        ) : tasks.length === 0 ? (
          <EmptyState
            title="No tasks match these filters"
            description={
              search || filters.status || filters.priority || filters.overdue
                ? 'Try widening the filters, or clear them to see everything.'
                : 'Create the first task to get your team moving.'
            }
            action={
              canCreate ? (
                <Button onClick={() => setDialogOpen(true)}>
                  <Plus className="h-4 w-4" />
                  New task
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className={isFetching ? 'opacity-60 transition-opacity' : undefined}>
            <TaskTable tasks={tasks} />
          </div>
        )}
      </Card>

      {meta && meta.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-ink-muted">
            Page <span className="tabular">{meta.page}</span> of{' '}
            <span className="tabular">{meta.totalPages}</span> ·{' '}
            <span className="tabular">{meta.total}</span> tasks
          </p>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={!meta.hasPreviousPage}
              onClick={() => updateFilters({ page: meta.page - 1 })}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={!meta.hasNextPage}
              onClick={() => updateFilters({ page: meta.page + 1 })}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {organizationId && (
        <TaskFormDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          organizationId={organizationId}
          members={members}
          teams={teams}
          canAssign={can(organization?.role, 'task:assign')}
        />
      )}
    </div>
  );
}

import * as React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Trash2, UserMinus, UserPlus, UsersRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AvatarStack, UserAvatar } from '@/components/ui/avatar';
import { Input, Textarea } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common/states';
import { useMembers, useOrganization, useTeams } from '@/hooks/useOrganizations';
import { can } from '@/hooks/usePermissions';
import { useToast } from '@/context/ToastContext';
import { ApiError, api } from '@/lib/api';
import type { Team } from '@/types';

const schema = z.object({
  name: z.string().trim().min(2, 'Team name must be at least 2 characters').max(60),
  description: z.string().trim().max(500).optional(),
});

type FormValues = z.infer<typeof schema>;

export default function TeamsPage() {
  const { organizationId } = useParams();
  const { data: organization } = useOrganization(organizationId);
  const { data: teams = [], isLoading, isError, refetch } = useTeams(organizationId);
  const [createOpen, setCreateOpen] = React.useState(false);

  const canCreate = can(organization?.role, 'team:create');

  if (isLoading) return <LoadingState label="Loading teams" />;
  if (isError) return <ErrorState onRetry={refetch} />;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Teams"
        description="Group people so tasks land with the right part of the organization."
        actions={
          canCreate ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              New team
            </Button>
          ) : undefined
        }
      />

      {teams.length === 0 ? (
        <Card>
          <EmptyState
            icon={UsersRound}
            title="No teams yet"
            description="Teams are optional, but they make it easier to filter work and keep assignment sensible."
            action={
              canCreate ? (
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Create a team
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {teams.map((team) => (
            <TeamCard key={team.id} team={team} organizationRole={organization?.role} />
          ))}
        </div>
      )}

      {organizationId && (
        <TeamDialog open={createOpen} onOpenChange={setCreateOpen} organizationId={organizationId} />
      )}
    </div>
  );
}

function TeamCard({ team, organizationRole }: { team: Team; organizationRole?: string }) {
  const { organizationId } = useParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data: memberData } = useMembers(organizationId);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [addingMember, setAddingMember] = React.useState(false);

  const canManage = can(organizationRole as never, 'team:manage-members');
  const canDelete = can(organizationRole as never, 'team:delete');

  // Only organization members who are not already in this team can be added.
  const candidates = (memberData?.members ?? []).filter(
    (member) => !team.members.some((teamMember) => teamMember.user.id === member.user.id),
  );

  const addMember = useMutation({
    mutationFn: (userId: string) => api(`/teams/${team.id}/members`, { method: 'POST', body: { userId } }),
    onSuccess: () => {
      setAddingMember(false);
      void queryClient.invalidateQueries({ queryKey: ['teams', organizationId] });
    },
    onError: (error) =>
      toast.error('Could not add the member', error instanceof ApiError ? error.message : undefined),
  });

  const removeMember = useMutation({
    mutationFn: (userId: string) => api(`/teams/${team.id}/members/${userId}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['teams', organizationId] }),
    onError: (error) =>
      toast.error('Could not remove the member', error instanceof ApiError ? error.message : undefined),
  });

  const deleteTeam = useMutation({
    mutationFn: () => api(`/teams/${team.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Team deleted', 'Its tasks were kept and are now without a team.');
      void queryClient.invalidateQueries({ queryKey: ['teams', organizationId] });
    },
    onError: (error) =>
      toast.error('Could not delete the team', error instanceof ApiError ? error.message : undefined),
  });

  return (
    <Card>
      <CardHeader>
        <div className="min-w-0">
          <CardTitle>{team.name}</CardTitle>
          <p className="mt-0.5 line-clamp-1 text-xs text-ink-muted">
            {team.description ?? 'No description'}
          </p>
        </div>
        {canDelete && (
          <button
            onClick={() => setDeleteOpen(true)}
            className="shrink-0 rounded p-1.5 text-ink-faint transition-colors hover:bg-danger-50 hover:text-danger-500"
            aria-label={`Delete ${team.name}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="flex items-center justify-between">
          <AvatarStack users={team.members.map((member) => member.user)} />
          <Link
            to={`/organizations/${organizationId}/tasks?teamId=${team.id}`}
            className="text-xs text-pine-600 hover:underline"
          >
            <span className="tabular">{team._count?.tasks ?? 0}</span> tasks
          </Link>
        </div>

        {team.members.length > 0 && (
          <ul className="space-y-1.5 border-t border-line pt-3">
            {team.members.map((member) => (
              <li key={member.id} className="flex items-center gap-2">
                <UserAvatar user={member.user} size="xs" />
                <span className="min-w-0 flex-1 truncate text-xs text-ink-muted">{member.user.name}</span>
                {canManage && (
                  <button
                    onClick={() => removeMember.mutate(member.user.id)}
                    className="rounded p-1 text-ink-faint hover:text-danger-500"
                    aria-label={`Remove ${member.user.name} from ${team.name}`}
                  >
                    <UserMinus className="h-3 w-3" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {canManage &&
          (addingMember ? (
            <Select onValueChange={(userId) => addMember.mutate(userId)}>
              <SelectTrigger aria-label="Choose someone to add">
                <SelectValue placeholder="Choose a person…" />
              </SelectTrigger>
              <SelectContent>
                {candidates.length === 0 ? (
                  <div className="px-2 py-2 text-xs text-ink-muted">Everyone is already in this team.</div>
                ) : (
                  candidates.map((member) => (
                    <SelectItem key={member.user.id} value={member.user.id}>
                      {member.user.name}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          ) : (
            <Button variant="ghost" size="sm" className="w-full" onClick={() => setAddingMember(true)}>
              <UserPlus className="h-3.5 w-3.5" />
              Add member
            </Button>
          ))}
      </CardContent>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${team.name}?`}
        description="Tasks belonging to this team are kept, but they will no longer have a team."
        loading={deleteTeam.isPending}
        onConfirm={() => deleteTeam.mutate()}
      />
    </Card>
  );
}

function TeamDialog({
  open,
  onOpenChange,
  organizationId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const mutation = useMutation({
    mutationFn: (values: FormValues) =>
      api<Team>(`/organizations/${organizationId}/teams`, {
        method: 'POST',
        body: { name: values.name, description: values.description || null },
      }),
    onSuccess: () => {
      toast.success('Team created');
      reset();
      onOpenChange(false);
      void queryClient.invalidateQueries({ queryKey: ['teams', organizationId] });
    },
    onError: (error) =>
      toast.error('Could not create the team', error instanceof ApiError ? error.message : undefined),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader title="New team" description="You can add people to it once it exists." />
        <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
          <DialogBody>
            <Field label="Name" htmlFor="team-name" error={errors.name?.message}>
              <Input id="team-name" placeholder="Platform" invalid={Boolean(errors.name)} {...register('name')} />
            </Field>
            <Field label="Description" htmlFor="team-description" error={errors.description?.message}>
              <Textarea id="team-description" rows={3} placeholder="What does this team own?" {...register('description')} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              Create team
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

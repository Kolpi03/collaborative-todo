import * as React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import {
  ALL_VALUE,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog';
import { useToast } from '@/context/ToastContext';
import { ApiError, api } from '@/lib/api';
import { humanize } from '@/lib/utils';
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type OrganizationMember,
  type Task,
  type TaskPriority,
  type TaskStatus,
  type Team,
} from '@/types';

const schema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(160),
  description: z.string().trim().max(5000).optional(),
  status: z.enum(['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'COMPLETED', 'CANCELLED']),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']),
  teamId: z.string().optional(),
  assigneeId: z.string().optional(),
  dueDate: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

/** `datetime-local` needs `YYYY-MM-DDTHH:mm` in local time, not an ISO string. */
function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function TaskFormDialog({
  open,
  onOpenChange,
  organizationId,
  task,
  members,
  teams,
  canAssign,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
  task?: Task | null;
  members: OrganizationMember[];
  teams: Team[];
  canAssign: boolean;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const isEdit = Boolean(task);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '',
      description: '',
      status: 'TODO',
      priority: 'MEDIUM',
      teamId: ALL_VALUE,
      assigneeId: ALL_VALUE,
      dueDate: '',
    },
  });

  // Re-seed the form whenever the dialog opens for a different task.
  React.useEffect(() => {
    if (!open) return;
    reset({
      title: task?.title ?? '',
      description: task?.description ?? '',
      status: task?.status ?? 'TODO',
      priority: task?.priority ?? 'MEDIUM',
      teamId: task?.teamId ?? ALL_VALUE,
      assigneeId: task?.assignee?.id ?? ALL_VALUE,
      dueDate: toLocalInput(task?.dueDate ?? null),
    });
  }, [open, task, reset]);

  const selectedTeamId = watch('teamId');

  /**
   * The server requires an assignee to be in the selected team. Narrowing the
   * list here means the user cannot pick a combination that would be rejected.
   */
  const assignableMembers = React.useMemo(() => {
    if (!selectedTeamId || selectedTeamId === ALL_VALUE) return members;
    const team = teams.find((candidate) => candidate.id === selectedTeamId);
    if (!team) return members;
    const teamUserIds = new Set(team.members.map((member) => member.user.id));
    return members.filter((member) => teamUserIds.has(member.user.id));
  }, [members, teams, selectedTeamId]);

  const mutation = useMutation({
    mutationFn: (values: FormValues) => {
      const payload = {
        title: values.title,
        description: values.description?.trim() ? values.description : null,
        status: values.status,
        priority: values.priority,
        teamId: values.teamId === ALL_VALUE ? null : values.teamId,
        assigneeId: values.assigneeId === ALL_VALUE ? null : values.assigneeId,
        dueDate: values.dueDate ? new Date(values.dueDate).toISOString() : null,
      };

      return isEdit
        ? api<Task>(`/tasks/${task!.id}`, { method: 'PATCH', body: payload })
        : api<Task>(`/organizations/${organizationId}/tasks`, { method: 'POST', body: payload });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      if (task) void queryClient.invalidateQueries({ queryKey: ['task', task.id] });
      toast.success(isEdit ? 'Task updated' : 'Task created');
      onOpenChange(false);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.errors.length > 0) {
        Object.entries(error.fieldErrors).forEach(([field, message]) => {
          setError(field as keyof FormValues, { message });
        });
        return;
      }
      toast.error(
        isEdit ? 'Could not update the task' : 'Could not create the task',
        error instanceof ApiError ? error.message : undefined,
      );
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent wide>
        <DialogHeader
          title={isEdit ? 'Edit task' : 'New task'}
          description={isEdit ? undefined : 'Give it a clear title and decide who picks it up.'}
        />

        <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
          <DialogBody>
            <Field label="Title" htmlFor="title" error={errors.title?.message}>
              <Input
                id="title"
                placeholder="Ship the billing screen"
                invalid={Boolean(errors.title)}
                {...register('title')}
              />
            </Field>

            <Field label="Description" htmlFor="description" error={errors.description?.message}>
              <Textarea
                id="description"
                rows={4}
                placeholder="What needs to happen, and how will we know it is done?"
                {...register('description')}
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Status">
                <Select value={watch('status')} onValueChange={(value) => setValue('status', value as TaskStatus)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TASK_STATUSES.map((status) => (
                      <SelectItem key={status} value={status}>
                        {humanize(status)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Priority">
                <Select
                  value={watch('priority')}
                  onValueChange={(value) => setValue('priority', value as TaskPriority)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TASK_PRIORITIES.map((priority) => (
                      <SelectItem key={priority} value={priority}>
                        {humanize(priority)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Team">
                <Select
                  value={watch('teamId')}
                  onValueChange={(value) => {
                    setValue('teamId', value);
                    // Changing team can invalidate the current assignee.
                    setValue('assigneeId', ALL_VALUE);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="No team" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_VALUE}>No team</SelectItem>
                    {teams.map((team) => (
                      <SelectItem key={team.id} value={team.id}>
                        {team.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field
                label="Assignee"
                error={errors.assigneeId?.message}
                hint={canAssign ? undefined : 'Your role cannot assign work to other people.'}
              >
                <Select
                  value={watch('assigneeId')}
                  onValueChange={(value) => setValue('assigneeId', value)}
                  disabled={!canAssign}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Unassigned" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_VALUE}>Unassigned</SelectItem>
                    {assignableMembers.map((member) => (
                      <SelectItem key={member.user.id} value={member.user.id}>
                        {member.user.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <Field label="Due date" htmlFor="dueDate" error={errors.dueDate?.message}>
              <Input id="dueDate" type="datetime-local" {...register('dueDate')} />
            </Field>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting || mutation.isPending}>
              {isEdit ? 'Save changes' : 'Create task'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

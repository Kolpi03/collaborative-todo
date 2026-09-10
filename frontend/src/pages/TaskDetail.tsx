import * as React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bell,
  Download,
  Paperclip,
  Pencil,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PriorityBadge, StatusBadge } from '@/components/ui/badge';
import { UserAvatar } from '@/components/ui/avatar';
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
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { ErrorState, LoadingState } from '@/components/common/states';
import { TaskFormDialog } from '@/components/tasks/TaskFormDialog';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useMembers, useTeams, useOrganization } from '@/hooks/useOrganizations';
import { useTask } from '@/hooks/useTasks';
import { can, canEditTask } from '@/hooks/usePermissions';
import { ApiError, api, apiRequest, downloadAttachment } from '@/lib/api';
import {
  cn,
  describeDueDate,
  formatBytes,
  formatDateTime,
  humanize,
  relativeTime,
} from '@/lib/utils';
import { TASK_STATUSES, type Attachment, type Comment, type TaskDetail, type TaskStatus } from '@/types';

export default function TaskDetailPage() {
  const { taskId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const { data: task, isLoading, isError, refetch } = useTask(taskId);
  const { data: organization } = useOrganization(task?.organizationId);
  const { data: memberData } = useMembers(task?.organizationId);
  const { data: teams = [] } = useTeams(task?.organizationId);

  const [editOpen, setEditOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);

  const deleteTask = useMutation({
    mutationFn: () => api(`/tasks/${taskId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      toast.success('Task deleted');
      navigate(`/organizations/${task?.organizationId}/tasks`);
    },
    onError: (error) =>
      toast.error('Could not delete the task', error instanceof ApiError ? error.message : undefined),
  });

  const updateStatus = useMutation({
    mutationFn: (status: TaskStatus) => api(`/tasks/${taskId}`, { method: 'PATCH', body: { status } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['task', taskId] });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
    onError: (error) =>
      toast.error('Could not update the status', error instanceof ApiError ? error.message : undefined),
  });

  if (isLoading) return <LoadingState label="Loading task" />;
  if (isError || !task) return <ErrorState description="This task could not be loaded." onRetry={refetch} />;

  const role = task.viewerRole;
  const editable = canEditTask(role, task, user?.id);
  const due = describeDueDate(task.dueDate);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link to={`/organizations/${task.organizationId}/tasks`}>
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to tasks
          </Link>
        </Button>

        {editable && (
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Button>
            {(can(role, 'task:delete') || task.creator.id === user?.id) && (
              <Button variant="ghost" size="sm" onClick={() => setDeleteOpen(true)}>
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-5">
          <Card>
            <CardContent className="pt-5">
              <h1 className="font-display text-xl font-semibold leading-snug text-ink">{task.title}</h1>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <StatusBadge status={task.status} />
                <PriorityBadge priority={task.priority} />
                {task.team && (
                  <span className="text-xs text-ink-muted">in {task.team.name}</span>
                )}
              </div>

              <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-ink-muted">
                {task.description || 'No description was added to this task.'}
              </p>

              {editable && (
                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                  <span className="text-xs font-medium text-ink-muted">Move to</span>
                  {TASK_STATUSES.filter((status) => status !== task.status).map((status) => (
                    <Button
                      key={status}
                      variant="secondary"
                      size="sm"
                      disabled={updateStatus.isPending}
                      onClick={() => updateStatus.mutate(status)}
                    >
                      {humanize(status)}
                    </Button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <CommentSection task={task} />
          <ActivitySection task={task} />
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <DetailRow label="Assignee">
                <span className="flex items-center gap-2">
                  <UserAvatar user={task.assignee} size="xs" />
                  <span className="text-ink">{task.assignee?.name ?? 'Unassigned'}</span>
                </span>
              </DetailRow>
              <DetailRow label="Created by">
                <span className="flex items-center gap-2">
                  <UserAvatar user={task.creator} size="xs" />
                  <span className="text-ink">{task.creator.name}</span>
                </span>
              </DetailRow>
              <DetailRow label="Team">
                <span className="text-ink">{task.team?.name ?? 'No team'}</span>
              </DetailRow>
              <DetailRow label="Due">
                <span className={cn(due.overdue ? 'font-medium text-danger-500' : 'text-ink')}>
                  {task.dueDate ? formatDateTime(task.dueDate) : 'No due date'}
                </span>
              </DetailRow>
              {task.completedAt && (
                <DetailRow label="Completed">
                  <span className="text-ink">{formatDateTime(task.completedAt)}</span>
                </DetailRow>
              )}
              <DetailRow label="Created">
                <span className="text-ink">{formatDateTime(task.createdAt)}</span>
              </DetailRow>
            </CardContent>
          </Card>

          <AttachmentSection task={task} />
          <ReminderSection task={task} />
        </div>
      </div>

      {organization && (
        <TaskFormDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          organizationId={task.organizationId}
          task={task}
          members={memberData?.members ?? []}
          teams={teams}
          canAssign={can(role, 'task:assign')}
        />
      )}

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this task?"
        description={`"${task.title}" and its comments, attachments and reminders will be removed. This cannot be undone.`}
        loading={deleteTask.isPending}
        onConfirm={() => deleteTask.mutate()}
      />
    </div>
  );
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="shrink-0 text-xs text-ink-faint">{label}</span>
      <span className="min-w-0 truncate text-right">{children}</span>
    </div>
  );
}

function CommentSection({ task }: { task: TaskDetail }) {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [content, setContent] = React.useState('');

  const canComment = can(task.viewerRole, 'comment:create');
  const canModerate = can(task.viewerRole, 'comment:moderate');

  const addComment = useMutation({
    mutationFn: (value: string) =>
      api<Comment>(`/tasks/${task.id}/comments`, { method: 'POST', body: { content: value } }),
    onSuccess: () => {
      setContent('');
      void queryClient.invalidateQueries({ queryKey: ['task', task.id] });
    },
    onError: (error) =>
      toast.error('Could not post the comment', error instanceof ApiError ? error.message : undefined),
  });

  const deleteComment = useMutation({
    mutationFn: (commentId: string) => api(`/comments/${commentId}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['task', task.id] }),
    onError: (error) =>
      toast.error('Could not delete the comment', error instanceof ApiError ? error.message : undefined),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Comments <span className="ml-1 text-ink-faint tabular">{task.comments.length}</span>
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-4 px-0 pb-0">
        {task.comments.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-ink-muted">
            No comments yet. Start the conversation below.
          </p>
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {task.comments.map((comment) => (
              <li key={comment.id} className="flex gap-3 px-5 py-4">
                <UserAvatar user={comment.user} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-medium text-ink">{comment.user.name}</span>
                    <span className="text-2xs text-ink-faint">{relativeTime(comment.createdAt)}</span>
                    {comment.createdAt !== comment.updatedAt && (
                      <span className="text-2xs text-ink-faint">(edited)</span>
                    )}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-ink-muted">{comment.content}</p>
                </div>

                {(comment.user.id === user?.id || canModerate) && (
                  <button
                    onClick={() => deleteComment.mutate(comment.id)}
                    className="shrink-0 self-start rounded p-1 text-ink-faint transition-colors hover:bg-danger-50 hover:text-danger-500"
                    aria-label="Delete comment"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {canComment ? (
          <form
            className="flex gap-2 border-t border-line px-5 py-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (content.trim()) addComment.mutate(content.trim());
            }}
          >
            <UserAvatar user={user} size="sm" />
            <Textarea
              value={content}
              onChange={(event) => setContent(event.target.value)}
              placeholder="Add a comment…"
              rows={2}
              className="min-h-0 flex-1"
              maxLength={2000}
            />
            <Button
              type="submit"
              size="icon"
              className="self-end"
              disabled={!content.trim()}
              loading={addComment.isPending}
              aria-label="Post comment"
            >
              <Send className="h-4 w-4" />
            </Button>
          </form>
        ) : (
          <p className="border-t border-line px-5 py-4 text-xs text-ink-faint">
            Your role can read this discussion but not add to it.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function AttachmentSection({ task }: { task: TaskDetail }) {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const inputRef = React.useRef<HTMLInputElement>(null);

  const canUpload = can(task.viewerRole, 'attachment:upload');
  const canDeleteAny = can(task.viewerRole, 'comment:moderate');

  const upload = useMutation({
    mutationFn: (file: File) => {
      const formData = new FormData();
      formData.append('file', file);
      // No Content-Type header: the browser must set the multipart boundary.
      return apiRequest<Attachment>(`/tasks/${task.id}/attachments`, {
        method: 'POST',
        formData,
      });
    },
    onSuccess: () => {
      toast.success('File uploaded');
      void queryClient.invalidateQueries({ queryKey: ['task', task.id] });
    },
    onError: (error) =>
      toast.error('Upload failed', error instanceof ApiError ? error.message : undefined),
  });

  const remove = useMutation({
    mutationFn: (attachmentId: string) => api(`/attachments/${attachmentId}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['task', task.id] }),
    onError: (error) =>
      toast.error('Could not delete the file', error instanceof ApiError ? error.message : undefined),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Attachments <span className="ml-1 text-ink-faint tabular">{task.attachments.length}</span>
        </CardTitle>
        {canUpload && (
          <Button variant="ghost" size="sm" onClick={() => inputRef.current?.click()} loading={upload.isPending}>
            <Upload className="h-3.5 w-3.5" />
            Upload
          </Button>
        )}
      </CardHeader>

      <CardContent className="px-0 pb-0">
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.zip"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) upload.mutate(file);
            event.target.value = '';
          }}
        />

        {task.attachments.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-ink-muted">
            {canUpload ? 'No files yet. PDF, DOC, TXT, images and ZIP up to 10MB.' : 'No files attached.'}
          </p>
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {task.attachments.map((attachment) => (
              <li key={attachment.id} className="flex items-center gap-2.5 px-5 py-3">
                <Paperclip className="h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-ink">{attachment.originalName}</p>
                  <p className="text-2xs text-ink-faint">
                    {formatBytes(attachment.size)} · {attachment.uploadedBy.name}
                  </p>
                </div>
                <button
                  onClick={() =>
                    void downloadAttachment(attachment.id, attachment.originalName).catch(() =>
                      toast.error('Could not download this file'),
                    )
                  }
                  className="shrink-0 rounded p-1 text-ink-faint transition-colors hover:bg-paper hover:text-pine-600"
                  aria-label={`Download ${attachment.originalName}`}
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
                {(attachment.uploadedById === user?.id || canDeleteAny) && (
                  <button
                    onClick={() => remove.mutate(attachment.id)}
                    className="shrink-0 rounded p-1 text-ink-faint transition-colors hover:bg-danger-50 hover:text-danger-500"
                    aria-label={`Delete ${attachment.originalName}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

const REMINDER_OFFSETS = [
  { value: '10', label: '10 minutes before' },
  { value: '30', label: '30 minutes before' },
  { value: '60', label: '1 hour before' },
  { value: '1440', label: '1 day before' },
  { value: ALL_VALUE, label: 'Custom time' },
];

function ReminderSection({ task }: { task: TaskDetail }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [offset, setOffset] = React.useState('60');
  const [customTime, setCustomTime] = React.useState('');

  const canRemind = can(task.viewerRole, 'reminder:create');
  const isCustom = offset === ALL_VALUE;

  const create = useMutation({
    mutationFn: () =>
      api(`/tasks/${task.id}/reminders`, {
        method: 'POST',
        body: isCustom
          ? { reminderTime: new Date(customTime).toISOString() }
          : { offsetMinutes: Number(offset) },
      }),
    onSuccess: () => {
      toast.success('Reminder scheduled');
      setCustomTime('');
      void queryClient.invalidateQueries({ queryKey: ['task', task.id] });
    },
    onError: (error) =>
      toast.error('Could not schedule the reminder', error instanceof ApiError ? error.message : undefined),
  });

  const remove = useMutation({
    mutationFn: (reminderId: string) => api(`/reminders/${reminderId}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['task', task.id] }),
    onError: (error) =>
      toast.error('Could not remove the reminder', error instanceof ApiError ? error.message : undefined),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Reminders</CardTitle>
      </CardHeader>

      <CardContent className="space-y-3">
        {task.reminders.length > 0 && (
          <ul className="space-y-2">
            {task.reminders.map((reminder) => (
              <li
                key={reminder.id}
                className="flex items-center gap-2 rounded-md border border-line bg-paper px-3 py-2"
              >
                <Bell className="h-3.5 w-3.5 shrink-0 text-pine-600" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs text-ink">{formatDateTime(reminder.reminderTime)}</p>
                  <p className="text-2xs text-ink-faint">{humanize(reminder.status)}</p>
                </div>
                {reminder.status === 'PENDING' && (
                  <button
                    onClick={() => remove.mutate(reminder.id)}
                    className="shrink-0 rounded p-1 text-ink-faint hover:text-danger-500"
                    aria-label="Cancel reminder"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {canRemind ? (
          <div className="space-y-2">
            <Select value={offset} onValueChange={setOffset}>
              <SelectTrigger aria-label="Reminder timing">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REMINDER_OFFSETS.map((item) => (
                  <SelectItem
                    key={item.value}
                    value={item.value}
                    // Offsets need a due date to count back from.
                    disabled={item.value !== ALL_VALUE && !task.dueDate}
                  >
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {isCustom && (
              <Input
                type="datetime-local"
                value={customTime}
                onChange={(event) => setCustomTime(event.target.value)}
                aria-label="Custom reminder time"
              />
            )}

            {!task.dueDate && !isCustom && (
              <p className="text-2xs text-ink-faint">
                This task has no due date, so pick a custom time instead.
              </p>
            )}

            <Button
              size="sm"
              className="w-full"
              loading={create.isPending}
              disabled={isCustom ? !customTime : !task.dueDate}
              onClick={() => create.mutate()}
            >
              <Bell className="h-3.5 w-3.5" />
              Remind me
            </Button>
          </div>
        ) : (
          <p className="text-xs text-ink-faint">Your role cannot set reminders.</p>
        )}
      </CardContent>
    </Card>
  );
}

function ActivitySection({ task }: { task: TaskDetail }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Activity</CardTitle>
      </CardHeader>
      <CardContent className="px-0 pb-0">
        {task.activity.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-ink-muted">No activity recorded yet.</p>
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {task.activity.map((entry) => (
              <li key={entry.id} className="flex items-start gap-2.5 px-5 py-3">
                <UserAvatar user={entry.user} size="xs" className="mt-0.5" />
                <p className="flex-1 text-xs leading-relaxed text-ink-muted">
                  <span className="font-medium text-ink">{entry.user.name}</span> {entry.message}
                  <span className="ml-1.5 text-ink-faint">{relativeTime(entry.createdAt)}</span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

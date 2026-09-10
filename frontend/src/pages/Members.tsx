import * as React from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { MailPlus, Trash2, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { RoleBadge } from '@/components/ui/badge';
import { UserAvatar } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common/states';
import { useMembers, useOrganization } from '@/hooks/useOrganizations';
import { can } from '@/hooks/usePermissions';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError, api } from '@/lib/api';
import { formatDate, humanize } from '@/lib/utils';
import { ASSIGNABLE_ROLES, type OrgRole, type OrganizationMember } from '@/types';

export default function MembersPage() {
  const { organizationId } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const { data: organization } = useOrganization(organizationId);
  const { data, isLoading, isError, refetch } = useMembers(organizationId);

  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [removing, setRemoving] = React.useState<OrganizationMember | null>(null);

  const canInvite = can(organization?.role, 'member:invite');
  const canChangeRole = can(organization?.role, 'member:change-role');
  const canRemove = can(organization?.role, 'member:remove');

  const changeRole = useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: OrgRole }) =>
      api(`/organizations/${organizationId}/members/${memberId}`, { method: 'PATCH', body: { role } }),
    onSuccess: () => {
      toast.success('Role updated');
      void queryClient.invalidateQueries({ queryKey: ['members', organizationId] });
    },
    onError: (error) =>
      toast.error('Could not change the role', error instanceof ApiError ? error.message : undefined),
  });

  const removeMember = useMutation({
    mutationFn: (memberId: string) =>
      api(`/organizations/${organizationId}/members/${memberId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Member removed');
      setRemoving(null);
      void queryClient.invalidateQueries({ queryKey: ['members', organizationId] });
    },
    onError: (error) =>
      toast.error('Could not remove the member', error instanceof ApiError ? error.message : undefined),
  });

  if (isLoading) return <LoadingState label="Loading members" />;
  if (isError || !data) return <ErrorState onRetry={refetch} />;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Members"
        description={`${data.members.length} people in ${organization?.name ?? 'this organization'}`}
        actions={
          canInvite ? (
            <Button onClick={() => setInviteOpen(true)}>
              <UserPlus className="h-4 w-4" />
              Invite
            </Button>
          ) : undefined
        }
      />

      <Card className="overflow-hidden">
        <ul className="divide-y divide-line">
          {data.members.map((member) => {
            const isSelf = member.user.id === user?.id;
            const isOwner = member.role === 'OWNER';

            return (
              <li key={member.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <UserAvatar user={member.user} size="md" />

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">
                    {member.user.name}
                    {isSelf && <span className="ml-1.5 text-xs font-normal text-ink-faint">(you)</span>}
                  </p>
                  <p className="truncate text-xs text-ink-muted">
                    {member.user.jobTitle ? `${member.user.jobTitle} · ` : ''}
                    {member.user.email}
                  </p>
                </div>

                <span className="hidden text-xs text-ink-faint sm:block">
                  Joined {formatDate(member.joinedAt)}
                </span>

                {/* The owner's role is fixed, and nobody can change their own. */}
                {canChangeRole && !isOwner && !isSelf ? (
                  <Select
                    value={member.role}
                    onValueChange={(role) => changeRole.mutate({ memberId: member.id, role: role as OrgRole })}
                  >
                    <SelectTrigger className="h-8 w-32" aria-label={`Role for ${member.user.name}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ASSIGNABLE_ROLES.map((role) => (
                        <SelectItem key={role} value={role}>
                          {humanize(role)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <RoleBadge role={member.role} />
                )}

                {canRemove && !isOwner && !isSelf && (
                  <button
                    onClick={() => setRemoving(member)}
                    className="rounded p-1.5 text-ink-faint transition-colors hover:bg-danger-50 hover:text-danger-500"
                    aria-label={`Remove ${member.user.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      {data.invitations.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Pending invitations</CardTitle>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            <ul className="divide-y divide-line border-t border-line">
              {data.invitations.map((invitation) => (
                <li key={invitation.id} className="flex items-center gap-3 px-5 py-3">
                  <MailPlus className="h-4 w-4 shrink-0 text-ink-faint" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-ink">{invitation.email}</p>
                    <p className="text-2xs text-ink-faint">
                      Invited by {invitation.invitedBy.name} · expires {formatDate(invitation.expiresAt)}
                    </p>
                  </div>
                  <RoleBadge role={invitation.role} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {organizationId && (
        <InviteDialog open={inviteOpen} onOpenChange={setInviteOpen} organizationId={organizationId} />
      )}

      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Remove this member?"
        description={`${removing?.user.name ?? 'This person'} will lose access to the organization and every team inside it.`}
        confirmLabel="Remove"
        loading={removeMember.isPending}
        onConfirm={() => removing && removeMember.mutate(removing.id)}
      />
    </div>
  );
}

const inviteSchema = z.object({
  email: z.string().min(1, 'Email is required').email('Enter a valid email address'),
  role: z.enum(['ADMIN', 'MEMBER', 'VIEWER']),
});

type InviteValues = z.infer<typeof inviteSchema>;

function InviteDialog({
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
    watch,
    setValue,
    formState: { errors },
  } = useForm<InviteValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: '', role: 'MEMBER' },
  });

  const mutation = useMutation({
    mutationFn: (values: InviteValues) =>
      api<{ type: string }>(`/organizations/${organizationId}/members/invite`, {
        method: 'POST',
        body: values,
      }),
    onSuccess: (result) => {
      toast.success(
        result.type === 'member' ? 'Member added' : 'Invitation created',
        result.type === 'member'
          ? 'They already had an account, so they now have access.'
          : 'They will join once they register with this email.',
      );
      reset();
      onOpenChange(false);
      void queryClient.invalidateQueries({ queryKey: ['members', organizationId] });
    },
    onError: (error) =>
      toast.error('Could not send the invitation', error instanceof ApiError ? error.message : undefined),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader
          title="Invite someone"
          description="Registered users are added immediately. Everyone else gets a pending invitation."
        />
        <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
          <DialogBody>
            <Field label="Email" htmlFor="invite-email" error={errors.email?.message}>
              <Input
                id="invite-email"
                type="email"
                placeholder="colleague@company.com"
                invalid={Boolean(errors.email)}
                {...register('email')}
              />
            </Field>

            <Field label="Role" error={errors.role?.message} hint="Viewers get read-only access.">
              <Select value={watch('role')} onValueChange={(value) => setValue('role', value as 'ADMIN' | 'MEMBER' | 'VIEWER')}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ASSIGNABLE_ROLES.map((role) => (
                    <SelectItem key={role} value={role}>
                      {humanize(role)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              Send invitation
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

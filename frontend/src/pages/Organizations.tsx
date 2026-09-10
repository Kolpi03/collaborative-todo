import * as React from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, Plus, Users, UsersRound, CheckSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { RoleBadge } from '@/components/ui/badge';
import { Input, Textarea } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/common/states';
import { useOrganizations } from '@/hooks/useOrganizations';
import { useToast } from '@/context/ToastContext';
import { ApiError, api } from '@/lib/api';
import type { Organization } from '@/types';

const schema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  description: z.string().trim().max(500).optional(),
});

type FormValues = z.infer<typeof schema>;

export default function OrganizationsPage() {
  const { data: organizations = [], isLoading, isError, refetch } = useOrganizations();
  const [dialogOpen, setDialogOpen] = React.useState(false);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Organizations"
        description="Every workspace you belong to."
        actions={
          <Button onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4" />
            New organization
          </Button>
        }
      />

      {isLoading ? (
        <LoadingState />
      ) : isError ? (
        <ErrorState onRetry={refetch} />
      ) : organizations.length === 0 ? (
        <Card>
          <EmptyState
            icon={Building2}
            title="No organizations yet"
            description="An organization holds your teams, members and tasks. Create one to begin."
            action={
              <Button onClick={() => setDialogOpen(true)}>
                <Plus className="h-4 w-4" />
                Create organization
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {organizations.map((organization) => (
            <OrganizationCard key={organization.id} organization={organization} />
          ))}
        </div>
      )}

      <CreateOrganizationDialog open={dialogOpen} onOpenChange={setDialogOpen} />
    </div>
  );
}

function OrganizationCard({ organization }: { organization: Organization }) {
  const counts = organization.counts;

  return (
    <Card className="transition-shadow hover:shadow-raised">
      <Link to={`/organizations/${organization.id}/tasks`} className="block">
        <CardContent className="pt-5">
          <div className="flex items-start justify-between gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-pine-600 text-white">
              <Building2 className="h-4 w-4" aria-hidden />
            </span>
            <RoleBadge role={organization.role} />
          </div>

          <h3 className="mt-3 truncate font-display text-base font-semibold text-ink">
            {organization.name}
          </h3>
          <p className="mt-1 line-clamp-2 min-h-[2.5rem] text-sm text-ink-muted">
            {organization.description ?? 'No description yet.'}
          </p>

          {counts && (
            <div className="mt-4 flex items-center gap-4 border-t border-line pt-3 text-xs text-ink-muted">
              <span className="flex items-center gap-1.5">
                <CheckSquare className="h-3.5 w-3.5" aria-hidden />
                <span className="tabular">{counts.tasks}</span> tasks
              </span>
              <span className="flex items-center gap-1.5">
                <UsersRound className="h-3.5 w-3.5" aria-hidden />
                <span className="tabular">{counts.teams}</span> teams
              </span>
              <span className="flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" aria-hidden />
                <span className="tabular">{counts.members}</span> members
              </span>
            </div>
          )}
        </CardContent>
      </Link>
    </Card>
  );
}

function CreateOrganizationDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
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
      api<Organization>('/organizations', {
        method: 'POST',
        body: { name: values.name, description: values.description || null },
      }),
    onSuccess: (organization) => {
      void queryClient.invalidateQueries({ queryKey: ['organizations'] });
      toast.success('Organization created', `You are the owner of ${organization.name}.`);
      reset();
      onOpenChange(false);
    },
    onError: (error) => {
      toast.error('Could not create the organization', error instanceof ApiError ? error.message : undefined);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader
          title="New organization"
          description="You will be its owner and can invite people straight away."
        />
        <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
          <DialogBody>
            <Field label="Name" htmlFor="org-name" error={errors.name?.message}>
              <Input id="org-name" placeholder="Northwind Labs" invalid={Boolean(errors.name)} {...register('name')} />
            </Field>
            <Field label="Description" htmlFor="org-description" error={errors.description?.message}>
              <Textarea id="org-description" rows={3} placeholder="What does this group work on?" {...register('description')} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              Create
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

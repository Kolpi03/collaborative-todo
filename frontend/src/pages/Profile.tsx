import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { UserAvatar } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { PageHeader } from '@/components/common/states';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError, api } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import type { User } from '@/types';

const schema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  jobTitle: z.string().trim().max(80).optional(),
  timezone: z.string().trim().max(64).optional(),
});

type FormValues = z.infer<typeof schema>;

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const toast = useToast();

  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: {
      name: user?.name ?? '',
      jobTitle: user?.jobTitle ?? '',
      timezone: user?.timezone ?? 'UTC',
    },
  });

  const mutation = useMutation({
    mutationFn: (values: FormValues) =>
      api<User>('/auth/me', {
        method: 'PATCH',
        body: { ...values, jobTitle: values.jobTitle || null },
      }),
    onSuccess: (updated) => {
      updateUser(updated);
      toast.success('Profile updated');
    },
    onError: (error) =>
      toast.error('Could not save your profile', error instanceof ApiError ? error.message : undefined),
  });

  if (!user) return null;

  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader title="Profile" description="How you appear to the rest of your organizations." />

      <Card>
        <CardContent className="flex items-center gap-4 pt-5">
          <UserAvatar user={user} size="lg" />
          <div className="min-w-0">
            <p className="truncate font-display text-base font-semibold text-ink">{user.name}</p>
            <p className="truncate text-sm text-ink-muted">{user.email}</p>
            <p className="mt-0.5 text-xs text-ink-faint">Joined {formatDate(user.createdAt)}</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit((values) => mutation.mutate(values))} className="space-y-4" noValidate>
            <Field label="Full name" htmlFor="name" error={errors.name?.message}>
              <Input id="name" invalid={Boolean(errors.name)} {...register('name')} />
            </Field>

            <Field label="Job title" htmlFor="jobTitle" error={errors.jobTitle?.message}>
              <Input id="jobTitle" placeholder="Backend Engineer" {...register('jobTitle')} />
            </Field>

            <Field
              label="Timezone"
              htmlFor="timezone"
              error={errors.timezone?.message}
              hint="Used when reminders are described to you."
            >
              <Input id="timezone" placeholder="Asia/Kolkata" {...register('timezone')} />
            </Field>

            <Field label="Email" htmlFor="email" hint="Your email address cannot be changed here.">
              <Input id="email" value={user.email} disabled readOnly />
            </Field>

            <Button type="submit" loading={mutation.isPending} disabled={!isDirty}>
              Save changes
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

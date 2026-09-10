import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { PageHeader } from '@/components/common/states';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { ApiError, api } from '@/lib/api';

const schema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[a-z]/, 'Include a lowercase letter')
      .regex(/[A-Z]/, 'Include an uppercase letter')
      .regex(/[0-9]/, 'Include a number'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type FormValues = z.infer<typeof schema>;

export default function SettingsPage() {
  const { logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const mutation = useMutation({
    mutationFn: (values: FormValues) =>
      api('/auth/change-password', {
        method: 'PATCH',
        body: { currentPassword: values.currentPassword, newPassword: values.newPassword },
      }),
    onSuccess: async () => {
      reset();
      toast.success('Password changed', 'Sign in again with your new password.');
      // Changing the password revokes every session, so end this one cleanly.
      await logout();
      navigate('/login');
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 400) {
        setError('currentPassword', { message: 'Current password is incorrect' });
        return;
      }
      toast.error('Could not change your password', error instanceof ApiError ? error.message : undefined);
    },
  });

  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader title="Settings" description="Account security." />

      <Card>
        <CardHeader>
          <CardTitle>Change password</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit((values) => mutation.mutate(values))} className="space-y-4" noValidate>
            <Field label="Current password" htmlFor="currentPassword" error={errors.currentPassword?.message}>
              <Input
                id="currentPassword"
                type="password"
                autoComplete="current-password"
                invalid={Boolean(errors.currentPassword)}
                {...register('currentPassword')}
              />
            </Field>

            <Field
              label="New password"
              htmlFor="newPassword"
              error={errors.newPassword?.message}
              hint="At least 8 characters, with upper and lowercase letters and a number."
            >
              <Input
                id="newPassword"
                type="password"
                autoComplete="new-password"
                invalid={Boolean(errors.newPassword)}
                {...register('newPassword')}
              />
            </Field>

            <Field label="Confirm new password" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
              <Input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                invalid={Boolean(errors.confirmPassword)}
                {...register('confirmPassword')}
              />
            </Field>

            <p className="text-xs text-ink-faint">
              Changing your password signs you out everywhere, including this device.
            </p>

            <Button type="submit" loading={mutation.isPending}>
              Change password
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

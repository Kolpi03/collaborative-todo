import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { AuthShell } from './AuthShell';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';

const schema = z.object({
  email: z.string().min(1, 'Email is required').email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type FormValues = z.infer<typeof schema>;

const DEMO_ACCOUNTS = [
  { email: 'owner@example.com', role: 'Owner' },
  { email: 'admin@example.com', role: 'Admin' },
  { email: 'member@example.com', role: 'Member' },
  { email: 'viewer@example.com', role: 'Viewer' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await login(values.email, values.password);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from ?? '/dashboard', { replace: true });
    } catch (error) {
      setFormError(
        error instanceof ApiError ? error.message : 'Could not sign in. Please try again.',
      );
    }
  });

  /** Fills the form so a reviewer can try each role without typing. */
  function useDemoAccount(email: string) {
    setValue('email', email);
    setValue('password', 'Password123!');
  }

  return (
    <AuthShell
      title="Sign in"
      subtitle="Pick up where your team left off."
      footer={
        <>
          New here?{' '}
          <Link to="/register" className="font-medium text-pine-600 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {formError && (
          <div className="rounded-md border border-danger-100 bg-danger-50 px-3 py-2 text-sm text-danger-500" role="alert">
            {formError}
          </div>
        )}

        <Field label="Email" htmlFor="email" error={errors.email?.message}>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            invalid={Boolean(errors.email)}
            {...register('email')}
          />
        </Field>

        <Field label="Password" htmlFor="password" error={errors.password?.message}>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            invalid={Boolean(errors.password)}
            {...register('password')}
          />
        </Field>

        <Button type="submit" className="w-full" loading={isSubmitting}>
          Sign in
        </Button>
      </form>

      <div className="mt-6 rounded-md border border-line bg-paper p-3">
        <p className="mb-2 text-2xs font-semibold uppercase tracking-wide text-ink-faint">
          Demo accounts — password Password123!
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {DEMO_ACCOUNTS.map((account) => (
            <button
              key={account.email}
              type="button"
              onClick={() => useDemoAccount(account.email)}
              className="rounded border border-line bg-white px-2 py-1.5 text-left text-xs transition-colors hover:border-pine-300 hover:bg-pine-50"
            >
              <span className="block font-medium text-ink">{account.role}</span>
              <span className="block truncate text-2xs text-ink-faint">{account.email}</span>
            </button>
          ))}
        </div>
      </div>
    </AuthShell>
  );
}

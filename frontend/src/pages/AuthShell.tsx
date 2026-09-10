import type { ReactNode } from 'react';

/**
 * Split layout for the signed-out screens. The left panel states what the
 * product does so the login page is not a bare form on an empty background.
 */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-pine-900 p-10 lg:flex">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded bg-gold-300 font-display text-base font-bold text-pine-900">
            C
          </span>
          <span className="font-display text-base font-semibold text-white">Collab Todo</span>
        </div>

        <div className="max-w-md">
          <h2 className="font-display text-3xl font-semibold leading-tight text-white">
            Every task, every team, in one place.
          </h2>
          <p className="mt-4 text-pine-100">
            Organizations and roles keep work private to the people who need it. Reminders,
            comments and live updates keep everyone moving without another status meeting.
          </p>

          <ul className="mt-8 space-y-2.5 text-sm text-pine-200">
            {[
              'Role-based access enforced on the server',
              'Real-time updates over WebSockets',
              'Scheduled reminders backed by a job queue',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-300" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="text-2xs text-pine-400">A full-stack demonstration project.</p>
      </div>

      <div className="flex min-h-screen items-center justify-center px-5 py-10 lg:min-h-0">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex items-center gap-2 lg:hidden">
            <span className="flex h-8 w-8 items-center justify-center rounded bg-pine-600 font-display text-base font-bold text-white">
              C
            </span>
            <span className="font-display text-base font-semibold text-ink">Collab Todo</span>
          </div>

          <h1 className="font-display text-2xl font-semibold text-ink">{title}</h1>
          <p className="mb-6 mt-1 text-sm text-ink-muted">{subtitle}</p>

          {children}

          {footer && <p className="mt-6 text-center text-sm text-ink-muted">{footer}</p>}
        </div>
      </div>
    </div>
  );
}

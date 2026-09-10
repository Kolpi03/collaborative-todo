import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn, humanize } from '@/lib/utils';
import type { OrgRole, TaskPriority, TaskStatus } from '@/types';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-2xs font-medium',
  {
    variants: {
      tone: {
        neutral: 'border-line bg-paper text-ink-muted',
        pine: 'border-pine-200 bg-pine-50 text-pine-700',
        blue: 'border-sky-200 bg-sky-50 text-sky-700',
        violet: 'border-violet-200 bg-violet-50 text-violet-700',
        gold: 'border-gold-200 bg-gold-50 text-gold-500',
        danger: 'border-danger-100 bg-danger-50 text-danger-500',
        solidDanger: 'border-danger-500 bg-danger-500 text-white',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

export function Badge({
  className,
  tone,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

/** Status colours follow the workflow: grey to blue to violet to green. */
const STATUS_TONE: Record<TaskStatus, VariantProps<typeof badgeVariants>['tone']> = {
  TODO: 'neutral',
  IN_PROGRESS: 'blue',
  IN_REVIEW: 'violet',
  COMPLETED: 'pine',
  CANCELLED: 'neutral',
};

export function StatusBadge({ status, className }: { status: TaskStatus; className?: string }) {
  return (
    <Badge
      tone={STATUS_TONE[status]}
      className={cn(status === 'CANCELLED' && 'line-through opacity-70', className)}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {humanize(status)}
    </Badge>
  );
}

/**
 * Priority escalates visually rather than using four unrelated colours: low is
 * nearly invisible, urgent is a filled block you cannot miss.
 */
const PRIORITY_TONE: Record<TaskPriority, VariantProps<typeof badgeVariants>['tone']> = {
  LOW: 'neutral',
  MEDIUM: 'neutral',
  HIGH: 'gold',
  URGENT: 'solidDanger',
};

export function PriorityBadge({ priority, className }: { priority: TaskPriority; className?: string }) {
  return (
    <Badge
      tone={PRIORITY_TONE[priority]}
      className={cn(priority === 'LOW' && 'opacity-70', className)}
      title={`${humanize(priority)} priority`}
    >
      {humanize(priority)}
    </Badge>
  );
}

const ROLE_TONE: Record<OrgRole, VariantProps<typeof badgeVariants>['tone']> = {
  OWNER: 'pine',
  ADMIN: 'blue',
  MEMBER: 'neutral',
  VIEWER: 'neutral',
};

export function RoleBadge({ role, className }: { role: OrgRole; className?: string }) {
  return (
    <Badge tone={ROLE_TONE[role]} className={className}>
      {humanize(role)}
    </Badge>
  );
}

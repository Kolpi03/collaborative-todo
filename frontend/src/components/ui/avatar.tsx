import * as React from 'react';
import { cn, initials } from '@/lib/utils';
import type { User } from '@/types';

const SIZES = {
  xs: 'h-6 w-6 text-2xs',
  sm: 'h-7 w-7 text-2xs',
  md: 'h-9 w-9 text-xs',
  lg: 'h-12 w-12 text-sm',
} as const;

/**
 * Initials on the user's stored colour. Avoids an image request per member and
 * still gives each person a recognisable, stable identity.
 */
export function UserAvatar({
  user,
  size = 'md',
  className,
}: {
  user: Pick<User, 'name' | 'avatarColor'> | null | undefined;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  if (!user) {
    return (
      <span
        className={cn(
          'inline-flex items-center justify-center rounded-full border border-dashed border-line bg-paper text-ink-faint',
          SIZES[size],
          className,
        )}
        aria-label="Unassigned"
      >
        ?
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white',
        SIZES[size],
        className,
      )}
      style={{ backgroundColor: user.avatarColor }}
      title={user.name}
      aria-label={user.name}
    >
      {initials(user.name)}
    </span>
  );
}

export function AvatarStack({ users, max = 4 }: { users: User[]; max?: number }) {
  const shown = users.slice(0, max);
  const overflow = users.length - shown.length;

  return (
    <div className="flex items-center -space-x-2">
      {shown.map((user) => (
        <UserAvatar key={user.id} user={user} size="sm" className="ring-2 ring-white" />
      ))}
      {overflow > 0 && (
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-paper text-2xs font-medium text-ink-muted ring-2 ring-white">
          +{overflow}
        </span>
      )}
    </div>
  );
}

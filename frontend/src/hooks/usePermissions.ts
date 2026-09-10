import type { OrgRole } from '@/types';

export type Permission =
  | 'org:update'
  | 'org:delete'
  | 'member:invite'
  | 'member:remove'
  | 'member:change-role'
  | 'team:create'
  | 'team:update'
  | 'team:delete'
  | 'team:manage-members'
  | 'task:create'
  | 'task:update'
  | 'task:delete'
  | 'task:assign'
  | 'comment:create'
  | 'comment:moderate'
  | 'attachment:upload'
  | 'reminder:create';

/**
 * Mirrors the server's permission matrix so the UI can hide actions a role
 * cannot perform.
 *
 * This is presentation only. The backend re-checks every one of these on the
 * request itself, so a user who edits their local state gains nothing.
 */
const MATRIX: Record<OrgRole, Permission[]> = {
  VIEWER: [],
  MEMBER: ['task:create', 'task:update', 'comment:create', 'attachment:upload', 'reminder:create'],
  ADMIN: [
    'org:update',
    'member:invite',
    'member:remove',
    'member:change-role',
    'team:create',
    'team:update',
    'team:delete',
    'team:manage-members',
    'task:create',
    'task:update',
    'task:delete',
    'task:assign',
    'comment:create',
    'comment:moderate',
    'attachment:upload',
    'reminder:create',
  ],
  OWNER: [
    'org:update',
    'org:delete',
    'member:invite',
    'member:remove',
    'member:change-role',
    'team:create',
    'team:update',
    'team:delete',
    'team:manage-members',
    'task:create',
    'task:update',
    'task:delete',
    'task:assign',
    'comment:create',
    'comment:moderate',
    'attachment:upload',
    'reminder:create',
  ],
};

export function can(role: OrgRole | undefined, permission: Permission): boolean {
  if (!role) return false;
  return MATRIX[role].includes(permission);
}

/** MEMBERs may only edit tasks they created or were assigned. */
export function canEditTask(
  role: OrgRole | undefined,
  task: { creator: { id: string }; assignee: { id: string } | null },
  userId: string | undefined,
): boolean {
  if (!role || !userId) return false;
  if (role === 'OWNER' || role === 'ADMIN') return true;
  if (role === 'VIEWER') return false;
  return task.creator.id === userId || task.assignee?.id === userId;
}

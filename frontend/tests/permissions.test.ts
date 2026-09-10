import { describe, expect, it } from 'vitest';
import { can, canEditTask } from '@/hooks/usePermissions';

describe('can', () => {
  it('gives the owner every permission it is asked about', () => {
    expect(can('OWNER', 'org:delete')).toBe(true);
    expect(can('OWNER', 'task:create')).toBe(true);
  });

  it('stops an admin deleting the organization', () => {
    expect(can('ADMIN', 'org:delete')).toBe(false);
    expect(can('ADMIN', 'member:invite')).toBe(true);
  });

  it('limits a member to their own work', () => {
    expect(can('MEMBER', 'task:create')).toBe(true);
    expect(can('MEMBER', 'comment:create')).toBe(true);
    expect(can('MEMBER', 'member:invite')).toBe(false);
    expect(can('MEMBER', 'team:create')).toBe(false);
  });

  it('gives a viewer nothing that writes', () => {
    expect(can('VIEWER', 'task:create')).toBe(false);
    expect(can('VIEWER', 'comment:create')).toBe(false);
    expect(can('VIEWER', 'attachment:upload')).toBe(false);
  });

  it('treats a missing role as no access', () => {
    expect(can(undefined, 'task:create')).toBe(false);
  });
});

describe('canEditTask', () => {
  const task = { creator: { id: 'creator-1' }, assignee: { id: 'assignee-1' } };

  it('lets admins and owners edit anything', () => {
    expect(canEditTask('OWNER', task, 'someone-else')).toBe(true);
    expect(canEditTask('ADMIN', task, 'someone-else')).toBe(true);
  });

  it('lets a member edit their own or assigned task', () => {
    expect(canEditTask('MEMBER', task, 'creator-1')).toBe(true);
    expect(canEditTask('MEMBER', task, 'assignee-1')).toBe(true);
  });

  it('stops a member editing an unrelated task', () => {
    expect(canEditTask('MEMBER', task, 'stranger')).toBe(false);
  });

  it('never lets a viewer edit', () => {
    expect(canEditTask('VIEWER', task, 'creator-1')).toBe(false);
  });
});

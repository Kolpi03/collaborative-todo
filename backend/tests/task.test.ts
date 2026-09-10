import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/lib/prisma';
import { app, auth, resetDatabase, seedOrgWithRoles } from './helpers';

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

describe('Tasks', () => {
  beforeEach(resetDatabase);
  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('creation', () => {
    it('creates a task with defaults', async () => {
      const { organizationId, member } = await seedOrgWithRoles();

      const response = await request(app)
        .post(`/api/organizations/${organizationId}/tasks`)
        .set(...auth(member.accessToken))
        .send({ title: 'Write the migration guide' })
        .expect(201);

      expect(response.body.data.status).toBe('TODO');
      expect(response.body.data.priority).toBe('MEDIUM');
      expect(response.body.data.creator.id).toBe(member.id);
    });

    it('rejects a title shorter than three characters', async () => {
      const { organizationId, member } = await seedOrgWithRoles();
      await request(app)
        .post(`/api/organizations/${organizationId}/tasks`)
        .set(...auth(member.accessToken))
        .send({ title: 'ab' })
        .expect(422);
    });

    it('rejects an invalid status', async () => {
      const { organizationId, member } = await seedOrgWithRoles();
      await request(app)
        .post(`/api/organizations/${organizationId}/tasks`)
        .set(...auth(member.accessToken))
        .send({ title: 'A perfectly fine title', status: 'NOT_A_STATUS' })
        .expect(422);
    });

    it('forbids a VIEWER from creating tasks', async () => {
      const { organizationId, viewer } = await seedOrgWithRoles();
      await request(app)
        .post(`/api/organizations/${organizationId}/tasks`)
        .set(...auth(viewer.accessToken))
        .send({ title: 'Viewers should not get here' })
        .expect(403);
    });
  });

  describe('assignment', () => {
    it('assigns to an organization member and notifies them', async () => {
      const { organizationId, admin, member } = await seedOrgWithRoles();

      await request(app)
        .post(`/api/organizations/${organizationId}/tasks`)
        .set(...auth(admin.accessToken))
        .send({ title: 'Something for Mia', assigneeId: member.id })
        .expect(201);

      const notifications = await prisma.notification.findMany({ where: { userId: member.id } });
      expect(notifications.some((n) => n.type === 'TASK_ASSIGNED')).toBe(true);
    });

    it('refuses to assign to somebody outside the organization', async () => {
      const { organizationId, admin, outsider } = await seedOrgWithRoles();

      const response = await request(app)
        .post(`/api/organizations/${organizationId}/tasks`)
        .set(...auth(admin.accessToken))
        .send({ title: 'Cannot go to an outsider', assigneeId: outsider.id })
        .expect(400);

      expect(response.body.message).toMatch(/member of this organization/i);
    });

    it('refuses to assign to somebody outside the chosen team', async () => {
      const { organizationId, owner, member } = await seedOrgWithRoles();
      const team = await request(app)
        .post(`/api/organizations/${organizationId}/teams`)
        .set(...auth(owner.accessToken))
        .send({ name: 'Platform' })
        .expect(201);

      await request(app)
        .post(`/api/organizations/${organizationId}/tasks`)
        .set(...auth(owner.accessToken))
        .send({ title: 'Team scoped work', teamId: team.body.data.id, assigneeId: member.id })
        .expect(400);
    });
  });

  describe('updating', () => {
    it('sets completedAt when the status becomes COMPLETED', async () => {
      const { organizationId, admin } = await seedOrgWithRoles();
      const task = await request(app)
        .post(`/api/organizations/${organizationId}/tasks`)
        .set(...auth(admin.accessToken))
        .send({ title: 'A task to finish' })
        .expect(201);

      const done = await request(app)
        .patch(`/api/tasks/${task.body.data.id}`)
        .set(...auth(admin.accessToken))
        .send({ status: 'COMPLETED' })
        .expect(200);

      expect(done.body.data.completedAt).not.toBeNull();
    });

    it('clears completedAt when the task is reopened', async () => {
      const { organizationId, admin } = await seedOrgWithRoles();
      const task = await request(app)
        .post(`/api/organizations/${organizationId}/tasks`)
        .set(...auth(admin.accessToken))
        .send({ title: 'A task to reopen', status: 'COMPLETED' })
        .expect(201);

      const reopened = await request(app)
        .patch(`/api/tasks/${task.body.data.id}`)
        .set(...auth(admin.accessToken))
        .send({ status: 'IN_PROGRESS' })
        .expect(200);

      expect(reopened.body.data.completedAt).toBeNull();
    });

    it('forbids a VIEWER from updating a task', async () => {
      const { organizationId, admin, viewer } = await seedOrgWithRoles();
      const task = await request(app)
        .post(`/api/organizations/${organizationId}/tasks`)
        .set(...auth(admin.accessToken))
        .send({ title: 'Read only for viewers' })
        .expect(201);

      await request(app)
        .patch(`/api/tasks/${task.body.data.id}`)
        .set(...auth(viewer.accessToken))
        .send({ title: 'A title a viewer should not set' })
        .expect(403);
    });

    it('forbids a MEMBER from editing a task they neither created nor own', async () => {
      const { organizationId, admin, member } = await seedOrgWithRoles();
      const task = await request(app)
        .post(`/api/organizations/${organizationId}/tasks`)
        .set(...auth(admin.accessToken))
        .send({ title: 'Belongs to somebody else' })
        .expect(201);

      await request(app)
        .patch(`/api/tasks/${task.body.data.id}`)
        .set(...auth(member.accessToken))
        .send({ status: 'COMPLETED' })
        .expect(403);
    });

    it('lets a MEMBER edit a task assigned to them', async () => {
      const { organizationId, admin, member } = await seedOrgWithRoles();
      const task = await request(app)
        .post(`/api/organizations/${organizationId}/tasks`)
        .set(...auth(admin.accessToken))
        .send({ title: 'Assigned to Mia', assigneeId: member.id })
        .expect(201);

      await request(app)
        .patch(`/api/tasks/${task.body.data.id}`)
        .set(...auth(member.accessToken))
        .send({ status: 'IN_PROGRESS' })
        .expect(200);
    });

    it('writes one activity entry per changed field', async () => {
      const { organizationId, admin } = await seedOrgWithRoles();
      const task = await request(app)
        .post(`/api/organizations/${organizationId}/tasks`)
        .set(...auth(admin.accessToken))
        .send({ title: 'Track my history' })
        .expect(201);

      await request(app)
        .patch(`/api/tasks/${task.body.data.id}`)
        .set(...auth(admin.accessToken))
        .send({ status: 'IN_PROGRESS', priority: 'URGENT' })
        .expect(200);

      const activity = await prisma.activityLog.findMany({
        where: { taskId: task.body.data.id },
        select: { action: true },
      });
      const actions = activity.map((a) => a.action);

      expect(actions).toContain('TASK_CREATED');
      expect(actions).toContain('TASK_STATUS_CHANGED');
      expect(actions).toContain('TASK_PRIORITY_CHANGED');
    });
  });

  describe('deletion', () => {
    it('lets an ADMIN delete any task', async () => {
      const { organizationId, member, admin } = await seedOrgWithRoles();
      const task = await request(app)
        .post(`/api/organizations/${organizationId}/tasks`)
        .set(...auth(member.accessToken))
        .send({ title: 'Created by a member' })
        .expect(201);

      await request(app)
        .delete(`/api/tasks/${task.body.data.id}`)
        .set(...auth(admin.accessToken))
        .expect(200);

      expect(await prisma.task.findUnique({ where: { id: task.body.data.id } })).toBeNull();
    });

    it('forbids a VIEWER from deleting a task', async () => {
      const { organizationId, admin, viewer } = await seedOrgWithRoles();
      const task = await request(app)
        .post(`/api/organizations/${organizationId}/tasks`)
        .set(...auth(admin.accessToken))
        .send({ title: 'Not for deletion' })
        .expect(201);

      await request(app)
        .delete(`/api/tasks/${task.body.data.id}`)
        .set(...auth(viewer.accessToken))
        .expect(403);
    });
  });

  describe('filtering, search and sorting', () => {
    async function seedTasks() {
      const context = await seedOrgWithRoles();
      const { organizationId, owner, member } = context;

      const create = (body: Record<string, unknown>) =>
        request(app)
          .post(`/api/organizations/${organizationId}/tasks`)
          .set(...auth(owner.accessToken))
          .send(body)
          .expect(201);

      await create({ title: 'Urgent database migration', priority: 'URGENT', status: 'TODO', dueDate: inDays(1) });
      await create({ title: 'High priority API work', priority: 'HIGH', status: 'IN_PROGRESS', assigneeId: member.id });
      await create({ title: 'Low priority cleanup', priority: 'LOW', status: 'TODO', dueDate: inDays(20) });
      await create({ title: 'Finished paperwork', priority: 'MEDIUM', status: 'COMPLETED' });
      await create({ title: 'An overdue report', priority: 'HIGH', status: 'TODO', dueDate: inDays(-3) });

      return context;
    }

    it('filters by a single status', async () => {
      const { organizationId, owner } = await seedTasks();
      const response = await request(app)
        .get(`/api/organizations/${organizationId}/tasks?status=COMPLETED`)
        .set(...auth(owner.accessToken))
        .expect(200);

      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].title).toBe('Finished paperwork');
    });

    it('filters by several statuses at once', async () => {
      const { organizationId, owner } = await seedTasks();
      const response = await request(app)
        .get(`/api/organizations/${organizationId}/tasks?status=TODO,IN_PROGRESS`)
        .set(...auth(owner.accessToken))
        .expect(200);

      expect(response.body.data).toHaveLength(4);
    });

    it('filters by priority', async () => {
      const { organizationId, owner } = await seedTasks();
      const response = await request(app)
        .get(`/api/organizations/${organizationId}/tasks?priority=HIGH,URGENT`)
        .set(...auth(owner.accessToken))
        .expect(200);

      expect(response.body.data).toHaveLength(3);
    });

    it('filters by assignee', async () => {
      const { organizationId, owner, member } = await seedTasks();
      const response = await request(app)
        .get(`/api/organizations/${organizationId}/tasks?assigneeId=${member.id}`)
        .set(...auth(owner.accessToken))
        .expect(200);

      expect(response.body.data).toHaveLength(1);
    });

    it('filters unassigned tasks with the "unassigned" sentinel', async () => {
      const { organizationId, owner } = await seedTasks();
      const response = await request(app)
        .get(`/api/organizations/${organizationId}/tasks?assigneeId=unassigned`)
        .set(...auth(owner.accessToken))
        .expect(200);

      expect(response.body.data).toHaveLength(4);
    });

    it('searches the title case-insensitively', async () => {
      const { organizationId, owner } = await seedTasks();
      const response = await request(app)
        .get(`/api/organizations/${organizationId}/tasks?search=MIGRATION`)
        .set(...auth(owner.accessToken))
        .expect(200);

      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].title).toBe('Urgent database migration');
    });

    it('returns only open, past-due tasks for overdue=true', async () => {
      const { organizationId, owner } = await seedTasks();
      const response = await request(app)
        .get(`/api/organizations/${organizationId}/tasks?overdue=true`)
        .set(...auth(owner.accessToken))
        .expect(200);

      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].title).toBe('An overdue report');
    });

    it('sorts by priority with URGENT first', async () => {
      const { organizationId, owner } = await seedTasks();
      const response = await request(app)
        .get(`/api/organizations/${organizationId}/tasks?sortBy=priority&sortOrder=desc`)
        .set(...auth(owner.accessToken))
        .expect(200);

      expect(response.body.data[0].priority).toBe('URGENT');
    });

    it('sorts by due date with undated tasks last', async () => {
      const { organizationId, owner } = await seedTasks();
      const response = await request(app)
        .get(`/api/organizations/${organizationId}/tasks?sortBy=dueDate&sortOrder=asc`)
        .set(...auth(owner.accessToken))
        .expect(200);

      const dueDates = response.body.data.map((t: { dueDate: string | null }) => t.dueDate);
      expect(dueDates[0]).not.toBeNull();
      expect(dueDates[dueDates.length - 1]).toBeNull();
    });

    it('paginates and reports accurate metadata', async () => {
      const { organizationId, owner } = await seedTasks();
      const response = await request(app)
        .get(`/api/organizations/${organizationId}/tasks?limit=2&page=2`)
        .set(...auth(owner.accessToken))
        .expect(200);

      expect(response.body.data).toHaveLength(2);
      expect(response.body.meta).toMatchObject({
        page: 2,
        limit: 2,
        total: 5,
        totalPages: 3,
        hasNextPage: true,
        hasPreviousPage: true,
      });
    });

    it('combines filters with search', async () => {
      const { organizationId, owner } = await seedTasks();
      const response = await request(app)
        .get(`/api/organizations/${organizationId}/tasks?status=TODO&priority=HIGH&search=report`)
        .set(...auth(owner.accessToken))
        .expect(200);

      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].title).toBe('An overdue report');
    });

    it('rejects an invalid sort field', async () => {
      const { organizationId, owner } = await seedTasks();
      await request(app)
        .get(`/api/organizations/${organizationId}/tasks?sortBy=passwordHash`)
        .set(...auth(owner.accessToken))
        .expect(422);
    });
  });
});

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { OrgRole } from '../src/generated/prisma/enums';
import { prisma } from '../src/lib/prisma';
import {
  addMember,
  app,
  auth,
  createOrganization,
  createUser,
  resetDatabase,
  seedOrgWithRoles,
} from './helpers';

describe('Organizations and role-based access control', () => {
  beforeEach(resetDatabase);
  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('creating and listing', () => {
    it('makes the creator the OWNER', async () => {
      const user = await createUser('owner@test.local');
      const response = await request(app)
        .post('/api/organizations')
        .set(...auth(user.accessToken))
        .send({ name: 'Northwind Labs', description: 'A demo workspace' })
        .expect(201);

      expect(response.body.data.name).toBe('Northwind Labs');
      expect(response.body.data.role).toBe(OrgRole.OWNER);

      const membership = await prisma.organizationMember.findFirst({
        where: { organizationId: response.body.data.id, userId: user.id },
      });
      expect(membership?.role).toBe(OrgRole.OWNER);
    });

    it('only lists organizations the caller belongs to', async () => {
      const owner = await createUser('owner@test.local');
      const outsider = await createUser('outsider@test.local');
      await createOrganization(owner.accessToken, 'Private Workspace');

      const response = await request(app)
        .get('/api/organizations')
        .set(...auth(outsider.accessToken))
        .expect(200);

      expect(response.body.data).toHaveLength(0);
    });

    it('rejects a name shorter than two characters', async () => {
      const user = await createUser('owner@test.local');
      await request(app)
        .post('/api/organizations')
        .set(...auth(user.accessToken))
        .send({ name: 'x' })
        .expect(422);
    });
  });

  describe('membership isolation', () => {
    it('hides an organization from a non-member with 404, not 403', async () => {
      const { organizationId, outsider } = await seedOrgWithRoles();

      // 404 rather than 403 so the API does not confirm the id exists.
      await request(app)
        .get(`/api/organizations/${organizationId}`)
        .set(...auth(outsider.accessToken))
        .expect(404);
    });

    it('blocks a non-member from reading tasks', async () => {
      const { organizationId, outsider } = await seedOrgWithRoles();
      await request(app)
        .get(`/api/organizations/${organizationId}/tasks`)
        .set(...auth(outsider.accessToken))
        .expect(404);
    });

    it('lets every role read the organization', async () => {
      const { organizationId, owner, admin, member, viewer } = await seedOrgWithRoles();

      for (const user of [owner, admin, member, viewer]) {
        await request(app)
          .get(`/api/organizations/${organizationId}`)
          .set(...auth(user.accessToken))
          .expect(200);
      }
    });
  });

  describe('permission matrix', () => {
    it('allows only OWNER and ADMIN to update the organization', async () => {
      const { organizationId, owner, admin, member, viewer } = await seedOrgWithRoles();
      const update = (token: string) =>
        request(app)
          .patch(`/api/organizations/${organizationId}`)
          .set(...auth(token))
          .send({ description: 'Updated' });

      await update(owner.accessToken).expect(200);
      await update(admin.accessToken).expect(200);
      await update(member.accessToken).expect(403);
      await update(viewer.accessToken).expect(403);
    });

    it('allows only the OWNER to delete the organization', async () => {
      const { organizationId, owner, admin, member, viewer } = await seedOrgWithRoles();
      const remove = (token: string) =>
        request(app)
          .delete(`/api/organizations/${organizationId}`)
          .set(...auth(token));

      await remove(viewer.accessToken).expect(403);
      await remove(member.accessToken).expect(403);
      await remove(admin.accessToken).expect(403);
      await remove(owner.accessToken).expect(200);

      expect(await prisma.organization.findUnique({ where: { id: organizationId } })).toBeNull();
    });

    it('allows only OWNER and ADMIN to invite members', async () => {
      const { organizationId, admin, member, viewer } = await seedOrgWithRoles();
      const invite = (token: string, email: string) =>
        request(app)
          .post(`/api/organizations/${organizationId}/members/invite`)
          .set(...auth(token))
          .send({ email, role: OrgRole.MEMBER });

      await invite(viewer.accessToken, 'a@test.local').expect(403);
      await invite(member.accessToken, 'b@test.local').expect(403);
      await invite(admin.accessToken, 'c@test.local').expect(201);
    });
  });

  describe('member management', () => {
    it('adds a registered user to the organization immediately', async () => {
      const { organizationId, owner } = await seedOrgWithRoles();
      const newcomer = await createUser('newcomer@test.local', 'New Comer');

      const response = await request(app)
        .post(`/api/organizations/${organizationId}/members/invite`)
        .set(...auth(owner.accessToken))
        .send({ email: 'newcomer@test.local', role: OrgRole.MEMBER })
        .expect(201);

      expect(response.body.data.type).toBe('member');

      const membership = await prisma.organizationMember.findFirst({
        where: { organizationId, userId: newcomer.id },
      });
      expect(membership?.role).toBe(OrgRole.MEMBER);
    });

    it('creates a pending invitation for an unregistered email', async () => {
      const { organizationId, owner } = await seedOrgWithRoles();

      const response = await request(app)
        .post(`/api/organizations/${organizationId}/members/invite`)
        .set(...auth(owner.accessToken))
        .send({ email: 'stranger@test.local', role: OrgRole.VIEWER })
        .expect(201);

      expect(response.body.data.type).toBe('invitation');
      expect(response.body.data.invitation.status).toBe('PENDING');
    });

    it('rejects inviting somebody who is already a member', async () => {
      const { organizationId, owner } = await seedOrgWithRoles();
      await request(app)
        .post(`/api/organizations/${organizationId}/members/invite`)
        .set(...auth(owner.accessToken))
        .send({ email: 'member@test.local' })
        .expect(409);
    });

    it('notifies a user when they are added', async () => {
      const { organizationId, owner } = await seedOrgWithRoles();
      const newcomer = await createUser('newcomer@test.local');

      await request(app)
        .post(`/api/organizations/${organizationId}/members/invite`)
        .set(...auth(owner.accessToken))
        .send({ email: 'newcomer@test.local' })
        .expect(201);

      const notifications = await prisma.notification.findMany({ where: { userId: newcomer.id } });
      expect(notifications).toHaveLength(1);
      expect(notifications[0].type).toBe('MEMBER_ADDED');
    });

    it('changes a member role', async () => {
      const { organizationId, owner, memberIds } = await seedOrgWithRoles();

      const response = await request(app)
        .patch(`/api/organizations/${organizationId}/members/${memberIds.member}`)
        .set(...auth(owner.accessToken))
        .send({ role: OrgRole.ADMIN })
        .expect(200);

      expect(response.body.data.role).toBe(OrgRole.ADMIN);
    });

    it('refuses to grant a role at or above the actor\'s own', async () => {
      const { organizationId, admin, memberIds } = await seedOrgWithRoles();

      // An ADMIN promoting somebody to ADMIN would let them escalate sideways.
      await request(app)
        .patch(`/api/organizations/${organizationId}/members/${memberIds.member}`)
        .set(...auth(admin.accessToken))
        .send({ role: OrgRole.ADMIN })
        .expect(403);
    });

    it('refuses to modify the OWNER membership', async () => {
      const { organizationId, owner, admin } = await seedOrgWithRoles();
      const ownerMembership = await prisma.organizationMember.findFirst({
        where: { organizationId, userId: owner.id },
      });

      await request(app)
        .patch(`/api/organizations/${organizationId}/members/${ownerMembership!.id}`)
        .set(...auth(admin.accessToken))
        .send({ role: OrgRole.VIEWER })
        .expect(403);
    });

    it('removes a member and their team memberships', async () => {
      const { organizationId, owner, member, memberIds } = await seedOrgWithRoles();

      const team = await request(app)
        .post(`/api/organizations/${organizationId}/teams`)
        .set(...auth(owner.accessToken))
        .send({ name: 'Platform', memberIds: [member.id] })
        .expect(201);

      await request(app)
        .delete(`/api/organizations/${organizationId}/members/${memberIds.member}`)
        .set(...auth(owner.accessToken))
        .expect(200);

      const teamMemberships = await prisma.teamMember.findMany({
        where: { teamId: team.body.data.id, userId: member.id },
      });
      expect(teamMemberships).toHaveLength(0);
    });

    it('refuses to remove the OWNER', async () => {
      const { organizationId, owner } = await seedOrgWithRoles();
      const ownerMembership = await prisma.organizationMember.findFirst({
        where: { organizationId, userId: owner.id },
      });

      await request(app)
        .delete(`/api/organizations/${organizationId}/members/${ownerMembership!.id}`)
        .set(...auth(owner.accessToken))
        .expect(403);
    });
  });

  describe('dashboard', () => {
    it('reports task statistics for the organization', async () => {
      const { organizationId, owner } = await seedOrgWithRoles();

      await request(app)
        .post(`/api/organizations/${organizationId}/tasks`)
        .set(...auth(owner.accessToken))
        .send({ title: 'An open task', status: 'TODO' })
        .expect(201);
      await request(app)
        .post(`/api/organizations/${organizationId}/tasks`)
        .set(...auth(owner.accessToken))
        .send({ title: 'A finished task', status: 'COMPLETED' })
        .expect(201);

      const response = await request(app)
        .get(`/api/organizations/${organizationId}/dashboard`)
        .set(...auth(owner.accessToken))
        .expect(200);

      expect(response.body.data.stats.total).toBe(2);
      expect(response.body.data.stats.todo).toBe(1);
      expect(response.body.data.stats.completed).toBe(1);
      expect(response.body.data.stats.completionRate).toBe(50);
    });

    it('counts an overdue task', async () => {
      const { organizationId, owner } = await seedOrgWithRoles();
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

      await request(app)
        .post(`/api/organizations/${organizationId}/tasks`)
        .set(...auth(owner.accessToken))
        .send({ title: 'A late task', dueDate: yesterday })
        .expect(201);

      const response = await request(app)
        .get(`/api/organizations/${organizationId}/dashboard`)
        .set(...auth(owner.accessToken))
        .expect(200);

      expect(response.body.data.stats.overdue).toBe(1);
    });
  });
});

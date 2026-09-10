import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/lib/prisma';
import { app, auth, resetDatabase, seedOrgWithRoles } from './helpers';

describe('Teams', () => {
  beforeEach(resetDatabase);
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('creates a team inside the organization', async () => {
    const { organizationId, owner } = await seedOrgWithRoles();

    const response = await request(app)
      .post(`/api/organizations/${organizationId}/teams`)
      .set(...auth(owner.accessToken))
      .send({ name: 'Platform', description: 'API and infrastructure' })
      .expect(201);

    expect(response.body.data.name).toBe('Platform');
    expect(response.body.data.organizationId).toBe(organizationId);
  });

  it('creates a team with initial members', async () => {
    const { organizationId, owner, member, admin } = await seedOrgWithRoles();

    const response = await request(app)
      .post(`/api/organizations/${organizationId}/teams`)
      .set(...auth(owner.accessToken))
      .send({ name: 'Platform', memberIds: [member.id, admin.id] })
      .expect(201);

    expect(response.body.data.members).toHaveLength(2);
  });

  it('refuses to add somebody who is not in the organization', async () => {
    const { organizationId, owner, outsider } = await seedOrgWithRoles();

    // Team membership must be a subset of organization membership, otherwise a
    // team would grant visibility into tasks the person has no rights to.
    const response = await request(app)
      .post(`/api/organizations/${organizationId}/teams`)
      .set(...auth(owner.accessToken))
      .send({ name: 'Platform', memberIds: [outsider.id] })
      .expect(400);

    expect(response.body.message).toMatch(/must belong to the organization/i);
  });

  it('allows only OWNER and ADMIN to create teams', async () => {
    const { organizationId, admin, member, viewer } = await seedOrgWithRoles();
    const create = (token: string, name: string) =>
      request(app)
        .post(`/api/organizations/${organizationId}/teams`)
        .set(...auth(token))
        .send({ name });

    await create(viewer.accessToken, 'Viewer Team').expect(403);
    await create(member.accessToken, 'Member Team').expect(403);
    await create(admin.accessToken, 'Admin Team').expect(201);
  });

  it('rejects a duplicate team name in the same organization', async () => {
    const { organizationId, owner } = await seedOrgWithRoles();
    const create = () =>
      request(app)
        .post(`/api/organizations/${organizationId}/teams`)
        .set(...auth(owner.accessToken))
        .send({ name: 'Platform' });

    await create().expect(201);
    await create().expect(409);
  });

  it('adds and removes a team member', async () => {
    const { organizationId, owner, member } = await seedOrgWithRoles();
    const team = await request(app)
      .post(`/api/organizations/${organizationId}/teams`)
      .set(...auth(owner.accessToken))
      .send({ name: 'Platform' })
      .expect(201);

    const teamId = team.body.data.id;

    const added = await request(app)
      .post(`/api/teams/${teamId}/members`)
      .set(...auth(owner.accessToken))
      .send({ userId: member.id })
      .expect(201);
    expect(added.body.data.members).toHaveLength(1);

    const removed = await request(app)
      .delete(`/api/teams/${teamId}/members/${member.id}`)
      .set(...auth(owner.accessToken))
      .expect(200);
    expect(removed.body.data.members).toHaveLength(0);
  });

  it('hides a team from a non-member of its organization', async () => {
    const { organizationId, owner, outsider } = await seedOrgWithRoles();
    const team = await request(app)
      .post(`/api/organizations/${organizationId}/teams`)
      .set(...auth(owner.accessToken))
      .send({ name: 'Platform' })
      .expect(201);

    await request(app)
      .get(`/api/teams/${team.body.data.id}`)
      .set(...auth(outsider.accessToken))
      .expect(404);
  });

  it('keeps tasks when their team is deleted', async () => {
    const { organizationId, owner } = await seedOrgWithRoles();
    const team = await request(app)
      .post(`/api/organizations/${organizationId}/teams`)
      .set(...auth(owner.accessToken))
      .send({ name: 'Platform' })
      .expect(201);

    const task = await request(app)
      .post(`/api/organizations/${organizationId}/tasks`)
      .set(...auth(owner.accessToken))
      .send({ title: 'Work that outlives its team', teamId: team.body.data.id })
      .expect(201);

    await request(app)
      .delete(`/api/teams/${team.body.data.id}`)
      .set(...auth(owner.accessToken))
      .expect(200);

    // `onDelete: SetNull` keeps the task and simply clears its team.
    const survivor = await prisma.task.findUnique({ where: { id: task.body.data.id } });
    expect(survivor).not.toBeNull();
    expect(survivor?.teamId).toBeNull();
  });

  it('lists the tasks belonging to a team', async () => {
    const { organizationId, owner } = await seedOrgWithRoles();
    const team = await request(app)
      .post(`/api/organizations/${organizationId}/teams`)
      .set(...auth(owner.accessToken))
      .send({ name: 'Platform' })
      .expect(201);

    await request(app)
      .post(`/api/organizations/${organizationId}/tasks`)
      .set(...auth(owner.accessToken))
      .send({ title: 'A team task', teamId: team.body.data.id })
      .expect(201);
    await request(app)
      .post(`/api/organizations/${organizationId}/tasks`)
      .set(...auth(owner.accessToken))
      .send({ title: 'An unrelated task' })
      .expect(201);

    const response = await request(app)
      .get(`/api/teams/${team.body.data.id}/tasks`)
      .set(...auth(owner.accessToken))
      .expect(200);

    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].title).toBe('A team task');
  });
});

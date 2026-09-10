import type { Express } from 'express';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { OrgRole } from '../src/generated/prisma/enums';

export const app: Express = createApp();

export const TEST_PASSWORD = 'Password123!';

/**
 * Wipes every table between tests. Order does not matter because the truncate is
 * `CASCADE`, and `RESTART IDENTITY` keeps sequences predictable.
 */
export async function resetDatabase(): Promise<void> {
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "activity_logs", "notifications", "reminders", "attachments", "comments",
      "tasks", "team_members", "teams", "invitations", "organization_members",
      "organizations", "refresh_tokens", "users"
    RESTART IDENTITY CASCADE;
  `);
}

export interface TestUser {
  id: string;
  email: string;
  name: string;
  accessToken: string;
  refreshToken: string;
}

/** Registers a user through the public API so the password hashing path is exercised. */
export async function createUser(email: string, name = 'Test User'): Promise<TestUser> {
  const response = await request(app)
    .post('/api/auth/register')
    .send({ name, email, password: TEST_PASSWORD })
    .expect(201);

  const { user, accessToken, refreshToken } = response.body.data;
  return { id: user.id, email: user.email, name: user.name, accessToken, refreshToken };
}

export function auth(token: string): [string, string] {
  return ['Authorization', `Bearer ${token}`];
}

export async function createOrganization(token: string, name = 'Test Org'): Promise<string> {
  const response = await request(app)
    .post('/api/organizations')
    .set(...auth(token))
    .send({ name })
    .expect(201);
  return response.body.data.id;
}

/** Adds an existing user to an organization directly, bypassing the invite flow. */
export async function addMember(
  organizationId: string,
  userId: string,
  role: OrgRole,
): Promise<string> {
  const member = await prisma.organizationMember.create({
    data: { organizationId, userId, role },
    select: { id: true },
  });
  return member.id;
}

export async function createTask(
  token: string,
  organizationId: string,
  body: Record<string, unknown> = {},
): Promise<Record<string, never> & { id: string; [key: string]: unknown }> {
  const response = await request(app)
    .post(`/api/organizations/${organizationId}/tasks`)
    .set(...auth(token))
    .send({ title: 'A task that needs doing', ...body })
    .expect(201);
  return response.body.data;
}

/**
 * Builds a fully populated organization: an owner plus one member per role.
 * Most authorization tests start from this fixture.
 */
export async function seedOrgWithRoles() {
  const owner = await createUser('owner@test.local', 'Olive Owner');
  const admin = await createUser('admin@test.local', 'Adam Admin');
  const member = await createUser('member@test.local', 'Mia Member');
  const viewer = await createUser('viewer@test.local', 'Vic Viewer');
  const outsider = await createUser('outsider@test.local', 'Otto Outsider');

  const organizationId = await createOrganization(owner.accessToken, 'Northwind Test');

  const adminMemberId = await addMember(organizationId, admin.id, OrgRole.ADMIN);
  const memberMemberId = await addMember(organizationId, member.id, OrgRole.MEMBER);
  const viewerMemberId = await addMember(organizationId, viewer.id, OrgRole.VIEWER);

  return {
    organizationId,
    owner,
    admin,
    member,
    viewer,
    outsider,
    memberIds: { admin: adminMemberId, member: memberMemberId, viewer: viewerMemberId },
  };
}

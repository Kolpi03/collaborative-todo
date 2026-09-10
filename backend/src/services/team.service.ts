import { ActivityAction } from '../generated/prisma/enums';
import { prisma } from '../lib/prisma';
import { ApiError } from '../utils/ApiError';
import { recordActivity } from './activity.service';
import { publicUserSelect } from './auth.service';

export const teamSelect = {
  id: true,
  organizationId: true,
  name: true,
  description: true,
  createdAt: true,
  updatedAt: true,
  members: {
    select: {
      id: true,
      joinedAt: true,
      user: { select: publicUserSelect },
    },
    orderBy: { joinedAt: 'asc' },
  },
  _count: { select: { tasks: true, members: true } },
} as const;

/**
 * Confirms every supplied user belongs to the organization. A team member who
 * is not an organization member would be able to see tasks they have no rights
 * to, so this is enforced on every write path.
 */
async function assertUsersAreOrgMembers(organizationId: string, userIds: string[]): Promise<void> {
  if (userIds.length === 0) return;

  const memberships = await prisma.organizationMember.findMany({
    where: { organizationId, userId: { in: userIds } },
    select: { userId: true },
  });

  const found = new Set(memberships.map((m) => m.userId));
  const missing = userIds.filter((id) => !found.has(id));

  if (missing.length > 0) {
    throw ApiError.badRequest('Every team member must belong to the organization first', [
      { field: 'memberIds', message: `Not organization members: ${missing.join(', ')}` },
    ]);
  }
}

export async function listTeams(organizationId: string) {
  return prisma.team.findMany({
    where: { organizationId },
    orderBy: { createdAt: 'asc' },
    select: teamSelect,
  });
}

export async function getTeam(teamId: string) {
  const team = await prisma.team.findUnique({ where: { id: teamId }, select: teamSelect });
  if (!team) {
    throw ApiError.notFound('Team not found');
  }
  return team;
}

/** Loads a team and its organization id so route guards can check membership. */
export async function getTeamOrganizationId(teamId: string): Promise<string> {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: { organizationId: true },
  });
  if (!team) {
    throw ApiError.notFound('Team not found');
  }
  return team.organizationId;
}

export async function createTeam(
  organizationId: string,
  actorId: string,
  input: { name: string; description?: string | null; memberIds?: string[] },
) {
  const memberIds = [...new Set(input.memberIds ?? [])];
  await assertUsersAreOrgMembers(organizationId, memberIds);

  const existing = await prisma.team.findUnique({
    where: { organizationId_name: { organizationId, name: input.name } },
    select: { id: true },
  });
  if (existing) {
    throw ApiError.conflict('A team with this name already exists in the organization');
  }

  const team = await prisma.team.create({
    data: {
      organizationId,
      name: input.name,
      description: input.description ?? null,
      members: { create: memberIds.map((userId) => ({ userId })) },
    },
    select: teamSelect,
  });

  await recordActivity({
    organizationId,
    userId: actorId,
    action: ActivityAction.TEAM_CREATED,
    message: `created the team "${team.name}"`,
    metadata: { teamId: team.id },
  });

  return team;
}

export async function updateTeam(
  teamId: string,
  actorId: string,
  input: { name?: string; description?: string | null },
) {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: { organizationId: true, name: true },
  });
  if (!team) {
    throw ApiError.notFound('Team not found');
  }

  if (input.name && input.name !== team.name) {
    const clash = await prisma.team.findUnique({
      where: { organizationId_name: { organizationId: team.organizationId, name: input.name } },
      select: { id: true },
    });
    if (clash) {
      throw ApiError.conflict('A team with this name already exists in the organization');
    }
  }

  const updated = await prisma.team.update({
    where: { id: teamId },
    data: input,
    select: teamSelect,
  });

  await recordActivity({
    organizationId: team.organizationId,
    userId: actorId,
    action: ActivityAction.TEAM_UPDATED,
    message: `updated the team "${updated.name}"`,
    metadata: { teamId },
  });

  return updated;
}

export async function deleteTeam(teamId: string, actorId: string): Promise<void> {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: { organizationId: true, name: true },
  });
  if (!team) {
    throw ApiError.notFound('Team not found');
  }

  // Tasks survive their team: `Task.teamId` is nulled by the schema's
  // `onDelete: SetNull` rather than cascading work items into the void.
  await prisma.team.delete({ where: { id: teamId } });

  await recordActivity({
    organizationId: team.organizationId,
    userId: actorId,
    action: ActivityAction.TEAM_DELETED,
    message: `deleted the team "${team.name}"`,
    metadata: { teamId },
  });
}

export async function addTeamMember(teamId: string, actorId: string, userId: string) {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: { organizationId: true, name: true },
  });
  if (!team) {
    throw ApiError.notFound('Team not found');
  }

  await assertUsersAreOrgMembers(team.organizationId, [userId]);

  const existing = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId } },
    select: { id: true },
  });
  if (existing) {
    throw ApiError.conflict('This person is already in the team');
  }

  await prisma.teamMember.create({ data: { teamId, userId } });

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });

  await recordActivity({
    organizationId: team.organizationId,
    userId: actorId,
    action: ActivityAction.MEMBER_ADDED,
    message: `added ${user?.name ?? 'a member'} to the team "${team.name}"`,
    metadata: { teamId, memberId: userId },
  });

  return getTeam(teamId);
}

export async function removeTeamMember(teamId: string, actorId: string, userId: string) {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: { organizationId: true, name: true },
  });
  if (!team) {
    throw ApiError.notFound('Team not found');
  }

  const membership = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId } },
    select: { id: true, user: { select: { name: true } } },
  });
  if (!membership) {
    throw ApiError.notFound('This person is not in the team');
  }

  await prisma.teamMember.delete({ where: { id: membership.id } });

  await recordActivity({
    organizationId: team.organizationId,
    userId: actorId,
    action: ActivityAction.MEMBER_REMOVED,
    message: `removed ${membership.user.name} from the team "${team.name}"`,
    metadata: { teamId, memberId: userId },
  });

  return getTeam(teamId);
}

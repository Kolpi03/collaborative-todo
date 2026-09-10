import { ActivityAction, NotificationType, OrgRole } from '../generated/prisma/enums';
import { prisma } from '../lib/prisma';
import { SOCKET_EVENTS, emitToOrganization } from '../sockets';
import { ApiError } from '../utils/ApiError';
import { uniqueSlug } from '../utils/slug';
import { randomToken } from '../utils/tokens';
import { recordActivity } from './activity.service';
import { publicUserSelect } from './auth.service';
import { createNotification } from './notification.service';
import { ROLE_RANK } from '../middleware/authorize';

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const memberSelect = {
  id: true,
  role: true,
  joinedAt: true,
  organizationId: true,
  user: { select: publicUserSelect },
} as const;

export async function createOrganization(
  ownerId: string,
  input: { name: string; description?: string | null },
) {
  // The organization and its owner membership must appear together, otherwise a
  // crash between the two writes would leave an organization nobody can open.
  const organization = await prisma.$transaction(async (tx) => {
    const created = await tx.organization.create({
      data: {
        name: input.name,
        description: input.description ?? null,
        slug: uniqueSlug(input.name),
        ownerId,
      },
    });

    await tx.organizationMember.create({
      data: { organizationId: created.id, userId: ownerId, role: OrgRole.OWNER },
    });

    return created;
  });

  return organization;
}

export async function listUserOrganizations(userId: string) {
  const memberships = await prisma.organizationMember.findMany({
    where: { userId },
    orderBy: { joinedAt: 'asc' },
    select: {
      role: true,
      joinedAt: true,
      organization: {
        include: {
          owner: { select: publicUserSelect },
          _count: { select: { members: true, teams: true, tasks: true } },
        },
      },
    },
  });

  return memberships.map((membership) => ({
    ...membership.organization,
    role: membership.role,
    joinedAt: membership.joinedAt,
    counts: {
      members: membership.organization._count.members,
      teams: membership.organization._count.teams,
      tasks: membership.organization._count.tasks,
    },
  }));
}

export async function getOrganization(organizationId: string, role: OrgRole) {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    include: {
      owner: { select: publicUserSelect },
      _count: { select: { members: true, teams: true, tasks: true } },
    },
  });

  if (!organization) {
    throw ApiError.notFound('Organization not found');
  }

  return {
    ...organization,
    role,
    counts: {
      members: organization._count.members,
      teams: organization._count.teams,
      tasks: organization._count.tasks,
    },
  };
}

export async function updateOrganization(
  organizationId: string,
  userId: string,
  input: { name?: string; description?: string | null },
) {
  const organization = await prisma.organization.update({
    where: { id: organizationId },
    data: input,
  });

  await recordActivity({
    organizationId,
    userId,
    action: ActivityAction.TEAM_UPDATED,
    message: `updated the organization settings`,
  });

  return organization;
}

export async function deleteOrganization(organizationId: string): Promise<void> {
  await prisma.organization.delete({ where: { id: organizationId } });
}

export async function listMembers(organizationId: string) {
  return prisma.organizationMember.findMany({
    where: { organizationId },
    orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
    select: memberSelect,
  });
}

export async function listPendingInvitations(organizationId: string) {
  return prisma.invitation.findMany({
    where: { organizationId, status: 'PENDING' },
    orderBy: { createdAt: 'desc' },
    include: { invitedBy: { select: publicUserSelect } },
  });
}

/**
 * Invites a member. When the email already belongs to a registered user they
 * are added straight away, which keeps the demo flow usable without a mail
 * server. Unknown emails get a pending invitation row with a token instead.
 */
export async function inviteMember(
  organizationId: string,
  invitedById: string,
  input: { email: string; role: OrgRole },
) {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { id: true, name: true },
  });

  if (!organization) {
    throw ApiError.notFound('Organization not found');
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true, name: true, email: true },
  });

  if (existingUser) {
    const alreadyMember = await prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId: existingUser.id } },
      select: { id: true },
    });

    if (alreadyMember) {
      throw ApiError.conflict('This person is already a member of the organization');
    }

    const member = await prisma.organizationMember.create({
      data: { organizationId, userId: existingUser.id, role: input.role },
      select: memberSelect,
    });

    await createNotification({
      userId: existingUser.id,
      type: NotificationType.MEMBER_ADDED,
      title: `Added to ${organization.name}`,
      message: `You were added to ${organization.name} as ${input.role.toLowerCase()}.`,
      link: `/organizations/${organizationId}`,
      entityId: organizationId,
    });

    await recordActivity({
      organizationId,
      userId: invitedById,
      action: ActivityAction.MEMBER_ADDED,
      message: `added ${existingUser.name} to the organization`,
      metadata: { memberId: existingUser.id, role: input.role },
    });

    emitToOrganization(organizationId, SOCKET_EVENTS.MEMBER_ADDED, member);

    return { type: 'member' as const, member };
  }

  const invitation = await prisma.invitation.upsert({
    where: { organizationId_email: { organizationId, email: input.email } },
    create: {
      organizationId,
      email: input.email,
      role: input.role,
      invitedById,
      token: randomToken(24),
      expiresAt: new Date(Date.now() + INVITE_TTL_MS),
    },
    update: {
      role: input.role,
      invitedById,
      status: 'PENDING',
      token: randomToken(24),
      expiresAt: new Date(Date.now() + INVITE_TTL_MS),
    },
    include: { invitedBy: { select: publicUserSelect } },
  });

  return { type: 'invitation' as const, invitation };
}

/**
 * Role changes are guarded so a member can never grant a role at or above their
 * own rank, and the owner's role can never be edited through this path.
 */
export async function updateMemberRole(
  organizationId: string,
  actor: { id: string; role: OrgRole },
  memberId: string,
  role: OrgRole,
) {
  const member = await prisma.organizationMember.findFirst({
    where: { id: memberId, organizationId },
    select: { id: true, role: true, userId: true, user: { select: { name: true } } },
  });

  if (!member) {
    throw ApiError.notFound('Member not found in this organization');
  }
  if (member.role === OrgRole.OWNER) {
    throw ApiError.forbidden('The organization owner role cannot be changed');
  }
  if (member.userId === actor.id) {
    throw ApiError.forbidden('You cannot change your own role');
  }
  if (ROLE_RANK[actor.role] <= ROLE_RANK[member.role]) {
    throw ApiError.forbidden('You cannot modify a member at or above your own role');
  }
  if (ROLE_RANK[role] >= ROLE_RANK[actor.role]) {
    throw ApiError.forbidden('You cannot grant a role at or above your own');
  }

  const updated = await prisma.organizationMember.update({
    where: { id: memberId },
    data: { role },
    select: memberSelect,
  });

  await recordActivity({
    organizationId,
    userId: actor.id,
    action: ActivityAction.MEMBER_ROLE_CHANGED,
    message: `changed ${member.user.name}'s role to ${role.toLowerCase()}`,
    metadata: { memberId: member.userId, from: member.role, to: role },
  });

  emitToOrganization(organizationId, SOCKET_EVENTS.MEMBER_ROLE_CHANGED, updated);

  return updated;
}

export async function removeMember(
  organizationId: string,
  actor: { id: string; role: OrgRole },
  memberId: string,
) {
  const member = await prisma.organizationMember.findFirst({
    where: { id: memberId, organizationId },
    select: {
      id: true,
      role: true,
      userId: true,
      user: { select: { name: true } },
      organization: { select: { name: true } },
    },
  });

  if (!member) {
    throw ApiError.notFound('Member not found in this organization');
  }
  if (member.role === OrgRole.OWNER) {
    throw ApiError.forbidden('The organization owner cannot be removed');
  }
  if (member.userId !== actor.id && ROLE_RANK[actor.role] <= ROLE_RANK[member.role]) {
    throw ApiError.forbidden('You cannot remove a member at or above your own role');
  }

  await prisma.$transaction(async (tx) => {
    // Team membership is scoped to the organization, so leaving the
    // organization must also leave every team inside it.
    await tx.teamMember.deleteMany({
      where: { userId: member.userId, team: { organizationId } },
    });
    await tx.organizationMember.delete({ where: { id: memberId } });
  });

  await createNotification({
    userId: member.userId,
    type: NotificationType.MEMBER_REMOVED,
    title: `Removed from ${member.organization.name}`,
    message: `You no longer have access to ${member.organization.name}.`,
    entityId: organizationId,
  });

  await recordActivity({
    organizationId,
    userId: actor.id,
    action: ActivityAction.MEMBER_REMOVED,
    message: `removed ${member.user.name} from the organization`,
    metadata: { memberId: member.userId },
  });

  emitToOrganization(organizationId, SOCKET_EVENTS.MEMBER_REMOVED, {
    memberId,
    userId: member.userId,
    organizationId,
  });
}

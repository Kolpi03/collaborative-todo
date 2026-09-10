import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma';
import { ApiError } from '../utils/ApiError';
import {
  issueRefreshToken,
  revokeAllRefreshTokens,
  signAccessToken,
} from './token.service';

const BCRYPT_ROUNDS = 12;

/** Palette used to give each account a stable avatar colour at sign-up. */
const AVATAR_COLORS = [
  '#0D5D56',
  '#1F6F8B',
  '#7A4E2D',
  '#4C3F91',
  '#8A2F4A',
  '#2F6B3C',
  '#B0562A',
];

export const publicUserSelect = {
  id: true,
  email: true,
  name: true,
  avatarColor: true,
  jobTitle: true,
  timezone: true,
  createdAt: true,
  updatedAt: true,
} as const;

export type PublicUser = {
  id: string;
  email: string;
  name: string;
  avatarColor: string;
  jobTitle: string | null;
  timezone: string;
  createdAt: Date;
  updatedAt: Date;
};

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

function pickAvatarColor(seed: string): string {
  const sum = [...seed].reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

export interface SessionMeta {
  userAgent?: string;
  ipAddress?: string;
}

export interface AuthResult {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
}

export async function registerUser(
  input: { name: string; email: string; password: string },
  meta: SessionMeta = {},
): Promise<AuthResult> {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });

  if (existing) {
    throw ApiError.conflict('An account with this email already exists');
  }

  const user = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash: await hashPassword(input.password),
      avatarColor: pickAvatarColor(input.email),
    },
    select: publicUserSelect,
  });

  return {
    user,
    accessToken: signAccessToken(user.id, user.email),
    refreshToken: await issueRefreshToken(user.id, meta),
  };
}

export async function loginUser(
  input: { email: string; password: string },
  meta: SessionMeta = {},
): Promise<AuthResult> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: { ...publicUserSelect, passwordHash: true, isActive: true },
  });

  // The same message is returned for an unknown email and a wrong password so
  // the endpoint cannot be used to enumerate registered accounts.
  if (!user) {
    throw ApiError.unauthorized('Email or password is incorrect');
  }

  const passwordMatches = await verifyPassword(input.password, user.passwordHash);
  if (!passwordMatches) {
    throw ApiError.unauthorized('Email or password is incorrect');
  }
  if (!user.isActive) {
    throw ApiError.forbidden('This account has been deactivated');
  }

  const { passwordHash: _passwordHash, isActive: _isActive, ...publicUser } = user;

  return {
    user: publicUser,
    accessToken: signAccessToken(user.id, user.email),
    refreshToken: await issueRefreshToken(user.id, meta),
  };
}

export async function getCurrentUser(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: publicUserSelect,
  });

  if (!user) {
    throw ApiError.notFound('User not found');
  }

  return user;
}

export async function updateProfile(
  userId: string,
  input: { name?: string; jobTitle?: string | null; timezone?: string; avatarColor?: string },
): Promise<PublicUser> {
  return prisma.user.update({
    where: { id: userId },
    data: input,
    select: publicUserSelect,
  });
}

/**
 * Changing a password revokes every refresh token, forcing other sessions to
 * sign in again with the new credential.
 */
export async function changePassword(
  userId: string,
  input: { currentPassword: string; newPassword: string },
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  });

  if (!user) {
    throw ApiError.notFound('User not found');
  }

  const matches = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!matches) {
    throw ApiError.badRequest('Current password is incorrect', [
      { field: 'currentPassword', message: 'Current password is incorrect' },
    ]);
  }

  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: await hashPassword(input.newPassword) },
  });

  await revokeAllRefreshTokens(userId);
}

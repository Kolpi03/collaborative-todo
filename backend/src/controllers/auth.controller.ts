import type { Request, Response } from 'express';
import { env } from '../config/env';
import { currentUser } from '../middleware/auth';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/response';
import {
  changePassword,
  getCurrentUser,
  loginUser,
  registerUser,
  updateProfile,
} from '../services/auth.service';
import {
  consumeRefreshToken,
  durationToMs,
  issueRefreshToken,
  revokeRefreshToken,
  signAccessToken,
} from '../services/token.service';
import { prisma } from '../lib/prisma';

const REFRESH_COOKIE = 'refreshToken';

/**
 * The refresh token is delivered as an httpOnly cookie so browser clients never
 * expose it to JavaScript. It is also returned in the body for non-browser
 * clients such as the test suite and Postman.
 */
function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.isProduction ? 'none' : 'lax',
    maxAge: durationToMs(env.JWT_REFRESH_EXPIRES_IN),
    path: '/api/auth',
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
}

function sessionMeta(req: Request) {
  return { userAgent: req.headers['user-agent'], ipAddress: req.ip };
}

export const register = asyncHandler(async (req: Request, res: Response) => {
  const result = await registerUser(req.body, sessionMeta(req));
  setRefreshCookie(res, result.refreshToken);
  sendSuccess(res, result, 'Account created', 201);
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const result = await loginUser(req.body, sessionMeta(req));
  setRefreshCookie(res, result.refreshToken);
  sendSuccess(res, result, 'Signed in');
});

export const refresh = asyncHandler(async (req: Request, res: Response) => {
  const token: string | undefined = req.body?.refreshToken ?? req.cookies?.[REFRESH_COOKIE];
  if (!token) {
    throw ApiError.unauthorized('No refresh token was provided');
  }

  // Rotation: the presented token is revoked and a fresh one is issued.
  const { userId } = await consumeRefreshToken(token);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, isActive: true },
  });

  if (!user || !user.isActive) {
    throw ApiError.unauthorized('Account is no longer active');
  }

  const refreshToken = await issueRefreshToken(user.id, sessionMeta(req));
  setRefreshCookie(res, refreshToken);

  sendSuccess(res, { accessToken: signAccessToken(user.id, user.email), refreshToken }, 'Token refreshed');
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  const token: string | undefined = req.body?.refreshToken ?? req.cookies?.[REFRESH_COOKIE];
  if (token) {
    await revokeRefreshToken(token);
  }
  clearRefreshCookie(res);
  sendSuccess(res, null, 'Signed out');
});

export const me = asyncHandler(async (req: Request, res: Response) => {
  const user = await getCurrentUser(currentUser(req).id);
  sendSuccess(res, user);
});

export const patchProfile = asyncHandler(async (req: Request, res: Response) => {
  const user = await updateProfile(currentUser(req).id, req.body);
  sendSuccess(res, user, 'Profile updated');
});

export const putPassword = asyncHandler(async (req: Request, res: Response) => {
  await changePassword(currentUser(req).id, req.body);
  clearRefreshCookie(res);
  sendSuccess(res, null, 'Password changed. Please sign in again on your other devices.');
});

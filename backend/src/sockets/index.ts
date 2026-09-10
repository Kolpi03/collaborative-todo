import type { Server as HttpServer } from 'http';
import { createAdapter } from '@socket.io/redis-adapter';
import { Emitter } from '@socket.io/redis-emitter';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { env } from '../config/env';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import { createRedisConnection } from '../lib/redis';
import { verifyAccessToken } from '../services/token.service';

export const SOCKET_EVENTS = {
  TASK_CREATED: 'task:created',
  TASK_UPDATED: 'task:updated',
  TASK_DELETED: 'task:deleted',
  TASK_ASSIGNED: 'task:assigned',
  TASK_COMPLETED: 'task:completed',
  COMMENT_ADDED: 'comment:added',
  COMMENT_UPDATED: 'comment:updated',
  COMMENT_DELETED: 'comment:deleted',
  ATTACHMENT_ADDED: 'attachment:added',
  ATTACHMENT_DELETED: 'attachment:deleted',
  MEMBER_ADDED: 'member:added',
  MEMBER_REMOVED: 'member:removed',
  MEMBER_ROLE_CHANGED: 'member:role-changed',
  ACTIVITY_CREATED: 'activity:created',
  NOTIFICATION_CREATED: 'notification:created',
} as const;

export type SocketEvent = (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];

export const rooms = {
  user: (userId: string) => `user:${userId}`,
  organization: (organizationId: string) => `organization:${organizationId}`,
  team: (teamId: string) => `team:${teamId}`,
};

let io: SocketIOServer | null = null;
let emitter: Emitter | null = null;

interface SocketData {
  userId: string;
  email: string;
}

/**
 * All outbound events go through a Redis-backed emitter rather than a direct
 * reference to the Socket.IO server.
 *
 * That gives the API process and the reminder worker one identical code path:
 * the worker has no HTTP server of its own, but publishing to Redis still
 * reaches every client connected to the API. It is also what allows the API to
 * run more than one instance without clients missing events.
 */
function getEmitter(): Emitter | null {
  if (emitter) return emitter;
  try {
    emitter = new Emitter(createRedisConnection('socket-emitter'));
    return emitter;
  } catch (error) {
    logger.warn('Socket emitter unavailable, real-time events will be skipped', error);
    return null;
  }
}

/**
 * Creates the Socket.IO server. Authentication happens during the handshake,
 * and a client may only join an organization or team room after the server has
 * confirmed membership against the database. The client's own claim about which
 * rooms it belongs to is never trusted.
 */
export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: { origin: env.allowedOrigins, credentials: true },
    path: '/socket.io',
  });

  const pubClient = createRedisConnection('socket-pub');
  const subClient = createRedisConnection('socket-sub');
  io.adapter(createAdapter(pubClient, subClient));

  io.use(async (socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ??
        socket.handshake.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        next(new Error('Authentication required'));
        return;
      }

      const payload = verifyAccessToken(token);
      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, email: true, isActive: true },
      });

      if (!user || !user.isActive) {
        next(new Error('Account is not active'));
        return;
      }

      (socket.data as SocketData).userId = user.id;
      (socket.data as SocketData).email = user.email;
      next();
    } catch {
      next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const { userId } = socket.data as SocketData;

    // A personal room delivers notifications to one account across every device
    // it is signed in on.
    void socket.join(rooms.user(userId));
    logger.debug(`Socket connected for user ${userId}`);

    socket.on('organization:join', async (organizationId: string, ack?: (ok: boolean) => void) => {
      const membership = await prisma.organizationMember.findUnique({
        where: { organizationId_userId: { organizationId, userId } },
        select: { id: true },
      });

      if (!membership) {
        logger.warn(`User ${userId} tried to join organization ${organizationId} without access`);
        ack?.(false);
        return;
      }

      await socket.join(rooms.organization(organizationId));
      ack?.(true);
    });

    socket.on('organization:leave', async (organizationId: string) => {
      await socket.leave(rooms.organization(organizationId));
    });

    socket.on('team:join', async (teamId: string, ack?: (ok: boolean) => void) => {
      const team = await prisma.team.findUnique({
        where: { id: teamId },
        select: { organizationId: true },
      });

      if (!team) {
        ack?.(false);
        return;
      }

      const membership = await prisma.organizationMember.findUnique({
        where: { organizationId_userId: { organizationId: team.organizationId, userId } },
        select: { id: true },
      });

      if (!membership) {
        ack?.(false);
        return;
      }

      await socket.join(rooms.team(teamId));
      ack?.(true);
    });

    socket.on('team:leave', async (teamId: string) => {
      await socket.leave(rooms.team(teamId));
    });

    socket.on('disconnect', () => {
      logger.debug(`Socket disconnected for user ${userId}`);
    });
  });

  return io;
}

export function getSocketServer(): SocketIOServer | null {
  return io;
}

function emit(room: string, event: SocketEvent, payload: unknown): void {
  try {
    getEmitter()?.to(room).emit(event, payload);
  } catch (error) {
    // Real-time delivery is an enhancement. The write it accompanies has already
    // been committed, so a broadcast failure must not fail the request.
    logger.warn(`Failed to emit ${event} to ${room}`, error);
  }
}

export function emitToOrganization(organizationId: string, event: SocketEvent, payload: unknown): void {
  emit(rooms.organization(organizationId), event, payload);
}

export function emitToTeam(teamId: string, event: SocketEvent, payload: unknown): void {
  emit(rooms.team(teamId), event, payload);
}

export function emitToUser(userId: string, event: SocketEvent, payload: unknown): void {
  emit(rooms.user(userId), event, payload);
}

/**
 * Disconnects every client and shuts the server down.
 *
 * `io.close()` also closes the HTTP server it was attached to, so the caller
 * must not close that server itself: doing both leaves the second call waiting
 * on a 'close' event that has already fired, and the process never exits.
 */
export async function closeSocketServer(): Promise<void> {
  const server = io;
  io = null;
  emitter = null;

  if (!server) return;

  server.disconnectSockets(true);

  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
}

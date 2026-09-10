import type { Request, Response } from 'express';
import { currentUser } from '../middleware/auth';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/response';
import {
  getUnreadCount,
  listNotifications,
  markAllAsRead,
  markAsRead,
} from '../services/notification.service';

export const getNotifications = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as Parameters<typeof listNotifications>[1];
  const { items, meta } = await listNotifications(currentUser(req).id, query);
  sendSuccess(res, items, 'OK', 200, meta);
});

export const getUnread = asyncHandler(async (req: Request, res: Response) => {
  sendSuccess(res, { count: await getUnreadCount(currentUser(req).id) });
});

export const patchRead = asyncHandler(async (req: Request, res: Response) => {
  const updated = await markAsRead(currentUser(req).id, req.params.id);
  if (updated === 0) {
    // Either the notification does not exist, belongs to someone else, or was
    // already read. All three are reported the same way.
    const count = await getUnreadCount(currentUser(req).id);
    sendSuccess(res, { count }, 'No unread notification matched');
    return;
  }
  sendSuccess(res, { count: await getUnreadCount(currentUser(req).id) }, 'Notification marked as read');
});

export const patchReadAll = asyncHandler(async (req: Request, res: Response) => {
  const count = await markAllAsRead(currentUser(req).id);
  sendSuccess(res, { updated: count, count: 0 }, 'All notifications marked as read');
});

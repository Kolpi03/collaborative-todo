import type { Request, Response } from 'express';
import { currentUser } from '../middleware/auth';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/response';
import { createReminder, deleteReminder, listReminders } from '../services/reminder.service';

export const getReminders = asyncHandler(async (req: Request, res: Response) => {
  sendSuccess(res, await listReminders(req.params.taskId, currentUser(req).id));
});

export const postReminder = asyncHandler(async (req: Request, res: Response) => {
  const reminder = await createReminder(req.params.taskId, currentUser(req).id, req.body);
  sendSuccess(res, reminder, 'Reminder scheduled', 201);
});

export const removeReminder = asyncHandler(async (req: Request, res: Response) => {
  await deleteReminder(req.params.reminderId, currentUser(req).id);
  sendSuccess(res, null, 'Reminder removed');
});

import { z } from 'zod';
import { isoDate } from './common.validator';

/** Offsets are expressed in minutes before the task due date. */
export const REMINDER_OFFSETS = [10, 30, 60, 1440] as const;

export const createReminderSchema = z
  .object({
    offsetMinutes: z
      .union([z.literal(10), z.literal(30), z.literal(60), z.literal(1440)])
      .optional(),
    reminderTime: isoDate.optional(),
    note: z.string().trim().max(200).optional(),
  })
  .refine((data) => data.offsetMinutes !== undefined || data.reminderTime !== undefined, {
    message: 'Provide either offsetMinutes or a custom reminderTime',
    path: ['reminderTime'],
  });

export type CreateReminderInput = z.infer<typeof createReminderSchema>;

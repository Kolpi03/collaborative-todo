import { z } from 'zod';

export const uuidParam = (key: string) =>
  z.object({ [key]: z.string().uuid(`${key} must be a valid id`) } as Record<string, z.ZodString>);

export const idParam = z.object({ id: z.string().uuid('id must be a valid id') });
export const organizationIdParam = z.object({
  organizationId: z.string().uuid('organizationId must be a valid id'),
});
export const taskIdParam = z.object({ taskId: z.string().uuid('taskId must be a valid id') });
export const teamIdParam = z.object({ teamId: z.string().uuid('teamId must be a valid id') });
export const commentIdParam = z.object({ commentId: z.string().uuid('commentId must be a valid id') });
export const attachmentIdParam = z.object({
  attachmentId: z.string().uuid('attachmentId must be a valid id'),
});
export const reminderIdParam = z.object({
  reminderId: z.string().uuid('reminderId must be a valid id'),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

/** Accepts an ISO date string and rejects anything Date cannot parse. */
export const isoDate = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Must be a valid ISO date string');

import { z } from 'zod';
import { TaskPriority, TaskStatus } from '../generated/prisma/enums';
import { isoDate } from './common.validator';

export const taskStatusSchema = z.nativeEnum(TaskStatus);
export const taskPrioritySchema = z.nativeEnum(TaskPriority);

export const createTaskSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(160),
  description: z.string().trim().max(5000).nullable().optional(),
  teamId: z.string().uuid().nullable().optional(),
  assigneeId: z.string().uuid().nullable().optional(),
  status: taskStatusSchema.default(TaskStatus.TODO),
  priority: taskPrioritySchema.default(TaskPriority.MEDIUM),
  dueDate: isoDate.nullable().optional(),
});

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(3).max(160).optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    teamId: z.string().uuid().nullable().optional(),
    assigneeId: z.string().uuid().nullable().optional(),
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    dueDate: isoDate.nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'Provide at least one field' });

/**
 * Comma separated lists are accepted for `status` and `priority` so the UI can
 * express "TODO or IN_PROGRESS" in a single query string parameter.
 */
const csvEnum = <T extends z.ZodTypeAny>(schema: T) =>
  z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((value) => {
      if (value === undefined) return undefined;
      const parts = Array.isArray(value) ? value : value.split(',');
      return parts.map((part) => part.trim()).filter(Boolean);
    })
    .pipe(z.array(schema).min(1).optional());

export const taskSortFieldSchema = z.enum([
  'createdAt',
  'updatedAt',
  'dueDate',
  'priority',
  'title',
  'status',
]);

export const listTasksQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: csvEnum(taskStatusSchema),
  priority: csvEnum(taskPrioritySchema),
  assigneeId: z.string().optional(),
  teamId: z.string().optional(),
  creatorId: z.string().uuid().optional(),
  search: z.string().trim().max(120).optional(),
  dueBefore: isoDate.optional(),
  dueAfter: isoDate.optional(),
  overdue: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true')),
  sortBy: taskSortFieldSchema.default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

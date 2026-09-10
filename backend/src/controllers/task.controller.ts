import type { Request, Response } from 'express';
import { currentUser } from '../middleware/auth';
import { roleHasPermission } from '../middleware/authorize';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/response';
import {
  canModifyTask,
  createTask,
  deleteTask,
  getTaskDetail,
  listTasks,
  loadTaskForUser,
  updateTask,
} from '../services/task.service';
import { listTaskActivity } from '../services/activity.service';
import type { ListTasksQuery } from '../validators/task.validator';

export const getTasks = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListTasksQuery;
  const { items, meta } = await listTasks(req.organizationId!, query);
  sendSuccess(res, items, 'OK', 200, meta);
});

export const postTask = asyncHandler(async (req: Request, res: Response) => {
  const user = currentUser(req);
  const task = await createTask(req.organizationId!, { id: user.id, name: user.name }, req.body);
  sendSuccess(res, task, 'Task created', 201);
});

export const getTaskById = asyncHandler(async (req: Request, res: Response) => {
  const [task, activity] = await Promise.all([
    getTaskDetail(req.params.taskId),
    listTaskActivity(req.params.taskId),
  ]);
  sendSuccess(res, { ...task, activity, viewerRole: req.orgRole });
});

export const patchTask = asyncHandler(async (req: Request, res: Response) => {
  const user = currentUser(req);
  const context = await loadTaskForUser(req.params.taskId, user.id);

  if (!context) {
    throw ApiError.notFound('Task not found');
  }
  if (!canModifyTask(context.role, context.task, user.id)) {
    throw ApiError.forbidden('You can only edit tasks you created or are assigned to');
  }
  // Reassignment is a stronger action than editing, so it needs its own permission.
  if (req.body.assigneeId !== undefined && !roleHasPermission(context.role, 'task:assign')) {
    const reassigningSelf = req.body.assigneeId === user.id || req.body.assigneeId === null;
    if (!reassigningSelf) {
      throw ApiError.forbidden('Your role cannot assign tasks to other people');
    }
  }

  const task = await updateTask(req.params.taskId, { id: user.id, name: user.name }, req.body);
  sendSuccess(res, task, 'Task updated');
});

export const removeTask = asyncHandler(async (req: Request, res: Response) => {
  const user = currentUser(req);
  const context = await loadTaskForUser(req.params.taskId, user.id);

  if (!context) {
    throw ApiError.notFound('Task not found');
  }

  // Admins and owners may delete anything; members only their own tasks.
  const isCreator = context.task.creatorId === user.id;
  if (!roleHasPermission(context.role, 'task:delete') && !isCreator) {
    throw ApiError.forbidden('You can only delete tasks you created');
  }
  if (context.role === 'VIEWER') {
    throw ApiError.forbidden('Viewers cannot delete tasks');
  }

  await deleteTask(req.params.taskId, { id: user.id, name: user.name });
  sendSuccess(res, null, 'Task deleted');
});

export const getTaskActivity = asyncHandler(async (req: Request, res: Response) => {
  sendSuccess(res, await listTaskActivity(req.params.taskId));
});

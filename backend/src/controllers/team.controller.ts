import type { Request, Response } from 'express';
import { currentUser } from '../middleware/auth';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/response';
import {
  addTeamMember,
  createTeam,
  deleteTeam,
  getTeam,
  listTeams,
  removeTeamMember,
  updateTeam,
} from '../services/team.service';
import { listTasks } from '../services/task.service';
import { listTasksQuerySchema } from '../validators/task.validator';

export const getTeams = asyncHandler(async (req: Request, res: Response) => {
  sendSuccess(res, await listTeams(req.organizationId!));
});

export const postTeam = asyncHandler(async (req: Request, res: Response) => {
  const team = await createTeam(req.organizationId!, currentUser(req).id, req.body);
  sendSuccess(res, team, 'Team created', 201);
});

export const getTeamById = asyncHandler(async (req: Request, res: Response) => {
  sendSuccess(res, await getTeam(req.params.teamId));
});

export const patchTeam = asyncHandler(async (req: Request, res: Response) => {
  const team = await updateTeam(req.params.teamId, currentUser(req).id, req.body);
  sendSuccess(res, team, 'Team updated');
});

export const removeTeam = asyncHandler(async (req: Request, res: Response) => {
  await deleteTeam(req.params.teamId, currentUser(req).id);
  sendSuccess(res, null, 'Team deleted');
});

export const postTeamMember = asyncHandler(async (req: Request, res: Response) => {
  const team = await addTeamMember(req.params.teamId, currentUser(req).id, req.body.userId);
  sendSuccess(res, team, 'Team member added', 201);
});

export const deleteTeamMember = asyncHandler(async (req: Request, res: Response) => {
  const team = await removeTeamMember(req.params.teamId, currentUser(req).id, req.params.userId);
  sendSuccess(res, team, 'Team member removed');
});

/** Team tasks reuse the organization task filter, pinned to this team. */
export const getTeamTasks = asyncHandler(async (req: Request, res: Response) => {
  const query = listTasksQuerySchema.parse({ ...req.query, teamId: req.params.teamId });
  const { items, meta } = await listTasks(req.organizationId!, query);
  sendSuccess(res, items, 'OK', 200, meta);
});

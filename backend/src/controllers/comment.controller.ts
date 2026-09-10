import type { Request, Response } from 'express';
import { currentUser } from '../middleware/auth';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/response';
import { addComment, deleteComment, listComments, updateComment } from '../services/comment.service';

export const getComments = asyncHandler(async (req: Request, res: Response) => {
  sendSuccess(res, await listComments(req.params.taskId));
});

export const postComment = asyncHandler(async (req: Request, res: Response) => {
  const user = currentUser(req);
  const comment = await addComment(req.params.taskId, { id: user.id, name: user.name }, req.body.content);
  sendSuccess(res, comment, 'Comment added', 201);
});

export const patchComment = asyncHandler(async (req: Request, res: Response) => {
  const comment = await updateComment(req.params.commentId, currentUser(req).id, req.body.content);
  sendSuccess(res, comment, 'Comment updated');
});

export const removeComment = asyncHandler(async (req: Request, res: Response) => {
  await deleteComment(req.params.commentId, { id: currentUser(req).id });
  sendSuccess(res, null, 'Comment deleted');
});

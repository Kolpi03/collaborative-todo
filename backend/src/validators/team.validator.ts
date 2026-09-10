import { z } from 'zod';

export const createTeamSchema = z.object({
  name: z.string().trim().min(2, 'Team name must be at least 2 characters').max(60),
  description: z.string().trim().max(500).nullable().optional(),
  memberIds: z.array(z.string().uuid()).max(100).optional(),
});

export const updateTeamSchema = z
  .object({
    name: z.string().trim().min(2).max(60).optional(),
    description: z.string().trim().max(500).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'Provide at least one field' });

export const addTeamMemberSchema = z.object({
  userId: z.string().uuid('userId must be a valid id'),
});

import { z } from 'zod';
import { OrgRole } from '../generated/prisma/enums';
import { emailSchema } from './auth.validator';

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2, 'Organization name must be at least 2 characters').max(80),
  description: z.string().trim().max(500).nullable().optional(),
});

export const updateOrganizationSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().max(500).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'Provide at least one field' });

/** OWNER is deliberately excluded: ownership transfers are a separate action. */
export const assignableRoleSchema = z.enum([OrgRole.ADMIN, OrgRole.MEMBER, OrgRole.VIEWER]);

export const inviteMemberSchema = z.object({
  email: emailSchema,
  role: assignableRoleSchema.default(OrgRole.MEMBER),
});

export const updateMemberRoleSchema = z.object({
  role: assignableRoleSchema,
});

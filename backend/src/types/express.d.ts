import type { OrgRole } from '../generated/prisma/enums';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Populated by `requireAuth`. */
      user?: AuthenticatedUser;
      /** Populated by `requireOrgMember` / `loadTaskContext`. */
      organizationId?: string;
      orgRole?: OrgRole;
    }
  }
}

export {};

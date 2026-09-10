import { env } from '../config/env';

/**
 * OpenAPI document served at `/api/docs`. It is written by hand rather than
 * generated so the examples stay meaningful and the auth flow is documented in
 * one place.
 */
const errorResponse = {
  type: 'object',
  properties: {
    success: { type: 'boolean', example: false },
    message: { type: 'string' },
    errors: {
      type: 'array',
      items: {
        type: 'object',
        properties: { field: { type: 'string' }, message: { type: 'string' } },
      },
    },
  },
};

function success(dataSchema: object, description = 'Successful response') {
  return {
    description,
    content: {
      'application/json': {
        schema: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            data: dataSchema,
            meta: { $ref: '#/components/schemas/PaginationMeta' },
          },
        },
      },
    },
  };
}

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const arrayOf = (name: string) => ({ type: 'array', items: ref(name) });

const commonErrors = {
  400: { description: 'Bad request', content: { 'application/json': { schema: errorResponse } } },
  401: { description: 'Not authenticated', content: { 'application/json': { schema: errorResponse } } },
  403: { description: 'Not permitted for your role', content: { 'application/json': { schema: errorResponse } } },
  404: { description: 'Not found', content: { 'application/json': { schema: errorResponse } } },
  422: { description: 'Validation failed', content: { 'application/json': { schema: errorResponse } } },
};

const pathParam = (name: string, description: string) => ({
  name,
  in: 'path',
  required: true,
  schema: { type: 'string', format: 'uuid' },
  description,
});

export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Collaborative Todo API',
    version: '1.0.0',
    description: [
      'REST API for the Collaborative Todo List application.',
      '',
      '**Authentication.** Call `POST /api/auth/login` to receive a short-lived access token',
      'and a rotating refresh token. Send the access token as `Authorization: Bearer <token>`.',
      'When it expires, call `POST /api/auth/refresh`.',
      '',
      '**Authorization.** Every organization-scoped route checks the caller\'s role',
      '(OWNER, ADMIN, MEMBER, VIEWER) on the server. Frontend checks are for display only.',
    ].join('\n'),
  },
  servers: [{ url: env.SERVER_URL, description: 'Current server' }],
  tags: [
    { name: 'Auth', description: 'Registration, sessions and profile' },
    { name: 'Organizations', description: 'Organizations, members and invitations' },
    { name: 'Teams', description: 'Teams inside an organization' },
    { name: 'Tasks', description: 'Task CRUD, filtering and search' },
    { name: 'Comments', description: 'Task discussion' },
    { name: 'Attachments', description: 'File uploads on tasks' },
    { name: 'Reminders', description: 'Scheduled reminders backed by BullMQ' },
    { name: 'Notifications', description: 'In-app notification feed' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      PaginationMeta: {
        type: 'object',
        properties: {
          page: { type: 'integer', example: 1 },
          limit: { type: 'integer', example: 20 },
          total: { type: 'integer', example: 64 },
          totalPages: { type: 'integer', example: 4 },
          hasNextPage: { type: 'boolean' },
          hasPreviousPage: { type: 'boolean' },
        },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          email: { type: 'string', format: 'email' },
          name: { type: 'string' },
          avatarColor: { type: 'string', example: '#0D5D56' },
          jobTitle: { type: 'string', nullable: true },
          timezone: { type: 'string', example: 'UTC' },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      AuthResult: {
        type: 'object',
        properties: {
          user: ref('User'),
          accessToken: { type: 'string' },
          refreshToken: { type: 'string' },
        },
      },
      Organization: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string', example: 'Northwind Labs' },
          slug: { type: 'string' },
          description: { type: 'string', nullable: true },
          ownerId: { type: 'string', format: 'uuid' },
          role: { type: 'string', enum: ['OWNER', 'ADMIN', 'MEMBER', 'VIEWER'] },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      OrganizationMember: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          role: { type: 'string', enum: ['OWNER', 'ADMIN', 'MEMBER', 'VIEWER'] },
          joinedAt: { type: 'string', format: 'date-time' },
          user: ref('User'),
        },
      },
      Team: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          organizationId: { type: 'string', format: 'uuid' },
          name: { type: 'string', example: 'Platform' },
          description: { type: 'string', nullable: true },
          members: { type: 'array', items: { type: 'object' } },
        },
      },
      Task: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          organizationId: { type: 'string', format: 'uuid' },
          teamId: { type: 'string', format: 'uuid', nullable: true },
          title: { type: 'string', example: 'Ship the billing screen' },
          description: { type: 'string', nullable: true },
          status: {
            type: 'string',
            enum: ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'COMPLETED', 'CANCELLED'],
          },
          priority: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] },
          dueDate: { type: 'string', format: 'date-time', nullable: true },
          completedAt: { type: 'string', format: 'date-time', nullable: true },
          creator: ref('User'),
          assignee: { allOf: [ref('User')], nullable: true },
        },
      },
      Comment: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          taskId: { type: 'string', format: 'uuid' },
          content: { type: 'string' },
          user: ref('User'),
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      Attachment: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          taskId: { type: 'string', format: 'uuid' },
          originalName: { type: 'string', example: 'spec.pdf' },
          mimeType: { type: 'string', example: 'application/pdf' },
          size: { type: 'integer', example: 20481 },
          uploadedBy: ref('User'),
        },
      },
      Reminder: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          taskId: { type: 'string', format: 'uuid' },
          reminderTime: { type: 'string', format: 'date-time' },
          status: { type: 'string', enum: ['PENDING', 'SENT', 'CANCELLED', 'FAILED'] },
          note: { type: 'string', nullable: true },
        },
      },
      Notification: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          type: {
            type: 'string',
            enum: [
              'TASK_ASSIGNED',
              'TASK_UPDATED',
              'TASK_COMPLETED',
              'TASK_COMMENTED',
              'TASK_DUE_SOON',
              'TASK_OVERDUE',
              'MEMBER_ADDED',
              'MEMBER_REMOVED',
              'ORGANIZATION_INVITE',
              'REMINDER',
            ],
          },
          title: { type: 'string' },
          message: { type: 'string' },
          link: { type: 'string', nullable: true },
          isRead: { type: 'boolean' },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      ActivityLog: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          action: { type: 'string', example: 'TASK_STATUS_CHANGED' },
          message: { type: 'string', example: 'moved this task from todo to in progress' },
          user: ref('User'),
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      Dashboard: {
        type: 'object',
        properties: {
          stats: {
            type: 'object',
            properties: {
              total: { type: 'integer' },
              todo: { type: 'integer' },
              inProgress: { type: 'integer' },
              inReview: { type: 'integer' },
              completed: { type: 'integer' },
              overdue: { type: 'integer' },
              dueToday: { type: 'integer' },
              highPriority: { type: 'integer' },
              completionRate: { type: 'integer' },
            },
          },
          recentTasks: arrayOf('Task'),
          upcomingDeadlines: arrayOf('Task'),
          recentActivity: arrayOf('ActivityLog'),
        },
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/api/health': {
      get: {
        tags: ['Auth'],
        summary: 'Liveness probe',
        security: [],
        responses: { 200: success({ type: 'object' }, 'API is healthy') },
      },
    },
    '/api/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Create an account',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password'],
                properties: {
                  name: { type: 'string', example: 'Ada Lovelace' },
                  email: { type: 'string', format: 'email', example: 'ada@example.com' },
                  password: {
                    type: 'string',
                    description: 'At least 8 characters with upper, lower and a digit',
                    example: 'Password123!',
                  },
                },
              },
            },
          },
        },
        responses: {
          201: success(ref('AuthResult'), 'Account created'),
          409: { description: 'Email already registered', content: { 'application/json': { schema: errorResponse } } },
          422: commonErrors[422],
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Sign in',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', example: 'owner@example.com' },
                  password: { type: 'string', example: 'Password123!' },
                },
              },
            },
          },
        },
        responses: { 200: success(ref('AuthResult'), 'Signed in'), 401: commonErrors[401] },
      },
    },
    '/api/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Exchange a refresh token for a new access token',
        security: [],
        description: 'The presented refresh token is revoked and replaced (rotation).',
        responses: { 200: success({ type: 'object' }), 401: commonErrors[401] },
      },
    },
    '/api/auth/logout': {
      post: { tags: ['Auth'], summary: 'Revoke the current refresh token', responses: { 200: success({ type: 'null' }) } },
    },
    '/api/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Current user',
        responses: { 200: success(ref('User')), 401: commonErrors[401] },
      },
      patch: {
        tags: ['Auth'],
        summary: 'Update your profile',
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  jobTitle: { type: 'string', nullable: true },
                  timezone: { type: 'string' },
                  avatarColor: { type: 'string', example: '#0D5D56' },
                },
              },
            },
          },
        },
        responses: { 200: success(ref('User')), 422: commonErrors[422] },
      },
    },
    '/api/auth/change-password': {
      patch: {
        tags: ['Auth'],
        summary: 'Change your password',
        description: 'Revokes every refresh token, signing out other devices.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['currentPassword', 'newPassword'],
                properties: {
                  currentPassword: { type: 'string' },
                  newPassword: { type: 'string' },
                },
              },
            },
          },
        },
        responses: { 200: success({ type: 'null' }), 400: commonErrors[400] },
      },
    },
    '/api/organizations': {
      get: {
        tags: ['Organizations'],
        summary: 'List organizations you belong to',
        responses: { 200: success(arrayOf('Organization')), 401: commonErrors[401] },
      },
      post: {
        tags: ['Organizations'],
        summary: 'Create an organization',
        description: 'The creator becomes its OWNER.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string', example: 'Northwind Labs' },
                  description: { type: 'string', nullable: true },
                },
              },
            },
          },
        },
        responses: { 201: success(ref('Organization')), 422: commonErrors[422] },
      },
    },
    '/api/organizations/{organizationId}': {
      parameters: [pathParam('organizationId', 'Organization id')],
      get: {
        tags: ['Organizations'],
        summary: 'Get one organization',
        responses: { 200: success(ref('Organization')), 404: commonErrors[404] },
      },
      patch: {
        tags: ['Organizations'],
        summary: 'Update an organization',
        description: 'Requires ADMIN or OWNER.',
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { name: { type: 'string' }, description: { type: 'string', nullable: true } },
              },
            },
          },
        },
        responses: { 200: success(ref('Organization')), 403: commonErrors[403] },
      },
      delete: {
        tags: ['Organizations'],
        summary: 'Delete an organization',
        description: 'OWNER only. Cascades to teams, tasks, comments and attachments.',
        responses: { 200: success({ type: 'null' }), 403: commonErrors[403] },
      },
    },
    '/api/organizations/{organizationId}/dashboard': {
      parameters: [pathParam('organizationId', 'Organization id')],
      get: {
        tags: ['Organizations'],
        summary: 'Dashboard statistics',
        responses: { 200: success(ref('Dashboard')), 404: commonErrors[404] },
      },
    },
    '/api/organizations/{organizationId}/activity': {
      parameters: [pathParam('organizationId', 'Organization id')],
      get: {
        tags: ['Organizations'],
        summary: 'Organization activity feed',
        responses: { 200: success(arrayOf('ActivityLog')) },
      },
    },
    '/api/organizations/{organizationId}/members': {
      parameters: [pathParam('organizationId', 'Organization id')],
      get: {
        tags: ['Organizations'],
        summary: 'List members and pending invitations',
        responses: { 200: success({ type: 'object' }), 404: commonErrors[404] },
      },
    },
    '/api/organizations/{organizationId}/members/invite': {
      parameters: [pathParam('organizationId', 'Organization id')],
      post: {
        tags: ['Organizations'],
        summary: 'Invite someone to the organization',
        description:
          'A registered email is added immediately. An unknown email produces a pending invitation.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email'],
                properties: {
                  email: { type: 'string', format: 'email' },
                  role: { type: 'string', enum: ['ADMIN', 'MEMBER', 'VIEWER'], default: 'MEMBER' },
                },
              },
            },
          },
        },
        responses: { 201: success({ type: 'object' }), 403: commonErrors[403], 409: { description: 'Already a member' } },
      },
    },
    '/api/organizations/{organizationId}/members/{memberId}': {
      parameters: [pathParam('organizationId', 'Organization id'), pathParam('memberId', 'Membership id')],
      patch: {
        tags: ['Organizations'],
        summary: 'Change a member role',
        description: 'You cannot grant a role at or above your own, and the OWNER role is fixed.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['role'],
                properties: { role: { type: 'string', enum: ['ADMIN', 'MEMBER', 'VIEWER'] } },
              },
            },
          },
        },
        responses: { 200: success(ref('OrganizationMember')), 403: commonErrors[403] },
      },
      delete: {
        tags: ['Organizations'],
        summary: 'Remove a member',
        responses: { 200: success({ type: 'null' }), 403: commonErrors[403] },
      },
    },
    '/api/organizations/{organizationId}/teams': {
      parameters: [pathParam('organizationId', 'Organization id')],
      get: { tags: ['Teams'], summary: 'List teams', responses: { 200: success(arrayOf('Team')) } },
      post: {
        tags: ['Teams'],
        summary: 'Create a team',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string', example: 'Platform' },
                  description: { type: 'string', nullable: true },
                  memberIds: { type: 'array', items: { type: 'string', format: 'uuid' } },
                },
              },
            },
          },
        },
        responses: { 201: success(ref('Team')), 403: commonErrors[403], 409: { description: 'Name already used' } },
      },
    },
    '/api/teams/{teamId}': {
      parameters: [pathParam('teamId', 'Team id')],
      get: { tags: ['Teams'], summary: 'Get a team', responses: { 200: success(ref('Team')) } },
      patch: { tags: ['Teams'], summary: 'Update a team', responses: { 200: success(ref('Team')) } },
      delete: {
        tags: ['Teams'],
        summary: 'Delete a team',
        description: 'Tasks are kept and their team is cleared.',
        responses: { 200: success({ type: 'null' }) },
      },
    },
    '/api/teams/{teamId}/members': {
      parameters: [pathParam('teamId', 'Team id')],
      post: {
        tags: ['Teams'],
        summary: 'Add a member to a team',
        description: 'The user must already belong to the organization.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['userId'],
                properties: { userId: { type: 'string', format: 'uuid' } },
              },
            },
          },
        },
        responses: { 201: success(ref('Team')), 400: commonErrors[400] },
      },
    },
    '/api/teams/{teamId}/tasks': {
      parameters: [pathParam('teamId', 'Team id')],
      get: { tags: ['Teams'], summary: 'List tasks for one team', responses: { 200: success(arrayOf('Task')) } },
    },
    '/api/organizations/{organizationId}/tasks': {
      parameters: [
        pathParam('organizationId', 'Organization id'),
        { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
        { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } },
        {
          name: 'status',
          in: 'query',
          description: 'Comma separated, e.g. `TODO,IN_PROGRESS`',
          schema: { type: 'string' },
        },
        {
          name: 'priority',
          in: 'query',
          description: 'Comma separated, e.g. `HIGH,URGENT`',
          schema: { type: 'string' },
        },
        {
          name: 'assigneeId',
          in: 'query',
          description: 'A user id, or `unassigned`',
          schema: { type: 'string' },
        },
        { name: 'teamId', in: 'query', description: 'A team id, or `none`', schema: { type: 'string' } },
        { name: 'search', in: 'query', description: 'Matches title and description', schema: { type: 'string' } },
        { name: 'dueBefore', in: 'query', schema: { type: 'string', format: 'date-time' } },
        { name: 'dueAfter', in: 'query', schema: { type: 'string', format: 'date-time' } },
        { name: 'overdue', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } },
        {
          name: 'sortBy',
          in: 'query',
          schema: {
            type: 'string',
            enum: ['createdAt', 'updatedAt', 'dueDate', 'priority', 'title', 'status'],
            default: 'createdAt',
          },
        },
        { name: 'sortOrder', in: 'query', schema: { type: 'string', enum: ['asc', 'desc'], default: 'desc' } },
      ],
      get: {
        tags: ['Tasks'],
        summary: 'List and filter tasks',
        description: 'Filtering, search, sorting and pagination all run in PostgreSQL.',
        responses: { 200: success(arrayOf('Task')), 404: commonErrors[404] },
      },
      post: {
        tags: ['Tasks'],
        summary: 'Create a task',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['title'],
                properties: {
                  title: { type: 'string', example: 'Ship the billing screen' },
                  description: { type: 'string', nullable: true },
                  teamId: { type: 'string', format: 'uuid', nullable: true },
                  assigneeId: { type: 'string', format: 'uuid', nullable: true },
                  status: {
                    type: 'string',
                    enum: ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'COMPLETED', 'CANCELLED'],
                    default: 'TODO',
                  },
                  priority: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'], default: 'MEDIUM' },
                  dueDate: { type: 'string', format: 'date-time', nullable: true },
                },
              },
            },
          },
        },
        responses: { 201: success(ref('Task')), 400: commonErrors[400], 403: commonErrors[403] },
      },
    },
    '/api/tasks/{taskId}': {
      parameters: [pathParam('taskId', 'Task id')],
      get: {
        tags: ['Tasks'],
        summary: 'Task detail with comments, attachments, reminders and activity',
        responses: { 200: success(ref('Task')), 404: commonErrors[404] },
      },
      patch: {
        tags: ['Tasks'],
        summary: 'Update a task',
        description: 'MEMBERs may only edit tasks they created or are assigned to.',
        responses: { 200: success(ref('Task')), 403: commonErrors[403] },
      },
      delete: { tags: ['Tasks'], summary: 'Delete a task', responses: { 200: success({ type: 'null' }) } },
    },
    '/api/tasks/{taskId}/comments': {
      parameters: [pathParam('taskId', 'Task id')],
      get: { tags: ['Comments'], summary: 'List comments', responses: { 200: success(arrayOf('Comment')) } },
      post: {
        tags: ['Comments'],
        summary: 'Add a comment',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['content'],
                properties: { content: { type: 'string', maxLength: 2000 } },
              },
            },
          },
        },
        responses: { 201: success(ref('Comment')), 403: commonErrors[403] },
      },
    },
    '/api/comments/{commentId}': {
      parameters: [pathParam('commentId', 'Comment id')],
      patch: {
        tags: ['Comments'],
        summary: 'Edit your own comment',
        responses: { 200: success(ref('Comment')), 403: commonErrors[403] },
      },
      delete: {
        tags: ['Comments'],
        summary: 'Delete a comment',
        description: 'Authors delete their own; ADMIN and OWNER may moderate any.',
        responses: { 200: success({ type: 'null' }), 403: commonErrors[403] },
      },
    },
    '/api/tasks/{taskId}/attachments': {
      parameters: [pathParam('taskId', 'Task id')],
      get: { tags: ['Attachments'], summary: 'List attachments', responses: { 200: success(arrayOf('Attachment')) } },
      post: {
        tags: ['Attachments'],
        summary: 'Upload a file',
        description: 'PDF, DOC, DOCX, TXT, PNG, JPG, JPEG and ZIP are accepted.',
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                properties: { file: { type: 'string', format: 'binary' } },
              },
            },
          },
        },
        responses: {
          201: success(ref('Attachment')),
          400: commonErrors[400],
          413: { description: 'File too large' },
        },
      },
    },
    '/api/attachments/{attachmentId}/download': {
      parameters: [pathParam('attachmentId', 'Attachment id')],
      get: {
        tags: ['Attachments'],
        summary: 'Download an attachment',
        responses: { 200: { description: 'The file stream' }, 404: commonErrors[404] },
      },
    },
    '/api/attachments/{attachmentId}': {
      parameters: [pathParam('attachmentId', 'Attachment id')],
      delete: {
        tags: ['Attachments'],
        summary: 'Delete an attachment',
        responses: { 200: success({ type: 'null' }), 403: commonErrors[403] },
      },
    },
    '/api/tasks/{taskId}/reminders': {
      parameters: [pathParam('taskId', 'Task id')],
      get: { tags: ['Reminders'], summary: 'Your reminders on this task', responses: { 200: success(arrayOf('Reminder')) } },
      post: {
        tags: ['Reminders'],
        summary: 'Schedule a reminder',
        description:
          'Send `offsetMinutes` (10, 30, 60 or 1440) to offset from the due date, or `reminderTime` for a custom moment. Creates a delayed BullMQ job.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  offsetMinutes: { type: 'integer', enum: [10, 30, 60, 1440] },
                  reminderTime: { type: 'string', format: 'date-time' },
                  note: { type: 'string', maxLength: 200 },
                },
              },
            },
          },
        },
        responses: { 201: success(ref('Reminder')), 400: commonErrors[400] },
      },
    },
    '/api/reminders/{reminderId}': {
      parameters: [pathParam('reminderId', 'Reminder id')],
      delete: {
        tags: ['Reminders'],
        summary: 'Cancel a reminder',
        description: 'Removes the queued job as well as the row.',
        responses: { 200: success({ type: 'null' }), 403: commonErrors[403] },
      },
    },
    '/api/notifications': {
      get: {
        tags: ['Notifications'],
        summary: 'List your notifications',
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
          { name: 'isRead', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } },
        ],
        responses: { 200: success(arrayOf('Notification')) },
      },
    },
    '/api/notifications/unread-count': {
      get: {
        tags: ['Notifications'],
        summary: 'Unread badge count',
        responses: { 200: success({ type: 'object', properties: { count: { type: 'integer' } } }) },
      },
    },
    '/api/notifications/{id}/read': {
      parameters: [pathParam('id', 'Notification id')],
      patch: { tags: ['Notifications'], summary: 'Mark one as read', responses: { 200: success({ type: 'object' }) } },
    },
    '/api/notifications/read-all': {
      patch: { tags: ['Notifications'], summary: 'Mark all as read', responses: { 200: success({ type: 'object' }) } },
    },
  },
} as const;

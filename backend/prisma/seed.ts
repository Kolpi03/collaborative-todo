import {
  ActivityAction,
  NotificationType,
  OrgRole,
  TaskPriority,
  TaskStatus,
} from '../src/generated/prisma/enums';
import { prisma } from '../src/lib/prisma';
import { hashPassword } from '../src/services/auth.service';
import { slugify } from '../src/utils/slug';

/**
 * Seeds a realistic demo organization.
 *
 * The script is idempotent: it clears the demo organization and its users
 * before inserting, so `npm run seed` can be run repeatedly during development
 * without piling up duplicates.
 */

const DEMO_PASSWORD = process.env.SEED_PASSWORD ?? 'Password123!';
const ORG_NAME = 'Northwind Labs';

const days = (n: number): Date => new Date(Date.now() + n * 24 * 60 * 60 * 1000);
const hours = (n: number): Date => new Date(Date.now() + n * 60 * 60 * 1000);

async function main(): Promise<void> {
  console.log('Seeding database...');

  const passwordHash = await hashPassword(DEMO_PASSWORD);

  const demoEmails = [
    'owner@example.com',
    'admin@example.com',
    'member@example.com',
    'viewer@example.com',
    'designer@example.com',
  ];

  // Deleting the users cascades to their organizations, tasks and comments.
  await prisma.user.deleteMany({ where: { email: { in: demoEmails } } });

  const [owner, admin, member, viewer, designer] = await Promise.all([
    prisma.user.create({
      data: {
        email: 'owner@example.com',
        name: 'Priya Raman',
        jobTitle: 'Founder',
        passwordHash,
        avatarColor: '#0D5D56',
        timezone: 'Asia/Kolkata',
      },
    }),
    prisma.user.create({
      data: {
        email: 'admin@example.com',
        name: 'Marcus Webb',
        jobTitle: 'Engineering Manager',
        passwordHash,
        avatarColor: '#1F6F8B',
      },
    }),
    prisma.user.create({
      data: {
        email: 'member@example.com',
        name: 'Sofia Almeida',
        jobTitle: 'Backend Engineer',
        passwordHash,
        avatarColor: '#7A4E2D',
      },
    }),
    prisma.user.create({
      data: {
        email: 'viewer@example.com',
        name: 'Tomas Nyland',
        jobTitle: 'Client Stakeholder',
        passwordHash,
        avatarColor: '#4C3F91',
      },
    }),
    prisma.user.create({
      data: {
        email: 'designer@example.com',
        name: 'Ines Castillo',
        jobTitle: 'Product Designer',
        passwordHash,
        avatarColor: '#8A2F4A',
      },
    }),
  ]);

  const organization = await prisma.organization.create({
    data: {
      name: ORG_NAME,
      slug: slugify(ORG_NAME),
      description: 'Demo workspace for the collaborative todo application.',
      ownerId: owner.id,
      members: {
        create: [
          { userId: owner.id, role: OrgRole.OWNER },
          { userId: admin.id, role: OrgRole.ADMIN },
          { userId: member.id, role: OrgRole.MEMBER },
          { userId: designer.id, role: OrgRole.MEMBER },
          { userId: viewer.id, role: OrgRole.VIEWER },
        ],
      },
    },
  });

  const [platform, product, support] = await Promise.all([
    prisma.team.create({
      data: {
        organizationId: organization.id,
        name: 'Platform',
        description: 'API, database and infrastructure.',
        members: { create: [{ userId: admin.id }, { userId: member.id }, { userId: owner.id }] },
      },
    }),
    prisma.team.create({
      data: {
        organizationId: organization.id,
        name: 'Product Design',
        description: 'Research, interface design and design system.',
        members: { create: [{ userId: designer.id }, { userId: owner.id }] },
      },
    }),
    prisma.team.create({
      data: {
        organizationId: organization.id,
        name: 'Customer Support',
        description: 'Onboarding, escalations and customer feedback.',
        members: { create: [{ userId: admin.id }, { userId: designer.id }] },
      },
    }),
  ]);

  const taskSeeds = [
    {
      title: 'Migrate the billing service to the new schema',
      description:
        'Move the billing tables onto the shared Postgres cluster and backfill the last 12 months of invoices.',
      teamId: platform.id,
      creatorId: admin.id,
      assigneeId: member.id,
      status: TaskStatus.IN_PROGRESS,
      priority: TaskPriority.URGENT,
      dueDate: days(2),
    },
    {
      title: 'Rate limit the public API',
      description: 'Add per-key limits and return a documented 429 payload.',
      teamId: platform.id,
      creatorId: admin.id,
      assigneeId: member.id,
      status: TaskStatus.TODO,
      priority: TaskPriority.HIGH,
      dueDate: days(6),
    },
    {
      title: 'Fix the timezone drift on scheduled reminders',
      description: 'Reminders fire an hour early for users outside UTC. Reproduce and add a regression test.',
      teamId: platform.id,
      creatorId: member.id,
      assigneeId: member.id,
      status: TaskStatus.IN_REVIEW,
      priority: TaskPriority.HIGH,
      dueDate: hours(20),
    },
    {
      title: 'Ship the onboarding checklist',
      description: 'Four-step checklist shown until the first task is created.',
      teamId: product.id,
      creatorId: owner.id,
      assigneeId: designer.id,
      status: TaskStatus.IN_PROGRESS,
      priority: TaskPriority.MEDIUM,
      dueDate: days(4),
    },
    {
      title: 'Audit colour contrast across the dashboard',
      description: 'Every badge and button needs to clear WCAG AA against its background.',
      teamId: product.id,
      creatorId: designer.id,
      assigneeId: designer.id,
      status: TaskStatus.TODO,
      priority: TaskPriority.MEDIUM,
      dueDate: days(9),
    },
    {
      title: 'Rewrite the empty states',
      description: 'Replace the placeholder copy with something that tells people what to do next.',
      teamId: product.id,
      creatorId: owner.id,
      assigneeId: null,
      status: TaskStatus.TODO,
      priority: TaskPriority.LOW,
      dueDate: null,
    },
    {
      title: 'Draft the escalation playbook',
      description: 'One page covering severity levels, who to page, and expected response times.',
      teamId: support.id,
      creatorId: admin.id,
      assigneeId: admin.id,
      status: TaskStatus.COMPLETED,
      priority: TaskPriority.MEDIUM,
      dueDate: days(-3),
      completedAt: days(-4),
    },
    {
      title: 'Reply to the Q3 enterprise feedback thread',
      description: 'Summarise the recurring requests and share them with product.',
      teamId: support.id,
      creatorId: admin.id,
      assigneeId: designer.id,
      // Deliberately overdue so the dashboard's overdue panel has content.
      status: TaskStatus.TODO,
      priority: TaskPriority.HIGH,
      dueDate: days(-2),
    },
    {
      title: 'Deprecate the v1 webhooks',
      description: 'Announce the timeline, then remove the endpoints after the notice period.',
      teamId: platform.id,
      creatorId: owner.id,
      assigneeId: admin.id,
      status: TaskStatus.CANCELLED,
      priority: TaskPriority.LOW,
      dueDate: days(30),
    },
    {
      title: 'Add keyboard shortcuts to the task list',
      description: 'j/k to move, e to edit, x to complete.',
      teamId: product.id,
      creatorId: designer.id,
      assigneeId: owner.id,
      status: TaskStatus.TODO,
      priority: TaskPriority.LOW,
      dueDate: days(14),
    },
    {
      title: 'Write the runbook for the nightly export',
      description: 'What the job does, how to tell it failed, and how to re-run it safely.',
      teamId: platform.id,
      creatorId: member.id,
      assigneeId: admin.id,
      status: TaskStatus.COMPLETED,
      priority: TaskPriority.MEDIUM,
      dueDate: days(-8),
      completedAt: days(-7),
    },
    {
      title: 'Prepare the demo script for Friday',
      description: 'Ten minutes, focused on collaboration and reminders.',
      teamId: null,
      creatorId: owner.id,
      assigneeId: owner.id,
      status: TaskStatus.TODO,
      priority: TaskPriority.URGENT,
      dueDate: hours(30),
    },
  ];

  const tasks = [];
  for (const seed of taskSeeds) {
    tasks.push(
      await prisma.task.create({
        data: { organizationId: organization.id, ...seed },
      }),
    );
  }

  await prisma.comment.createMany({
    data: [
      {
        taskId: tasks[0].id,
        userId: admin.id,
        content: 'The backfill script is ready. Can we run it against staging first?',
      },
      {
        taskId: tasks[0].id,
        userId: member.id,
        content: 'Running it tonight. I will post the row counts here when it finishes.',
      },
      {
        taskId: tasks[2].id,
        userId: member.id,
        content: 'Reproduced it: we were storing local time instead of UTC on the reminder row.',
      },
      {
        taskId: tasks[3].id,
        userId: designer.id,
        content: 'First pass of the checklist is in Figma, happy to walk through it.',
      },
      {
        taskId: tasks[7].id,
        userId: admin.id,
        content: 'This slipped past the due date. Ines, can you pick it up this week?',
      },
    ],
  });

  await prisma.activityLog.createMany({
    data: [
      {
        organizationId: organization.id,
        taskId: tasks[0].id,
        userId: admin.id,
        action: ActivityAction.TASK_CREATED,
        message: 'created this task',
      },
      {
        organizationId: organization.id,
        taskId: tasks[0].id,
        userId: admin.id,
        action: ActivityAction.TASK_ASSIGNED,
        message: 'assigned this task to Sofia Almeida',
      },
      {
        organizationId: organization.id,
        taskId: tasks[0].id,
        userId: member.id,
        action: ActivityAction.TASK_STATUS_CHANGED,
        message: 'moved this task from todo to in progress',
      },
      {
        organizationId: organization.id,
        taskId: tasks[2].id,
        userId: member.id,
        action: ActivityAction.TASK_STATUS_CHANGED,
        message: 'moved this task from in progress to in review',
      },
      {
        organizationId: organization.id,
        taskId: tasks[6].id,
        userId: admin.id,
        action: ActivityAction.TASK_COMPLETED,
        message: 'moved this task from in review to completed',
      },
      {
        organizationId: organization.id,
        userId: owner.id,
        action: ActivityAction.TEAM_CREATED,
        message: 'created the team "Platform"',
      },
      {
        organizationId: organization.id,
        userId: owner.id,
        action: ActivityAction.MEMBER_ADDED,
        message: 'added Tomas Nyland to the organization',
      },
    ],
  });

  await prisma.notification.createMany({
    data: [
      {
        userId: member.id,
        type: NotificationType.TASK_ASSIGNED,
        title: 'New task assigned to you',
        message: 'Marcus Webb assigned you "Migrate the billing service to the new schema".',
        link: `/tasks/${tasks[0].id}`,
        entityId: tasks[0].id,
      },
      {
        userId: member.id,
        type: NotificationType.TASK_COMMENTED,
        title: 'New comment',
        message: 'Marcus Webb commented on "Migrate the billing service to the new schema".',
        link: `/tasks/${tasks[0].id}`,
        entityId: tasks[0].id,
      },
      {
        userId: designer.id,
        type: NotificationType.TASK_OVERDUE,
        title: 'Task is overdue',
        message: '"Reply to the Q3 enterprise feedback thread" passed its due date.',
        link: `/tasks/${tasks[7].id}`,
        entityId: tasks[7].id,
      },
      {
        userId: owner.id,
        type: NotificationType.TASK_COMPLETED,
        title: 'Task completed',
        message: 'Marcus Webb completed "Draft the escalation playbook".',
        link: `/tasks/${tasks[6].id}`,
        entityId: tasks[6].id,
        isRead: true,
        readAt: new Date(),
      },
      {
        userId: owner.id,
        type: NotificationType.MEMBER_ADDED,
        title: `Added to ${ORG_NAME}`,
        message: 'Ines Castillo joined the organization.',
        link: `/organizations/${organization.id}/members`,
        entityId: organization.id,
      },
    ],
  });

  console.log('');
  console.log(`  Organization : ${organization.name} (${organization.id})`);
  console.log(`  Teams        : ${[platform, product, support].map((t) => t.name).join(', ')}`);
  console.log(`  Tasks        : ${tasks.length}`);
  console.log('');
  console.log('  Demo accounts — all use the same password');
  console.log(`  password: ${DEMO_PASSWORD}`);
  console.log('');
  console.log('    owner@example.com     OWNER    full access');
  console.log('    admin@example.com     ADMIN    manages members, teams and every task');
  console.log('    member@example.com    MEMBER   creates tasks, comments, uploads files');
  console.log('    viewer@example.com    VIEWER   read-only');
  console.log('    designer@example.com  MEMBER   second member account');
  console.log('');
  console.log('Seed complete.');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

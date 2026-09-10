import fs from 'fs';
import path from 'path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { env } from '../src/config/env';
import { prisma } from '../src/lib/prisma';
import { reminderQueue } from '../src/queues/reminder.queue';
import { processReminder } from '../src/workers/reminder.worker';
import { app, auth, resetDatabase, seedOrgWithRoles } from './helpers';

async function createTaskFor(organizationId: string, token: string, body = {}) {
  const response = await request(app)
    .post(`/api/organizations/${organizationId}/tasks`)
    .set(...auth(token))
    .send({ title: 'A task worth discussing', ...body })
    .expect(201);
  return response.body.data.id as string;
}

describe('Comments', () => {
  beforeEach(resetDatabase);
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('adds a comment with its author attached', async () => {
    const { organizationId, member } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);

    const response = await request(app)
      .post(`/api/tasks/${taskId}/comments`)
      .set(...auth(member.accessToken))
      .send({ content: 'I will pick this up tomorrow.' })
      .expect(201);

    expect(response.body.data.content).toBe('I will pick this up tomorrow.');
    expect(response.body.data.user.id).toBe(member.id);
  });

  it('rejects an empty comment', async () => {
    const { organizationId, member } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);

    await request(app)
      .post(`/api/tasks/${taskId}/comments`)
      .set(...auth(member.accessToken))
      .send({ content: '   ' })
      .expect(422);
  });

  it('forbids a VIEWER from commenting', async () => {
    const { organizationId, member, viewer } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);

    await request(app)
      .post(`/api/tasks/${taskId}/comments`)
      .set(...auth(viewer.accessToken))
      .send({ content: 'Viewers are read only.' })
      .expect(403);
  });

  it('notifies the task creator when somebody else comments', async () => {
    const { organizationId, admin, member } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, admin.accessToken);

    await request(app)
      .post(`/api/tasks/${taskId}/comments`)
      .set(...auth(member.accessToken))
      .send({ content: 'A question about this task.' })
      .expect(201);

    const notifications = await prisma.notification.findMany({ where: { userId: admin.id } });
    expect(notifications.some((n) => n.type === 'TASK_COMMENTED')).toBe(true);
  });

  it('does not notify the commenter about their own comment', async () => {
    const { organizationId, member } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);

    await request(app)
      .post(`/api/tasks/${taskId}/comments`)
      .set(...auth(member.accessToken))
      .send({ content: 'Talking to myself.' })
      .expect(201);

    const notifications = await prisma.notification.findMany({
      where: { userId: member.id, type: 'TASK_COMMENTED' },
    });
    expect(notifications).toHaveLength(0);
  });

  it('lets the author edit their own comment', async () => {
    const { organizationId, member } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);
    const comment = await request(app)
      .post(`/api/tasks/${taskId}/comments`)
      .set(...auth(member.accessToken))
      .send({ content: 'First draft.' })
      .expect(201);

    const updated = await request(app)
      .patch(`/api/comments/${comment.body.data.id}`)
      .set(...auth(member.accessToken))
      .send({ content: 'Second draft.' })
      .expect(200);

    expect(updated.body.data.content).toBe('Second draft.');
  });

  it('stops an ADMIN from editing somebody else\'s comment', async () => {
    const { organizationId, admin, member } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);
    const comment = await request(app)
      .post(`/api/tasks/${taskId}/comments`)
      .set(...auth(member.accessToken))
      .send({ content: 'My words, not theirs.' })
      .expect(201);

    // Moderation covers deletion, never rewriting what somebody said.
    await request(app)
      .patch(`/api/comments/${comment.body.data.id}`)
      .set(...auth(admin.accessToken))
      .send({ content: 'Rewritten by an admin.' })
      .expect(403);
  });

  it('lets an ADMIN moderate somebody else\'s comment away', async () => {
    const { organizationId, admin, member } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);
    const comment = await request(app)
      .post(`/api/tasks/${taskId}/comments`)
      .set(...auth(member.accessToken))
      .send({ content: 'Something that needs moderating.' })
      .expect(201);

    await request(app)
      .delete(`/api/comments/${comment.body.data.id}`)
      .set(...auth(admin.accessToken))
      .expect(200);

    expect(await prisma.comment.findUnique({ where: { id: comment.body.data.id } })).toBeNull();
  });

  it('stops a plain MEMBER from deleting somebody else\'s comment', async () => {
    const { organizationId, admin, member } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, admin.accessToken);
    const comment = await request(app)
      .post(`/api/tasks/${taskId}/comments`)
      .set(...auth(admin.accessToken))
      .send({ content: 'An admin comment.' })
      .expect(201);

    await request(app)
      .delete(`/api/comments/${comment.body.data.id}`)
      .set(...auth(member.accessToken))
      .expect(403);
  });
});

describe('Attachments', () => {
  beforeEach(resetDatabase);
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('uploads a file and stores its metadata', async () => {
    const { organizationId, member } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);

    const response = await request(app)
      .post(`/api/tasks/${taskId}/attachments`)
      .set(...auth(member.accessToken))
      .attach('file', Buffer.from('specification contents'), 'spec.txt')
      .expect(201);

    expect(response.body.data.originalName).toBe('spec.txt');
    expect(response.body.data.mimeType).toBe('text/plain');
    expect(response.body.data.size).toBeGreaterThan(0);
    // The stored name must differ from the original so uploads cannot collide.
    expect(response.body.data.storedName).not.toBe('spec.txt');
  });

  it('gives every upload a unique stored name', async () => {
    const { organizationId, member } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);

    const upload = () =>
      request(app)
        .post(`/api/tasks/${taskId}/attachments`)
        .set(...auth(member.accessToken))
        .attach('file', Buffer.from('same contents'), 'same-name.txt')
        .expect(201);

    const first = await upload();
    const second = await upload();

    expect(first.body.data.storedName).not.toBe(second.body.data.storedName);
  });

  it('rejects a disallowed file type', async () => {
    const { organizationId, member } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);

    await request(app)
      .post(`/api/tasks/${taskId}/attachments`)
      .set(...auth(member.accessToken))
      .attach('file', Buffer.from('MZ binary'), 'malware.exe')
      .expect(400);
  });

  it('forbids a VIEWER from uploading', async () => {
    const { organizationId, member, viewer } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);

    await request(app)
      .post(`/api/tasks/${taskId}/attachments`)
      .set(...auth(viewer.accessToken))
      .attach('file', Buffer.from('nope'), 'notes.txt')
      .expect(403);
  });

  it('downloads the file under its original name', async () => {
    const { organizationId, member } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);
    const uploaded = await request(app)
      .post(`/api/tasks/${taskId}/attachments`)
      .set(...auth(member.accessToken))
      .attach('file', Buffer.from('downloadable contents'), 'report.txt')
      .expect(201);

    const response = await request(app)
      .get(`/api/attachments/${uploaded.body.data.id}/download`)
      .set(...auth(member.accessToken))
      .expect(200);

    expect(response.headers['content-disposition']).toContain('report.txt');
    expect(response.text).toBe('downloadable contents');
  });

  it('refuses a download to somebody outside the organization', async () => {
    const { organizationId, member, outsider } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);
    const uploaded = await request(app)
      .post(`/api/tasks/${taskId}/attachments`)
      .set(...auth(member.accessToken))
      .attach('file', Buffer.from('private'), 'private.txt')
      .expect(201);

    await request(app)
      .get(`/api/attachments/${uploaded.body.data.id}/download`)
      .set(...auth(outsider.accessToken))
      .expect(404);
  });

  it('removes the row and the file on delete', async () => {
    const { organizationId, member } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);
    const uploaded = await request(app)
      .post(`/api/tasks/${taskId}/attachments`)
      .set(...auth(member.accessToken))
      .attach('file', Buffer.from('temporary'), 'temp.txt')
      .expect(201);

    const storedPath = path.resolve(env.uploadDir, uploaded.body.data.storedName);
    expect(fs.existsSync(storedPath)).toBe(true);

    await request(app)
      .delete(`/api/attachments/${uploaded.body.data.id}`)
      .set(...auth(member.accessToken))
      .expect(200);

    expect(await prisma.attachment.findUnique({ where: { id: uploaded.body.data.id } })).toBeNull();
    expect(fs.existsSync(storedPath)).toBe(false);
  });

  it('stops a MEMBER from deleting somebody else\'s upload', async () => {
    const { organizationId, admin, member } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, admin.accessToken);
    const uploaded = await request(app)
      .post(`/api/tasks/${taskId}/attachments`)
      .set(...auth(admin.accessToken))
      .attach('file', Buffer.from('admin upload'), 'admin.txt')
      .expect(201);

    await request(app)
      .delete(`/api/attachments/${uploaded.body.data.id}`)
      .set(...auth(member.accessToken))
      .expect(403);
  });
});

describe('Notifications', () => {
  beforeEach(resetDatabase);
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('lists only the caller\'s own notifications', async () => {
    const { organizationId, admin, member } = await seedOrgWithRoles();
    await request(app)
      .post(`/api/organizations/${organizationId}/tasks`)
      .set(...auth(admin.accessToken))
      .send({ title: 'Assigned work', assigneeId: member.id })
      .expect(201);

    const mine = await request(app)
      .get('/api/notifications')
      .set(...auth(member.accessToken))
      .expect(200);
    const theirs = await request(app)
      .get('/api/notifications')
      .set(...auth(admin.accessToken))
      .expect(200);

    expect(mine.body.data.length).toBeGreaterThan(0);
    expect(theirs.body.data).toHaveLength(0);
  });

  it('reports the unread count', async () => {
    const { organizationId, admin, member } = await seedOrgWithRoles();
    await request(app)
      .post(`/api/organizations/${organizationId}/tasks`)
      .set(...auth(admin.accessToken))
      .send({ title: 'Assigned work', assigneeId: member.id })
      .expect(201);

    const response = await request(app)
      .get('/api/notifications/unread-count')
      .set(...auth(member.accessToken))
      .expect(200);

    expect(response.body.data.count).toBe(1);
  });

  it('marks one notification as read', async () => {
    const { organizationId, admin, member } = await seedOrgWithRoles();
    await request(app)
      .post(`/api/organizations/${organizationId}/tasks`)
      .set(...auth(admin.accessToken))
      .send({ title: 'Assigned work', assigneeId: member.id })
      .expect(201);

    const list = await request(app)
      .get('/api/notifications')
      .set(...auth(member.accessToken))
      .expect(200);

    await request(app)
      .patch(`/api/notifications/${list.body.data[0].id}/read`)
      .set(...auth(member.accessToken))
      .expect(200);

    const count = await request(app)
      .get('/api/notifications/unread-count')
      .set(...auth(member.accessToken))
      .expect(200);
    expect(count.body.data.count).toBe(0);
  });

  it('cannot mark another user\'s notification as read', async () => {
    const { organizationId, admin, member } = await seedOrgWithRoles();
    await request(app)
      .post(`/api/organizations/${organizationId}/tasks`)
      .set(...auth(admin.accessToken))
      .send({ title: 'Assigned work', assigneeId: member.id })
      .expect(201);

    const target = await prisma.notification.findFirst({ where: { userId: member.id } });

    // The write is scoped by userId, so the admin's attempt changes nothing.
    await request(app)
      .patch(`/api/notifications/${target!.id}/read`)
      .set(...auth(admin.accessToken))
      .expect(200);

    const unchanged = await prisma.notification.findUnique({ where: { id: target!.id } });
    expect(unchanged?.isRead).toBe(false);
  });

  it('marks every notification as read', async () => {
    const { organizationId, admin, member } = await seedOrgWithRoles();
    for (const title of ['First job', 'Second job', 'Third job']) {
      await request(app)
        .post(`/api/organizations/${organizationId}/tasks`)
        .set(...auth(admin.accessToken))
        .send({ title, assigneeId: member.id })
        .expect(201);
    }

    const response = await request(app)
      .patch('/api/notifications/read-all')
      .set(...auth(member.accessToken))
      .expect(200);

    expect(response.body.data.updated).toBe(3);
    expect(await prisma.notification.count({ where: { userId: member.id, isRead: false } })).toBe(0);
  });

  it('filters to unread only', async () => {
    const { organizationId, admin, member } = await seedOrgWithRoles();
    await request(app)
      .post(`/api/organizations/${organizationId}/tasks`)
      .set(...auth(admin.accessToken))
      .send({ title: 'Assigned work', assigneeId: member.id })
      .expect(201);
    await prisma.notification.updateMany({
      where: { userId: member.id },
      data: { isRead: true, readAt: new Date() },
    });

    const response = await request(app)
      .get('/api/notifications?isRead=false')
      .set(...auth(member.accessToken))
      .expect(200);

    expect(response.body.data).toHaveLength(0);
  });
});

describe('Reminders and the BullMQ pipeline', () => {
  beforeEach(async () => {
    await resetDatabase();
    await reminderQueue.drain(true).catch(() => undefined);
  });

  afterAll(async () => {
    await reminderQueue.close().catch(() => undefined);
    await prisma.$disconnect();
  });

  it('schedules a reminder from an offset before the due date', async () => {
    const { organizationId, member } = await seedOrgWithRoles();
    const dueDate = new Date(Date.now() + 3 * 3_600_000).toISOString();
    const taskId = await createTaskFor(organizationId, member.accessToken, { dueDate });

    const response = await request(app)
      .post(`/api/tasks/${taskId}/reminders`)
      .set(...auth(member.accessToken))
      .send({ offsetMinutes: 60 })
      .expect(201);

    expect(response.body.data.status).toBe('PENDING');

    const expected = new Date(dueDate).getTime() - 60 * 60_000;
    expect(new Date(response.body.data.reminderTime).getTime()).toBe(expected);
  });

  it('enqueues a delayed job in Redis', async () => {
    const { organizationId, member } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);

    const response = await request(app)
      .post(`/api/tasks/${taskId}/reminders`)
      .set(...auth(member.accessToken))
      .send({ reminderTime: new Date(Date.now() + 3_600_000).toISOString() })
      .expect(201);

    const job = await reminderQueue.getJob(`reminder-${response.body.data.id}`);
    expect(job).toBeTruthy();
    expect(job?.data.reminderId).toBe(response.body.data.id);
  });

  it('rejects an offset when the task has no due date', async () => {
    const { organizationId, member } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);

    await request(app)
      .post(`/api/tasks/${taskId}/reminders`)
      .set(...auth(member.accessToken))
      .send({ offsetMinutes: 30 })
      .expect(400);
  });

  it('rejects a reminder in the past', async () => {
    const { organizationId, member } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);

    await request(app)
      .post(`/api/tasks/${taskId}/reminders`)
      .set(...auth(member.accessToken))
      .send({ reminderTime: new Date(Date.now() - 60_000).toISOString() })
      .expect(400);
  });

  it('delivers a notification when the worker processes the job', async () => {
    const { organizationId, member } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);

    const created = await request(app)
      .post(`/api/tasks/${taskId}/reminders`)
      .set(...auth(member.accessToken))
      .send({ reminderTime: new Date(Date.now() + 3_600_000).toISOString(), note: 'Stand-up prep' })
      .expect(201);

    const reminderId = created.body.data.id;
    const job = await reminderQueue.getJob(`reminder-${reminderId}`);

    // Run the worker handler directly rather than waiting out the real delay.
    await processReminder(job!);

    const notification = await prisma.notification.findFirst({
      where: { userId: member.id, type: 'REMINDER' },
    });
    expect(notification).not.toBeNull();
    expect(notification?.message).toContain('Stand-up prep');

    const reminder = await prisma.reminder.findUnique({ where: { id: reminderId } });
    expect(reminder?.status).toBe('SENT');
    expect(reminder?.sentAt).not.toBeNull();
  });

  it('skips a reminder whose task was deleted', async () => {
    const { organizationId, member } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);
    const created = await request(app)
      .post(`/api/tasks/${taskId}/reminders`)
      .set(...auth(member.accessToken))
      .send({ reminderTime: new Date(Date.now() + 3_600_000).toISOString() })
      .expect(201);

    const job = await reminderQueue.getJob(`reminder-${created.body.data.id}`);
    await prisma.task.delete({ where: { id: taskId } });

    // The reminder cascaded away with the task, so the job must exit quietly.
    await expect(processReminder(job!)).resolves.toBeUndefined();
  });

  it('cancels the queued job when a reminder is deleted', async () => {
    const { organizationId, member } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);
    const created = await request(app)
      .post(`/api/tasks/${taskId}/reminders`)
      .set(...auth(member.accessToken))
      .send({ reminderTime: new Date(Date.now() + 3_600_000).toISOString() })
      .expect(201);

    await request(app)
      .delete(`/api/reminders/${created.body.data.id}`)
      .set(...auth(member.accessToken))
      .expect(200);

    expect(await reminderQueue.getJob(`reminder-${created.body.data.id}`)).toBeUndefined();
  });

  it('stops one user removing another user\'s reminder', async () => {
    const { organizationId, member, admin } = await seedOrgWithRoles();
    const taskId = await createTaskFor(organizationId, member.accessToken);
    const created = await request(app)
      .post(`/api/tasks/${taskId}/reminders`)
      .set(...auth(member.accessToken))
      .send({ reminderTime: new Date(Date.now() + 3_600_000).toISOString() })
      .expect(201);

    await request(app)
      .delete(`/api/reminders/${created.body.data.id}`)
      .set(...auth(admin.accessToken))
      .expect(403);
  });
});

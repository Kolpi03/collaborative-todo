import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env';
import { logger } from '../lib/logger';

let transporter: Transporter | null = null;

/**
 * Email is optional in development. When `SMTP_HOST` is blank the message is
 * logged instead of sent, so the reminder pipeline still completes end to end
 * without a mail server. Point `SMTP_HOST`/`SMTP_PORT` at MailHog or Mailpit to
 * see real messages.
 */
function getTransporter(): Transporter | null {
  if (!env.emailEnabled) return null;
  if (transporter) return transporter;

  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
  });

  return transporter;
}

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export async function sendMail(message: MailMessage): Promise<boolean> {
  const active = getTransporter();

  if (!active) {
    logger.info(`[email disabled] would send "${message.subject}" to ${message.to}`);
    return false;
  }

  try {
    await active.sendMail({ from: env.SMTP_FROM, ...message });
    logger.info(`Email "${message.subject}" sent to ${message.to}`);
    return true;
  } catch (error) {
    // A mail failure must never fail the job that triggered it.
    logger.error(`Failed to send email to ${message.to}`, error);
    return false;
  }
}

export function renderReminderEmail(params: {
  userName: string;
  taskTitle: string;
  dueDate: Date | null;
  taskUrl: string;
}): MailMessage & { to: string } {
  const due = params.dueDate ? params.dueDate.toUTCString() : 'No due date set';
  const text = [
    `Hi ${params.userName},`,
    '',
    `Reminder for your task: ${params.taskTitle}`,
    `Due: ${due}`,
    '',
    `Open the task: ${params.taskUrl}`,
  ].join('\n');

  return {
    to: '',
    subject: `Reminder: ${params.taskTitle}`,
    text,
    html: `<p>Hi ${params.userName},</p>
<p>Reminder for your task: <strong>${params.taskTitle}</strong></p>
<p>Due: ${due}</p>
<p><a href="${params.taskUrl}">Open the task</a></p>`,
  };
}

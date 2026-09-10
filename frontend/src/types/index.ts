export type OrgRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'COMPLETED' | 'CANCELLED';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export const TASK_STATUSES: TaskStatus[] = [
  'TODO',
  'IN_PROGRESS',
  'IN_REVIEW',
  'COMPLETED',
  'CANCELLED',
];
export const TASK_PRIORITIES: TaskPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
export const ASSIGNABLE_ROLES: OrgRole[] = ['ADMIN', 'MEMBER', 'VIEWER'];

export interface User {
  id: string;
  email: string;
  name: string;
  avatarColor: string;
  jobTitle: string | null;
  timezone: string;
  createdAt: string;
  updatedAt: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  ownerId: string;
  role: OrgRole;
  createdAt: string;
  updatedAt: string;
  owner?: User;
  counts?: { members: number; teams: number; tasks: number };
  permissions?: string[];
}

export interface OrganizationMember {
  id: string;
  role: OrgRole;
  joinedAt: string;
  organizationId: string;
  user: User;
}

export interface Invitation {
  id: string;
  email: string;
  role: OrgRole;
  status: string;
  expiresAt: string;
  createdAt: string;
  invitedBy: User;
}

export interface Team {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
  members: { id: string; joinedAt: string; user: User }[];
  _count?: { tasks: number; members: number };
}

export interface Task {
  id: string;
  organizationId: string;
  teamId: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  creator: User;
  assignee: User | null;
  team: { id: string; name: string } | null;
  _count?: { comments: number; attachments: number; reminders: number };
}

export interface Comment {
  id: string;
  taskId: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  user: User;
}

export interface Attachment {
  id: string;
  taskId: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  size: number;
  createdAt: string;
  uploadedById: string;
  uploadedBy: User;
}

export interface Reminder {
  id: string;
  taskId: string;
  userId: string;
  reminderTime: string;
  status: 'PENDING' | 'SENT' | 'CANCELLED' | 'FAILED';
  note: string | null;
  createdAt: string;
}

export interface ActivityEntry {
  id: string;
  action: string;
  message: string;
  createdAt: string;
  user: User;
  task?: { id: string; title: string } | null;
}

export interface TaskDetail extends Task {
  comments: Comment[];
  attachments: Attachment[];
  reminders: Reminder[];
  activity: ActivityEntry[];
  organization: { id: string; name: string };
  viewerRole: OrgRole;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  entityId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface DashboardStats {
  total: number;
  todo: number;
  inProgress: number;
  inReview: number;
  completed: number;
  cancelled: number;
  overdue: number;
  dueToday: number;
  highPriority: number;
  assignedToMe: number;
  completionRate: number;
  unreadNotifications: number;
}

export interface DashboardData {
  stats: DashboardStats;
  recentTasks: Task[];
  upcomingDeadlines: Task[];
  recentActivity: ActivityEntry[];
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface TaskFilters {
  status?: TaskStatus[];
  priority?: TaskPriority[];
  assigneeId?: string;
  teamId?: string;
  search?: string;
  overdue?: boolean;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

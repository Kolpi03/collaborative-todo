# Database

PostgreSQL 16, accessed through Prisma 6. Thirteen models and seven enums.

The authoritative definition is [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma);
the SQL is in `backend/prisma/migrations/`.

---

## Entity relationships

```
User ──┬──< OrganizationMember >── Organization ──< Team ──< TeamMember >── User
       │                                │            │
       ├──< RefreshToken                │            │
       ├──< Notification                │            │
       │                                └──< Task >──┘
       │                                     │
       │                                     ├──< Comment >── User
       │                                     ├──< Attachment >── User
       │                                     ├──< Reminder >── User
       │                                     └──< ActivityLog >── User
       │
       └──< Invitation >── Organization
```

A user belongs to many organizations, each with its own role. Teams live inside
exactly one organization. Tasks belong to an organization and *optionally* to a
team.

---

## Enums

| Enum | Values |
|---|---|
| `OrgRole` | `OWNER`, `ADMIN`, `MEMBER`, `VIEWER` |
| `TaskStatus` | `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `COMPLETED`, `CANCELLED` |
| `TaskPriority` | `LOW`, `MEDIUM`, `HIGH`, `URGENT` |
| `ReminderStatus` | `PENDING`, `SENT`, `CANCELLED`, `FAILED` |
| `InvitationStatus` | `PENDING`, `ACCEPTED`, `REVOKED`, `EXPIRED` |
| `NotificationType` | 10 values — see the schema |
| `ActivityAction` | 21 values — see the schema |

**Declaration order is load-bearing.** PostgreSQL sorts enum columns by the order
values are declared, so `TaskPriority` is declared weakest-to-strongest and
`TaskStatus` in workflow order. `ORDER BY priority DESC` therefore returns
URGENT first with no `CASE` expression, and status sorting follows the workflow
rather than the alphabet.

Adding a value in the middle later requires a migration that recreates the type.
Appending is cheap; inserting is not.

---

## Tables

### `users`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | PK |
| `email` | text | Unique, indexed |
| `passwordHash` | text | bcrypt, 12 rounds — never plaintext |
| `name` | text | |
| `avatarColor` | text | Stable colour for initials avatars |
| `jobTitle` | text? | |
| `timezone` | text | Defaults to `UTC` |
| `isActive` | bool | Checked on every request, so deactivation is immediate |

### `refresh_tokens`

| Column | Type | Notes |
|---|---|---|
| `tokenHash` | text | Unique. SHA-256 of the token; the token itself is never stored |
| `expiresAt` | timestamp | Indexed for cleanup |
| `revokedAt` | timestamp? | Set on rotation, logout and password change |
| `userAgent`, `ipAddress` | text? | Session context |

A dump of this table yields nothing usable — only digests.

### `organizations`

`slug` is unique and generated from the name with a short random suffix, so two
organizations can share a display name without colliding.

### `organization_members`

The join table carrying `role`. **`(organizationId, userId)` is unique**, so a
user cannot join twice. Indexed on `userId` (for "my organizations") and on
`(organizationId, role)` (for member lists).

Every authorization check in the application resolves through this table.

### `teams` / `team_members`

`(organizationId, name)` is unique — team names are unique within their
organization, not globally. `(teamId, userId)` is unique.

Team membership being a subset of organization membership is enforced in the
service layer on every write path, because a foreign key alone cannot express it.

### `tasks`

| Column | Notes |
|---|---|
| `teamId` | Nullable — a task need not belong to a team |
| `assigneeId` | Nullable — unassigned is a valid state |
| `status`, `priority` | Enums with defaults |
| `dueDate` | Nullable |
| `completedAt` | **Derived from `status` on the server**, never trusted from the client |

Indexes are composite and lead with `organizationId`, because every query is
already scoped to one organization:

```
(organizationId, status)     (organizationId, priority)
(organizationId, dueDate)    assigneeId
teamId                       creatorId                    createdAt
```

### `comments`

Indexed on `(taskId, createdAt)` — comments are always read in order for one
task, so the index serves both the filter and the sort.

### `attachments`

| Column | Notes |
|---|---|
| `originalName` | What the user uploaded; used for downloads |
| `storedName` | Unique, randomly generated — the original name never touches the filesystem |
| `mimeType`, `size` | Validated before the row is written |
| `path` | Stored name only, so remounting the upload directory does not invalidate rows |

Separating the two names prevents collisions and path-traversal via crafted
filenames.

### `reminders`

`jobId` records the BullMQ job. Indexed on `(status, reminderTime)` so worker
boot can find pending reminders cheaply.

### `notifications`

Indexed on `(userId, isRead)` for the unread badge and `(userId, createdAt)` for
the feed.

### `activity_logs`

Append-only audit trail with a `metadata` JSONB column holding before/after
values. Indexed on `(organizationId, createdAt)` and `(taskId, createdAt)`.

One entry is written per *field* that changed, not one per request — so a task
timeline reads as history rather than a column of "updated task".

### `invitations`

`(organizationId, email)` is unique, so re-inviting updates the existing row
rather than creating duplicates.

---

## Referential actions

| Relation | On delete | Reasoning |
|---|---|---|
| Organization → members, teams, tasks | `CASCADE` | Nothing survives its organization |
| Task → comments, attachments, reminders | `CASCADE` | Meaningless without their task |
| **Team → tasks** | **`SET NULL`** | Work outlives the org chart |
| **Assignee → tasks** | **`SET NULL`** | A task survives the person leaving |
| User → own comments, attachments | `CASCADE` | Removed with the account |

The two `SET NULL` cases are the interesting ones. Cascading either would delete
real work as a side effect of an administrative change.

---

## Ordering constraints

Two operations must happen in a specific order:

1. **Organization creation.** The organization row and its owner's
   `organization_members` row are written in one transaction. A crash between
   them would leave an organization nobody could open.

2. **Task deletion.** The `ActivityLog` entry is written *before* the task is
   deleted, because `ActivityLog.taskId` cascades. Recording afterwards would
   immediately orphan the entry.

---

## Migrations

```bash
cd backend
npx prisma migrate dev --name describe_change   # create
npx prisma migrate deploy                       # apply (used in Docker)
npx prisma migrate status                       # inspect
npx prisma migrate reset                        # drop, re-migrate, re-seed
```

`migrate deploy` runs automatically when the backend container starts, so the
schema is in place before the API accepts traffic.

---

## Seed data

`npm run seed` creates:

- 5 users covering every role
- 1 organization (*Northwind Labs*)
- 3 teams with overlapping membership
- 12 tasks spanning every status and priority, including one deliberately
  overdue and one due within the day so the dashboard has something to show
- comments, activity entries and notifications, some already read

The script deletes the demo users first — which cascades — so it is idempotent
and safe to re-run.

---

## Inspecting the data

```bash
npx prisma studio                                  # GUI on :5555
docker compose exec postgres psql -U collabtodo -d collabtodo
```

Useful queries:

```sql
-- Who is in which organization, with their role
SELECT o.name, u.email, m.role
FROM organization_members m
JOIN users u ON u.id = m."userId"
JOIN organizations o ON o.id = m."organizationId"
ORDER BY o.name, m.role;

-- Open tasks past their due date
SELECT title, status, priority, "dueDate"
FROM tasks
WHERE "dueDate" < NOW()
  AND status NOT IN ('COMPLETED', 'CANCELLED');

-- Confirm the query planner uses the composite index
EXPLAIN ANALYZE
SELECT * FROM tasks
WHERE "organizationId" = '...' AND status = 'TODO';
```

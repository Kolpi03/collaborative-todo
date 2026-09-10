# API reference

Base URL: `http://localhost:4000/api`

Interactive Swagger UI is served by the running backend at
**`/api/docs`**, with the raw OpenAPI 3 document at `/api/docs.json`. This page
covers the conventions those endpoints share — read it once and the reference
becomes self-explanatory.

---

## Response envelope

Every response, success or failure, uses one shape. Clients need one parser.

**Success**

```json
{
  "success": true,
  "message": "OK",
  "data": { }
}
```

**Paginated success** adds `meta`:

```json
{
  "success": true,
  "message": "OK",
  "data": [ ],
  "meta": {
    "page": 2,
    "limit": 20,
    "total": 64,
    "totalPages": 4,
    "hasNextPage": true,
    "hasPreviousPage": true
  }
}
```

**Failure**

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    { "field": "email", "message": "Enter a valid email address" }
  ]
}
```

`errors` is always present, usually empty. It is populated for validation
failures, where each entry maps to a form field. Stack traces appear only
outside production.

---

## Status codes

| Code | Meaning here |
|---|---|
| `200` | Success |
| `201` | Created |
| `400` | Malformed request, or a rule the schema cannot express (assignee not in the team) |
| `401` | Missing, invalid or expired access token |
| `403` | Authenticated, but your role forbids this action |
| `404` | Not found — **or** you are not a member of the organization that owns it |
| `409` | Conflict: duplicate email, team name, or an existing member |
| `413` | Upload exceeds `MAX_FILE_SIZE` |
| `422` | Zod validation failed; see `errors` |
| `429` | Rate limit exceeded |
| `500` | Unexpected server error |

**The 403 / 404 distinction matters.** Requesting a resource in an organization
you do not belong to returns **404**, not 403 — a 403 would confirm the ID
exists and allow enumeration. Once membership is established, 403 is used
normally.

---

## Authentication

```
Authorization: Bearer <accessToken>
```

Access tokens last 15 minutes. Refresh tokens last 7 days, are opaque random
strings stored as SHA-256 digests, and are **rotated on every use** — presenting
one twice fails.

```bash
# Sign in
curl -X POST http://localhost:4000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"owner@example.com","password":"Password123!"}'

# Use the token
curl http://localhost:4000/api/auth/me \
  -H "Authorization: Bearer $ACCESS_TOKEN"

# Refresh when it expires
curl -X POST http://localhost:4000/api/auth/refresh \
  -H 'Content-Type: application/json' \
  -d '{"refreshToken":"..."}'
```

The refresh token is also set as an httpOnly cookie for browsers, and returned
in the body for non-browser clients.

Changing your password revokes every refresh token, signing out all devices.

---

## Endpoints

### Auth

| Method | Path | Auth | Notes |
|---|---|---|---|
| `POST` | `/auth/register` | — | Rate limited |
| `POST` | `/auth/login` | — | Rate limited |
| `POST` | `/auth/refresh` | — | Rotates the token |
| `POST` | `/auth/logout` | — | Revokes the presented token |
| `GET` | `/auth/me` | ✓ | Current user |
| `PATCH` | `/auth/me` | ✓ | Name, job title, timezone, avatar colour |
| `PATCH` | `/auth/change-password` | ✓ | Revokes all sessions |

### Organizations

| Method | Path | Permission |
|---|---|---|
| `GET` | `/organizations` | any |
| `POST` | `/organizations` | any — creator becomes `OWNER` |
| `GET` | `/organizations/:id` | `org:view` |
| `PATCH` | `/organizations/:id` | `org:update` |
| `DELETE` | `/organizations/:id` | `OWNER` only |
| `GET` | `/organizations/:id/dashboard` | `org:view` |
| `GET` | `/organizations/:id/activity` | `org:view` |

### Members

| Method | Path | Permission |
|---|---|---|
| `GET` | `/organizations/:id/members` | `member:view` |
| `POST` | `/organizations/:id/members/invite` | `member:invite` |
| `PATCH` | `/organizations/:id/members/:memberId` | `member:change-role` |
| `DELETE` | `/organizations/:id/members/:memberId` | `member:remove` |

Inviting an email that already has an account adds that person immediately
(`data.type === "member"`). An unknown email creates a pending invitation
(`data.type === "invitation"`).

Two guards apply to role changes: you cannot grant a role at or above your own,
and the `OWNER` role cannot be changed or removed through this route.

### Teams

| Method | Path | Permission |
|---|---|---|
| `GET` | `/organizations/:id/teams` | `team:view` |
| `POST` | `/organizations/:id/teams` | `team:create` |
| `GET` | `/teams/:teamId` | `team:view` |
| `PATCH` | `/teams/:teamId` | `team:update` |
| `DELETE` | `/teams/:teamId` | `team:delete` |
| `GET` | `/teams/:teamId/tasks` | `task:view` |
| `POST` | `/teams/:teamId/members` | `team:manage-members` |
| `DELETE` | `/teams/:teamId/members/:userId` | `team:manage-members` |

Adding someone who is not in the organization returns `400`. Deleting a team
keeps its tasks and clears their `teamId`.

### Tasks

| Method | Path | Permission |
|---|---|---|
| `GET` | `/organizations/:id/tasks` | `task:view` |
| `POST` | `/organizations/:id/tasks` | `task:create` |
| `GET` | `/tasks/:taskId` | `task:view` |
| `PATCH` | `/tasks/:taskId` | `task:update` + ownership |
| `DELETE` | `/tasks/:taskId` | `task:delete` or creator |
| `GET` | `/tasks/:taskId/activity` | `task:view` |

`GET /tasks/:taskId` returns the task with its comments, attachments, reminders,
activity and your `viewerRole` in one response, so the detail page needs a single
request.

A `MEMBER` may only edit tasks they created or are assigned to. Assigning to
somebody else additionally requires `task:assign`. `completedAt` is derived from
`status` by the server and ignored if sent.

### Filtering

All filtering, search, sorting and pagination run in PostgreSQL.

| Parameter | Example | Notes |
|---|---|---|
| `status` | `TODO,IN_PROGRESS` | Comma-separated |
| `priority` | `HIGH,URGENT` | Comma-separated |
| `assigneeId` | a UUID, or `unassigned` | Sentinel means `IS NULL` |
| `teamId` | a UUID, or `none` | Sentinel means `IS NULL` |
| `search` | `billing` | Case-insensitive, title and description |
| `dueBefore` / `dueAfter` | ISO 8601 | Due-date window |
| `overdue` | `true` | Past due **and** not completed or cancelled |
| `sortBy` | `dueDate` | `createdAt`, `updatedAt`, `dueDate`, `priority`, `title`, `status` |
| `sortOrder` | `desc` | `asc` or `desc` |
| `page` / `limit` | `2` / `20` | `limit` caps at 100 |

```bash
# Urgent and high-priority open work, most urgent first
curl "http://localhost:4000/api/organizations/$ORG/tasks?status=TODO,IN_PROGRESS&priority=HIGH,URGENT&sortBy=priority&sortOrder=desc" \
  -H "Authorization: Bearer $TOKEN"

# Everything overdue
curl "http://localhost:4000/api/organizations/$ORG/tasks?overdue=true" \
  -H "Authorization: Bearer $TOKEN"
```

Sorting by `dueDate` always places undated tasks last, in either direction — a
task with no deadline is not the most urgent one.

An unrecognised `sortBy` returns `422` rather than being silently ignored, so a
typo cannot quietly change the ordering.

### Comments

| Method | Path | Permission |
|---|---|---|
| `GET` | `/tasks/:taskId/comments` | `task:view` |
| `POST` | `/tasks/:taskId/comments` | `comment:create` |
| `PATCH` | `/comments/:commentId` | author only |
| `DELETE` | `/comments/:commentId` | author, or `comment:moderate` |

Only the author may edit a comment — moderation covers removal, never rewriting
what somebody said.

### Attachments

| Method | Path | Permission |
|---|---|---|
| `GET` | `/tasks/:taskId/attachments` | `task:view` |
| `POST` | `/tasks/:taskId/attachments` | `attachment:upload` |
| `GET` | `/attachments/:id/download` | `task:view` |
| `DELETE` | `/attachments/:id` | uploader, or `attachment:delete-any` |

`multipart/form-data`, field name `file`. Allowed: PDF, DOC, DOCX, TXT, PNG,
JPG, JPEG, ZIP. Both the extension and the MIME type are checked. Default limit
10 MB.

```bash
curl -X POST "http://localhost:4000/api/tasks/$TASK/attachments" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@./spec.pdf"
```

Files are stored under randomly generated names; downloads restore the original
filename. The permission check runs before Multer, so a rejected upload never
writes bytes to disk.

### Reminders

| Method | Path | Permission |
|---|---|---|
| `GET` | `/tasks/:taskId/reminders` | `task:view` — yours only |
| `POST` | `/tasks/:taskId/reminders` | `reminder:create` |
| `DELETE` | `/reminders/:reminderId` | owner of the reminder only |

Send either `offsetMinutes` (`10`, `30`, `60` or `1440`, counted back from the
due date) or an explicit `reminderTime`:

```bash
curl -X POST "http://localhost:4000/api/tasks/$TASK/reminders" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"offsetMinutes":60}'

curl -X POST "http://localhost:4000/api/tasks/$TASK/reminders" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"reminderTime":"2026-01-01T09:00:00.000Z","note":"Stand-up prep"}'
```

An offset on a task with no due date returns `400`, as does a time in the past.
Reminders are personal: not even an `OWNER` can delete another user's.

**The worker must be running** for reminders to fire. The API only schedules
them.

### Notifications

| Method | Path |
|---|---|
| `GET` | `/notifications` — supports `page`, `limit`, `isRead`, `type` |
| `GET` | `/notifications/unread-count` |
| `PATCH` | `/notifications/:id/read` |
| `PATCH` | `/notifications/read-all` |

Scoped to the caller. Marking another user's notification read is a no-op rather
than an error, because the write is scoped by `userId`.

### Health

`GET /api/health` — unauthenticated liveness probe used by the Docker
healthcheck.

---

## WebSocket events

Connect to the same origin with the access token in the handshake:

```js
import { io } from 'socket.io-client';

const socket = io('http://localhost:8080', {
  auth: { token: accessToken },
});

// Membership is verified server-side; the ack is false if you lack access.
socket.emit('organization:join', organizationId, (ok) => console.log(ok));
```

**Client → server:** `organization:join`, `organization:leave`, `team:join`,
`team:leave`. Each is checked against the database before the join is allowed.

**Server → client:**

| Event | Room |
|---|---|
| `task:created`, `task:updated`, `task:deleted`, `task:completed` | organization, team |
| `task:assigned` | the assignee's personal room |
| `comment:added`, `comment:updated`, `comment:deleted` | organization |
| `attachment:added`, `attachment:deleted` | organization |
| `member:added`, `member:removed`, `member:role-changed` | organization |
| `activity:created` | organization |
| `notification:created` | the recipient's personal room |

`notification:created` carries `{ notification, unreadCount }`, so the badge
updates without a follow-up request.

---

## Rate limiting

| Scope | Default |
|---|---|
| All `/api` routes | 100 requests / 15 min / IP |
| `/auth/login`, `/auth/register`, `/auth/change-password` | 20 / 15 min / IP |

Configurable via `RATE_LIMIT_MAX` and `AUTH_RATE_LIMIT_MAX`. Disabled during
tests. Exceeding a limit returns `429` with the standard envelope.

# Architecture

This document explains how the system is put together and, more usefully, *why*
each significant choice was made and what it costs.

---

## 1. Service topology

Five containers:

| Service | Role | Exposed |
|---|---|---|
| `frontend` | nginx serving the built SPA, proxying `/api` and `/socket.io` | 8080 |
| `backend` | Express REST API + Socket.IO server | 4000 |
| `worker` | BullMQ consumer for reminders | none |
| `postgres` | System of record | 5432 |
| `redis` | Job queue + Socket.IO pub/sub | 6379 |

### Why the worker is a separate process

Reminders fire in bursts — a whole team's 9am reminders land in the same second.
If that work shared the API's event loop, a burst would add latency to every
in-flight HTTP request. Splitting it means:

- API latency is unaffected by queue depth
- The worker can be scaled or restarted independently
- A crash in reminder handling cannot take down the API

The cost is a second process to run and monitor, and the fact that reminders
silently stop if you forget to start it. The README calls this out explicitly
because it is the most common setup mistake.

### Why one origin in production

nginx serves the SPA and proxies the API under the same host. That means:

- No CORS preflight configuration to get subtly wrong
- The refresh-token cookie is first-party, so it survives browser policies that
  block third-party cookies
- One TLS certificate

In development, Vite's proxy reproduces the same arrangement, so the two
environments do not diverge.

---

## 2. Prisma without the native query engine

The schema uses:

```prisma
generator client {
  provider   = "prisma-client"
  engineType = "client"
  runtime    = "nodejs"
}
```

with `@prisma/adapter-pg`. Queries are compiled in **WebAssembly** and executed
over the standard `pg` driver. No native `libquery_engine` binary is loaded at
runtime.

**Why:** the native engine is a ~15 MB platform-specific binary downloaded at
install time. Removing it from the runtime gives a smaller image, a faster cold
start, and one less architecture-specific artifact to worry about between
`linux/amd64` and `linux/arm64`.

**What it costs:** this is a newer Prisma path than the default. The Prisma CLI
still downloads its *schema* engine to run `migrate` and `generate`, so the
build machine needs access to `binaries.prisma.sh` even though the running
container does not use it.

**Consequence for Docker:** because the container runs `prisma migrate deploy`
on start, the Prisma CLI is a regular `dependency`, not a `devDependency` — it
must survive `npm ci --omit=dev`.

---

## 3. Authorization

### A permission matrix, not role checks

Roles are never compared inline in route handlers. Instead
`src/middleware/authorize.ts` holds one matrix mapping each role to the
permissions it grants, and routes declare what they need:

```ts
scoped.post('/teams', requirePermission('team:create'), controller.postTeam);
```

**Why:** scattered `if (role === 'ADMIN')` checks drift. When the policy lives
in one table, changing it is a single edit and the whole surface moves together.
It is also the only way to keep the frontend's mirror of the matrix honest.

### The frontend copy is presentation only

`frontend/src/hooks/usePermissions.ts` mirrors the same matrix so the UI can hide
buttons a role cannot use. **Every one of those checks is repeated on the
server.** Editing local state in the browser gains nothing — the request is
still rejected. The frontend copy exists to avoid showing people actions that
will fail, not to enforce anything.

### 404 rather than 403 for non-members

Asking for an organization you do not belong to returns **404**, not 403.

**Why:** a 403 confirms the resource exists. Repeated probing would let someone
enumerate valid organization and task IDs. Returning 404 leaks nothing. Inside
an organization, where membership is already established, 403 is used normally —
there the distinction is useful feedback, not a leak.

### Two levels of task permission

Role alone is not enough for tasks. A `MEMBER` may edit tasks they created or
were assigned, but not arbitrary ones. That is `canModifyTask()` in
`task.service.ts`, checked after the role gate. Reassigning a task to somebody
else is a separate `task:assign` permission, because handing work to another
person is a stronger action than editing your own.

---

## 4. Authentication

| Concern | Decision |
|---|---|
| Password storage | bcrypt, 12 rounds |
| Access token | JWT, 15 minutes, sent as `Authorization: Bearer` |
| Refresh token | Opaque 48-byte random string, 7 days |
| Refresh storage | SHA-256 digest in `refresh_tokens` |
| Rotation | Every use revokes the presented token and issues a new one |
| Password change | Revokes every refresh token for that user |

**Why opaque refresh tokens instead of a second JWT:** a JWT cannot be revoked
without a server-side list, at which point it may as well be a random string.
Storing digests means a stolen database dump yields no usable tokens.

**Why the access token is short:** because it *cannot* be revoked. Fifteen
minutes bounds the damage. The `requireAuth` middleware additionally re-reads
the user row on every request, so a deactivated account loses access immediately
rather than when its token expires — a deliberate trade of one indexed lookup
per request for prompt revocation.

**Client-side refresh coordination:** when a token expires, several queries
usually fail with 401 at once. The API client shares a single in-flight refresh
promise. Without it, each request would trigger its own refresh and all but the
first would fail, because refresh tokens are single use.

---

## 5. Real-time

### Rooms

```
user:{userId}                 personal notifications, across devices
organization:{organizationId} task, member and activity events
team:{teamId}                 team-scoped task events
```

### Membership is verified server-side

A client asking to join `organization:X` triggers a database lookup against
`organization_members` before the join is allowed. The client's claim about
which rooms it belongs to is never trusted. Handshakes are authenticated with
the same JWT verification as HTTP requests.

### Everything is emitted through Redis

All broadcasts go through `@socket.io/redis-emitter`, and the API server
attaches `@socket.io/redis-adapter`.

**Why:** the worker has no HTTP server, so it cannot hold a Socket.IO server
instance. Publishing to Redis lets it reach every connected client through the
API. The same mechanism means the API can run multiple replicas without clients
missing events. One code path serves both.

**Failure behaviour:** emits are wrapped in try/catch and only logged on
failure. The database write they accompany has already committed, so a Redis
outage must not fail the request. This was verified in practice — with Redis
down, the API kept serving requests normally and only real-time delivery
stopped.

### The client invalidates rather than patches

Socket events trigger TanStack Query cache invalidation, not direct cache
mutation.

**Why:** the server stays the single source of truth. A dropped or out-of-order
event can never leave the UI displaying something the database does not contain.
The cost is an extra fetch per event; the benefit is that the UI cannot drift.

---

## 6. Reminders

```
POST /api/tasks/:id/reminders
        │
        ├─ 1. validate: future time, due date exists if using an offset
        ├─ 2. INSERT reminders row (status PENDING)
        ├─ 3. enqueue delayed BullMQ job, id = reminder-<uuid>
        └─ 4. if the enqueue fails, DELETE the row and return 500

            ⏰ delay elapses
        ┌───────────────────────────────────────────┐
        │ worker                                    │
        │  1. re-read the reminder (may be deleted) │
        │  2. skip unless still PENDING             │
        │  3. INSERT notification                   │
        │  4. emit over the Redis emitter           │
        │  5. send email if SMTP is configured      │
        │  6. UPDATE status = SENT                  │
        └───────────────────────────────────────────┘
```

**Why the row is deleted if enqueueing fails:** otherwise the database would
advertise a reminder that will never fire. Better to fail loudly at creation.

**Why the job ID is derived from the reminder ID:** it makes scheduling
idempotent and lets cancellation find the job without storing a second
identifier. Note the prefix uses a hyphen (`reminder-<uuid>`), not a colon —
BullMQ namespaces its Redis keys with `:` and rejects custom IDs containing one.
This was found by testing, not by reading the documentation.

**Why the worker re-reads before acting:** the task or reminder may have been
deleted in the interval between scheduling and firing. Acting on the job payload
alone would produce notifications for tasks that no longer exist.

**Surviving restarts:** Redis persists delayed jobs with AOF enabled in
`docker-compose.yml`. Belt and braces, `rehydratePendingReminders()` runs on
worker boot and re-queues every `PENDING` reminder from PostgreSQL. If the Redis
volume is ever lost, the database is still the source of truth, and reminders
whose time passed while the system was down fire immediately.

---

## 7. Filtering in the database

Every filter, search term, sort and page is translated into a Prisma `where` and
`orderBy` and executed in PostgreSQL. Nothing is filtered in the browser.

**Why it matters:** filtering client-side means shipping every row to every
user — slow, and a data-exposure problem in a multi-tenant app where a `VIEWER`
should not receive rows the UI merely hides.

Two details worth knowing:

- **Enum ordering is deliberate.** `TaskPriority` is declared `LOW, MEDIUM,
  HIGH, URGENT` and `TaskStatus` in workflow order. PostgreSQL sorts enum
  columns by declaration order, so `ORDER BY priority DESC` naturally yields
  URGENT first — no `CASE` expression needed.
- **Null due dates always sort last**, regardless of direction, using Prisma's
  `nulls: 'last'`. A task with no deadline is not "the most urgent".

Sentinel values `unassigned` and `none` express "IS NULL" through a query
string, since an empty parameter is indistinguishable from an absent one.

---

## 8. Validation and errors

Requests are validated by Zod schemas in `src/validators/` and the parsed output
*replaces* `req.body` / `req.query` / `req.params`. Controllers therefore receive
coerced, trimmed, fully typed values and never re-parse anything.

One centralized error handler maps every known failure onto a status code:

| Thrown | Status |
|---|---|
| `ApiError` | its own code |
| `ZodError` | 422 with field errors |
| `MulterError` (size) | 413 |
| Prisma `P2002` unique | 409 |
| Prisma `P2025` not found | 404 |
| anything else | 500, generic message |

Every response uses one envelope, so clients need one parser:

```json
{ "success": false, "message": "Human readable", "errors": [] }
```

Stack traces are attached only outside production.

---

## 9. Data integrity

Relational rules are enforced by the schema, not by application convention:

- Organization deletion cascades to members, teams, tasks, comments, attachments
- **Team deletion nulls `Task.teamId`** rather than cascading — work should
  outlive the org chart
- Assignee deletion nulls `Task.assigneeId`; the task survives
- `(organizationId, userId)` is unique, so nobody joins an organization twice
- Team membership is validated as a subset of organization membership on every
  write path

Two ordering details that only surface under test:

- Organization creation and the owner's membership happen in one transaction. A
  crash between them would otherwise leave an organization nobody can open.
- The activity entry for a task deletion is written *before* the delete, because
  `ActivityLog.taskId` cascades.

---

## 10. Frontend structure

- **Contexts** own cross-cutting state: `AuthContext` (session), `SocketContext`
  (connection and cache invalidation), `ToastContext` (feedback).
- **Hooks** wrap TanStack Query, one per resource.
- **Pages** map one-to-one to routes and compose components; no page holds
  business logic.
- **`components/ui/`** are unstyled Radix primitives with project styling —
  accessible behaviour (focus traps, keyboard navigation, ARIA) without adopting
  someone else's visual language.

### Visual direction

Deep pine (`#0D5D56`) as the primary with warm gold (`#D9A521`) for urgency, on
a cool paper background — chosen to avoid the default indigo-on-white SaaS look.
Sora for headings, Inter for UI text.

Status colours follow the workflow (grey → blue → violet → green). Priority
deliberately does *not* use four unrelated hues: it escalates, from nearly
invisible at LOW to a filled red block at URGENT, so severity is legible at a
glance rather than requiring a legend.

The dashboard leads with an attention strip — overdue and due-today counts —
rather than a neutral grid of six numbers, and stays quiet when nothing is
wrong. The stat grid is secondary because "how many tasks exist" is rarely the
question someone opens a dashboard to answer.

---

## 11. Known limitations

- Attachments are on a local volume; multi-instance deployment needs object storage
- Invitation tokens are generated but the acceptance email and flow are not built
- No refresh-token *reuse detection* (rotation is implemented; family revocation is not)
- `TASK_DUE_SOON` and `TASK_OVERDUE` exist in the schema but no sweep job produces them yet
- The logger is minimal — no structured output or correlation IDs
- Docker images have not been built in the environment where this was developed; the Compose graph is correct but the builds are unexercised

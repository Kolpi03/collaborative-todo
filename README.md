# Collaborative Todo List with Organizations & Task Management

A collaborative task management platform for organizations and teams, built to demonstrate authentication, authorization, multi-organization workflow, project coordination, real-time collaboration, reminders, notifications, file attachments, and Dockerized deployment.

[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)](https://react.dev/) [![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/) [![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white)](https://nodejs.org/) [![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)](https://expressjs.com/) [![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/) [![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)](https://redis.io/) [![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)

---

## 1. Overview

This project is a collaborative task management application designed for organizations and teams. It provides a complete workflow for creating organizations, adding members, creating teams, assigning work, tracking status, collaborating through comments and attachments, and sending reminders and notifications.

It demonstrates:

- Authentication
- Authorization
- Multi-organization architecture
- Team collaboration
- Task management
- Real-time communication
- Background jobs
- Notifications
- File attachments
- Relational database design
- Dockerized deployment

---

## 2. Key Features

### Authentication & Security

- User registration and login with hashed passwords using `bcryptjs`.
- JWT access tokens and refresh tokens for authenticated sessions.
- Protected API routes enforced by backend middleware.
- Rate limiting for general API traffic and auth endpoints.
- Password change flow that revokes active refresh tokens.
- Account deactivation checks on every authenticated request.

### Organizations

- Create and manage multiple organizations.
- Organization members can be invited and have specific roles.
- Each organization has an owner, admin, member, and viewer model.
- Organization dashboards show summary statistics and recent activity.
- Organization-level activity logs capture key actions.

### Teams

- Create teams within an organization.
- Add or remove team members.
- Team membership is validated against organization membership.
- Team-scoped task organization and collaboration.

### Task Management

- Create, edit, delete, and view tasks.
- Assign tasks to users and track task ownership.
- Use statuses such as `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `COMPLETED`, and `CANCELLED`.
- Use priorities such as `LOW`, `MEDIUM`, `HIGH`, and `URGENT`.
- Set due dates and completion timestamps.
- Search, filter, sort, and paginate task lists.
- View task activity history and metadata.

### Collaboration

- Add task comments.
- Edit or remove comments authored by the current user.
- See task activity entries for assignment, status changes, comments, attachments, and reminders.
- Work with organization members across teams and projects.

### Notifications

- In-app notifications for reminders, task changes, assignments, and member events.
- Unread notification counters.
- Mark individual notifications or all notifications as read.

### Reminders

- Create reminders with fixed offsets or a custom future time.
- Store reminders in PostgreSQL and schedule them with BullMQ on Redis.
- Reminder worker processes delayed jobs and creates notifications.
- Optional email delivery through SMTP when configured.

### Real-Time Communication

- Socket.IO is used for authenticated real-time client updates.
- User, organization, and team rooms are managed on the backend.
- Live updates for tasks, comments, attachments, members, and notifications.

### File Attachments

- Upload task attachments with `Multer`.
- Files are stored in the configured upload directory.
- Attachment metadata is stored in PostgreSQL.
- Download and delete flows are protected by task access checks.

### Dashboard

- Organization dashboard provides task and activity summaries.
- Upcoming deadlines and overdue counts are included in dashboard data.
- Recent tasks and recent activity are part of the organization view.

### Role-Based Access Control

- The backend checks organization roles on every protected route.
- Permissions are enforced server-side rather than only in the frontend.
- Roles are centralized in the backend authorization layer.

---

## 3. Role-Based Access Control

The backend uses these organization roles:

- `OWNER`
- `ADMIN`
- `MEMBER`
- `VIEWER`

These roles are defined in the Prisma schema and enforced through the authorization middleware in the backend. The permission model is centralized in `backend/src/middleware/authorize.ts`.

| Role | Typical access |
|---|---|
| OWNER | Full organization control, including ownership-sensitive actions like deleting the organization |
| ADMIN | Manage organization members, teams, and most task actions |
| MEMBER | Create/modify tasks, add comments, upload files, and create reminders |
| VIEWER | Read-only access to organization, team, and task data |

### Permission behavior

The authorization checks are enforced server-side with route guards such as:

- `requireAuth`
- `requireOrgMember`
- `requirePermission(...)`
- `requireMinimumRole(...)`

This means the frontend can hide controls, but the API still validates each action. A caller without the required role receives a server-side authorization error instead of being able to perform the action.

> Authorization is enforced on the backend, not only by hiding frontend buttons.

---

## 4. Application Workflow

```mermaid
flowchart TD
    A[User] --> B[Register / Login]
    B --> C[Create or Join Organization]
    C --> D[Create Teams]
    D --> E[Add Members]
    E --> F[Create Tasks]
    F --> G[Assign Task]
    G --> H[Comments / Attachments]
    H --> I[Set Reminder]
    I --> J[Notifications]
    J --> K[Real-time Updates]
```

This flow reflects the actual application behavior implemented in the backend and frontend.

---

## 5. System Architecture

The application follows a layered architecture with a browser frontend, Express backend, PostgreSQL database, and Redis/BullMQ worker for reminders.

```mermaid
flowchart LR
    Browser[Browser] --> Frontend[Frontend / nginx]
    Frontend --> Backend[Backend / Express + Socket.IO]
    Backend --> PostgreSQL[(PostgreSQL)]

    Backend --> Redis[(Redis)]
    Redis --> Worker[BullMQ Worker]
    Worker --> Reminder[Reminder processing]
    Reminder --> Notifications[Notifications]
    Notifications --> Socket[Socket.IO to frontend]
```

The worker is a separate process and does not expose an HTTP port. It consumes queued reminder jobs from Redis and emits notifications through the real-time Socket.IO layer.

---

## 6. Technology Stack

| Category | Technology | Purpose |
|---|---|---|
| Frontend | React 18, Vite 6, TypeScript, Tailwind CSS 3 | User interface and SPA application shell |
| Routing | React Router 6 | Page navigation and protected routing |
| Data fetching | TanStack Query 5 | Server state and API caching |
| Forms | React Hook Form, Zod | Form validation and schema-driven inputs |
| UI primitives | Radix UI | Accessible components such as dialogs, menus, and tabs |
| Backend | Node.js 22, Express 4, TypeScript | API server and business logic |
| Database | PostgreSQL 16 | Primary relational database |
| ORM | Prisma 6 | Type-safe database access and schema management |
| Authentication | JWT, bcryptjs | Session signing and password hashing |
| Real-time | Socket.IO 4 | Live updates between clients and server |
| Queue | BullMQ 5 | Background reminder processing |
| Cache / broker | Redis 7 | Queue backing store and Socket.IO adapter support |
| File storage | Multer | Task attachment upload handling |
| API Docs | Swagger UI / OpenAPI 3 | Interactive API documentation |
| Testing | Vitest, Supertest, Testing Library | Automated backend and frontend testing |
| Containerization | Docker, Docker Compose, nginx | Local orchestration and deployment setup |

---

## 7. Project Structure

```text
collaborative-todo/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── migrations/
│   │   └── seed.ts
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── docs/
│   │   ├── lib/
│   │   ├── middleware/
│   │   ├── queues/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── sockets/
│   │   ├── validators/
│   │   ├── workers/
│   │   ├── app.ts
│   │   ├── server.ts
│   │   └── worker.ts
│   ├── tests/
│   ├── Dockerfile
│   ├── package.json
│   └── .env.example
├── frontend/
│   ├── src/
│   ├── public/
│   ├── Dockerfile
│   ├── vite.config.ts
│   ├── package.json
│   └── .env.example
├── docs/
│   ├── api.md
│   ├── architecture.md
│   └── database.md
├── docker-compose.yml
├── .env.example
├── package.json
├── README.md
└── ...
```

Important directories:

- `backend/prisma`: Prisma schema, migrations, and the seed script.
- `backend/src/routes`: API routes for auth, organizations, teams, tasks, comments, attachments, reminders, and notifications.
- `backend/src/middleware`: Auth, RBAC, validation, and upload handling.
- `backend/src/services`: Business logic for auth, organizations, tasks, notifications, reminders, and attachments.
- `backend/src/workers`: BullMQ worker for processing reminders.
- `backend/src/sockets`: Socket.IO server and room logic.
- `frontend/src`: React application and UI components.
- `docs`: Project documentation for architecture, database, and API conventions.
- `docker-compose.yml`: Docker service configuration for PostgreSQL, Redis, backend, worker, and frontend.

---

## 8. Prerequisites

The recommended setup is Docker-based.

- Docker Desktop (recommended for Windows)
- Docker Compose
- Git

Optional fallback:

- Node.js 22 (or newer) for local development
- PostgreSQL and Redis running locally if you prefer to run services without Docker

This project does not officially document a native Redis installation as the primary workflow; the intended local setup is Docker Compose.

---

## 9. Quick Start with Docker

Clone and run the project from the repository root:

```bash
git clone <repository-url>
cd collaborative-todo
copy .env.example .env
docker compose up --build
```

Then, in a second terminal, seed the demo data:

```bash
docker compose exec backend npx prisma db seed
```

Once the services are running:

- Frontend: http://localhost:8080
- Backend API: http://localhost:4000/api
- Swagger UI: http://localhost:4000/api/docs

The backend container automatically runs Prisma migrations at startup, so the database schema is applied before the API serves traffic. Demo seed data is added separately through the Prisma seed script.

---

## 10. Environment Variables

Create a `.env` file from `.env.example` before running the stack. Do not commit real secrets.

| Variable | Description | Example |
|---|---|---|
| `FRONTEND_PORT` | Host port used for the frontend container | `8080` |
| `BACKEND_PORT` | Host port used for the backend API | `4000` |
| `POSTGRES_PORT` | Host port for PostgreSQL | `5432` |
| `REDIS_PORT` | Host port for Redis | `6379` |
| `POSTGRES_USER` | PostgreSQL database user | `collabtodo` |
| `POSTGRES_PASSWORD` | PostgreSQL password | `collabtodo_dev_password` |
| `POSTGRES_DB` | PostgreSQL database name | `collabtodo` |
| `DATABASE_URL` | Backend database connection string | `postgresql://collabtodo:...@localhost:5432/collabtodo?schema=public` |
| `REDIS_URL` | Redis connection string | `redis://localhost:6379` |
| `NODE_ENV` | Runtime environment | `development` |
| `PORT` | Backend listening port | `4000` |
| `JWT_SECRET` | Secret for JWT access tokens | `replace_this_with_a_long_random_string_access` |
| `JWT_REFRESH_SECRET` | Secret for refresh tokens | `replace_this_with_a_different_long_random_string` |
| `JWT_EXPIRES_IN` | Access-token lifetime | `15m` |
| `JWT_REFRESH_EXPIRES_IN` | Refresh-token lifetime | `7d` |
| `CLIENT_URL` | Allowed frontend origins for CORS | `http://localhost:8080` |
| `SERVER_URL` | API base URL for Swagger and links | `http://localhost:4000` |
| `UPLOAD_DIR` | Directory used for uploaded files | `./uploads` |
| `MAX_FILE_SIZE` | Max upload size in bytes | `10485760` |
| `SMTP_HOST` | SMTP host for email delivery | `localhost` |
| `SMTP_PORT` | SMTP port | `1025` |
| `SMTP_USER` | SMTP username | `user` |
| `SMTP_PASSWORD` | SMTP password | `secret` |
| `SMTP_FROM` | Sender address used in email | `Collab Todo <no-reply@collabtodo.local>` |
| `RATE_LIMIT_WINDOW_MS` | Rate limit window in milliseconds | `900000` |
| `RATE_LIMIT_MAX` | General API request cap | `100` |
| `AUTH_RATE_LIMIT_MAX` | Password/login request cap | `20` |
| `SEED_PASSWORD` | Password assigned to demo users | `Password123!` |

The project validates configuration with Zod on startup, and the backend will fail fast if required values are missing or invalid.

---

## 11. Database

The project uses PostgreSQL as the primary database and Prisma 6 as the ORM.

### Prisma schema

The Prisma schema is in `backend/prisma/schema.prisma`. It defines the main entities:

- `User`
- `RefreshToken`
- `Organization`
- `OrganizationMember`
- `Team`
- `TeamMember`
- `Invitation`
- `Task`
- `Comment`
- `Attachment`
- `Reminder`
- `Notification`
- `ActivityLog`

### Migrations and seeding

The project includes Prisma migrations and a seed script.

Commands:

```bash
cd backend
npx prisma generate
npx prisma migrate deploy
npx prisma db seed
```

In Docker Compose, the backend service runs Prisma migrations automatically before the API starts:

```bash
docker compose exec backend npx prisma migrate deploy
```

The seed script creates demo accounts and a realistic organization with tasks, teams, comments, and notifications.

---

## 12. Redis and Background Worker

Redis is required for reminder scheduling and real-time event propagation. The project uses Redis as the queue backing store for BullMQ and as the transport for Socket.IO adapter communication.

### Reminder workflow

```mermaid
flowchart TD
    A[Task Reminder] --> B[BullMQ delayed job]
    B --> C[Redis]
    C --> D[Worker]
    D --> E[Notification]
    E --> F[Socket.IO]
    F --> G[Frontend]
```

The worker is a dedicated process started separately from the API. It rehydrates pending reminders on startup and processes due jobs. Without the worker running, reminders are not delivered.

---

## 13. Authentication

The application includes standard authentication flows:

- User registration
- User login
- JWT access tokens
- Refresh tokens
- Password hashing with `bcryptjs`
- Protected routes via middleware
- Authenticated user context attached to requests

The server validates the access token, checks whether the user still exists and is active, and attaches the authenticated user to the request before route handlers run. Refresh token rotation and token revocation are handled in the backend services.

---

## 14. API Documentation

The API includes Swagger/OpenAPI documentation served by the backend at:

- http://localhost:4000/api/docs

The raw OpenAPI JSON is also exposed at:

- http://localhost:4000/api/docs.json

### Major API groups

- Authentication
- Organizations
- Members
- Teams
- Tasks
- Comments
- Attachments
- Reminders
- Notifications

The documentation is generated and served from the backend `swagger-ui-express` setup and reflects the actual route structure in the application.

---

## 15. Demo Accounts

The seed script creates demo accounts for development and demonstration purposes.

These are development/demo credentials only and must not be used in production.

| Email | Role | Notes |
|---|---|---|
| `owner@example.com` | OWNER | Full organization ownership |
| `admin@example.com` | ADMIN | Manage members, teams, and most task actions |
| `member@example.com` | MEMBER | Create tasks, comments, attachments, and reminders |
| `viewer@example.com` | VIEWER | Read-only access |
| `designer@example.com` | MEMBER | Additional team member for testing task assignment |

Common password:

- `Password123!`

These accounts are created by the seed script and are intended for local development and presentation use only.

---

## 16. Testing

The project includes automated backend and frontend test suites.

### Backend tests

```bash
cd backend
npm test
```

### Frontend tests

```bash
cd frontend
npm test
```

### Root-level commands

```bash
npm test
npm run test:backend
npm run test:frontend
```

### Build commands

```bash
npm run build
npm --prefix backend run build
npm --prefix frontend run build
```

The repository includes real test coverage for auth, RBAC, task logic, attachments, reminders, and API validation. The exact verified status depends on the current environment and database setup, but the project is set up with testing automation in both backend and frontend.

---

## 17. Build

### Backend build

```bash
cd backend
npm run build
```

This runs Prisma generation and TypeScript compilation.

### Frontend build

```bash
cd frontend
npm run build
```

This runs the Vite production build.

### Docker build

```bash
docker compose up --build
```

This builds the backend, worker, and frontend services based on the Docker Compose configuration.

---

## 18. Docker Services

| Service | Purpose | Port |
|---|---|---|
| `postgres` | PostgreSQL database | `5432` |
| `redis` | Redis cache and message broker | `6379` |
| `backend` | Express API server | `4000` |
| `worker` | BullMQ reminder worker | No public HTTP port |
| `frontend` | Vite-built app served by nginx | `8080` |

The `worker` service has no public HTTP port and runs as a background process to process reminder jobs.

---

## 19. Ports

Default ports used by the application:

- Frontend: `8080`
- Backend: `4000`
- PostgreSQL: `5432`
- Redis: `6379`

These ports can be adjusted through environment variables in `.env` and the Docker Compose configuration.

---

## 20. Troubleshooting

### Docker daemon not running

```bash
docker ps
```

If Docker is not running, start Docker Desktop or the Docker engine and retry the compose command.

### Port already in use

```bash
docker compose ps
docker compose logs backend
docker compose logs frontend
```

Check whether the host ports `8080`, `4000`, `5432`, or `6379` are already used by another application.

### Backend cannot connect to PostgreSQL

```bash
docker compose logs backend
docker compose logs postgres
```

Verify the database container is healthy and that the `DATABASE_URL` matches the configured Postgres service.

### Redis connection problems

```bash
docker compose logs redis
docker compose logs worker
```

Check the Redis container health and confirm that `REDIS_URL` points to the Redis service.

### Prisma migration problems

```bash
docker compose exec backend npx prisma migrate deploy
docker compose exec backend npx prisma generate
```

If the schema is out of sync, re-run the migrations and regenerate the Prisma client.

### Seed problems

```bash
docker compose exec backend npx prisma db seed
```

The seed script depends on the database being reachable and the Prisma schema being migrated.

### Worker not running

```bash
docker compose logs worker
```

The reminder system requires the worker to be active. If the worker is stopped, reminders will not fire.

### Frontend cannot reach backend

```bash
docker compose logs frontend
docker compose logs backend
```

Confirm the frontend is using the correct origin and that the backend is reachable on the configured port.

### Prisma generated-client issues

```bash
docker compose exec backend npx prisma generate
```

If TypeScript errors reference generated Prisma types, regenerate the Prisma client after schema changes.

> Avoid destructive commands such as `docker compose down -v` unless you are intentionally deleting persistent data, because that removes PostgreSQL, Redis, and uploaded-file volumes.

---

## 21. Security Notes

- Do not commit `.env` files or production secrets to version control.
- Use strong JWT secrets in production.
- Demo accounts are for development and presentations only.
- Uploaded task files should be secured appropriately in production environments.
- SMTP settings should be configured securely and not left with default or insecure values.
- Use HTTPS in production deployment.

---

## 22. Future Improvements

The following are realistic future improvements and are not part of the current implementation:

- S3 or object storage for attachments
- Email verification and password reset flow
- OAuth login integration
- Advanced analytics and reporting
- Calendar and scheduling integrations
- Production deployment hardening
- CI/CD pipelines
- More granular permission models
- Improved audit logging and traceability

---

## 23. Project Demonstration

For a college presentation, a concise demonstration flow is:

1. Log in as `owner@example.com`.
2. Show the organization dashboard and member list.
3. Show team membership and team structure.
4. Create a task and assign it to another user.
5. Set the task priority and due date.
6. Add a reminder.
7. Add a comment to the task.
8. Upload an attachment.
9. Log in as another user and show notification updates.
10. Demonstrate real-time changes in a second browser tab.
11. Log in as `viewer@example.com` to demonstrate RBAC restrictions.
12. Open Swagger UI to show the API documentation.
13. Explain how Redis and BullMQ power the reminder worker.

This provides a clear demonstration of collaboration, permissions, reminders, notifications, and real-time updates.

---

### Project Made By

**Kalpita Saha**

Collaborative Todo List with Organizations & Task Management

---

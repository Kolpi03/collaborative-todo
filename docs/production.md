# Production deployment

Import `Kolpi03/collaborative-todo` into Vercel with `main` as the production branch and `frontend` as the Root Directory. Use the Vite preset, `npm run build`, and the `dist` output directory. Set the production variable `VITE_API_URL` to the HTTPS API origin, with no `/api` suffix. Set it before building because Vite bundles it into the frontend. The SPA rewrite in `frontend/vercel.json` handles deep links.

On a persistent Linux host with Docker Compose supporting `!reset`, point an API hostname at the host and allow inbound TCP 80 and 443 so Caddy can obtain and serve TLS. Caddy forwards HTTP and Socket.IO to the same API service. PostgreSQL and Redis use the private Compose network.

Set these variables in a restricted environment file on the host, outside the checkout.

| Variable | Production value |
| --- | --- |
| `API_HOST` | Public API hostname without a scheme |
| `CLIENT_URL` | Exact Vercel production origin with HTTPS and no trailing slash |
| `POSTGRES_PASSWORD` | Random URL-safe password such as 32 random bytes encoded as hex |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | Two independently generated random secrets |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Provider settings when email delivery is enabled |

From the checkout on the host, run:

```sh
docker compose --env-file /path/to/production.env -f docker-compose.yml -f docker-compose.production.yml up -d --build --wait
```

The API applies Prisma migrations before accepting traffic. The worker starts after the API passes its health check. Keep the named PostgreSQL, Redis, uploads, and Caddy volumes across releases. Back up the PostgreSQL and uploads volumes and keep Redis persistence for scheduled reminders.

Deploy the Vercel frontend after the API responds at `/api/health`. Open a nested route directly and refresh it. Sign in, open the same organization's task list in two independent browser sessions, and create a task in one session. Verify that the other session updates without a refresh, then verify that an uploaded attachment can be downloaded.

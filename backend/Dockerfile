# syntax=docker/dockerfile:1

# ---- Build stage -----------------------------------------------------------
FROM node:22-alpine AS build

WORKDIR /app

# Dependencies are installed before the source is copied so the layer is reused
# whenever only application code changes.
COPY package*.json ./
RUN npm ci

COPY prisma ./prisma
# The generated client is TypeScript that tsc compiles below. Because the schema
# sets engineType="client", queries run on a WebAssembly compiler through the
# pg driver adapter, so no native query engine is loaded at runtime.
RUN npx prisma generate

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# Reinstall without dev dependencies for the runtime image. The Prisma CLI is a
# regular dependency, not a dev one, because the container runs
# `prisma migrate deploy` on start.
RUN npm ci --omit=dev && npm install --no-save --include=dev tsx && npm cache clean --force
# ---- Runtime stage ---------------------------------------------------------
FROM node:22-alpine AS runtime

WORKDIR /app
ENV NODE_ENV=production

# `dumb-init` reaps zombies and forwards signals, so SIGTERM reaches Node and
# the graceful shutdown handler actually runs.
RUN apk add --no-cache dumb-init curl

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/src ./src
COPY package*.json ./

# Uploads are a mounted volume; create it so the first write cannot fail.
RUN mkdir -p /app/uploads && chown -R node:node /app

USER node
EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD curl -fsS http://localhost:4000/api/health || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/server.js"]

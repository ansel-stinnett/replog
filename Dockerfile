# Multi-stage build producing one image that serves both the API and the
# built React client, so the deployed app is a single origin and the session
# cookie stays first-party.
#
# Build locally with:
#   docker build -t replog .
#   docker run -p 3001:3001 -e DATABASE_URL=... -e SESSION_SECRET=... replog

# ---------- stage 1: build the client ----------
FROM node:20-alpine AS client-build
WORKDIR /build/client

# Copy manifests first so this layer is cached unless dependencies change.
COPY client/package.json client/package-lock.json ./
RUN npm ci

COPY client/ ./
RUN npm run build          # -> /build/client/dist

# ---------- stage 2: server dependencies ----------
FROM node:20-alpine AS server-deps
WORKDIR /build/server

COPY server/package.json server/package-lock.json ./
# --omit=dev keeps jest and supertest out of the runtime image.
RUN npm ci --omit=dev

# ---------- stage 3: runtime ----------
FROM node:20-alpine AS runtime

# dumb-init gives the container a real PID 1, so SIGTERM reaches Node and the
# graceful shutdown in src/index.js actually runs.
RUN apk add --no-cache dumb-init

ENV NODE_ENV=production
WORKDIR /app

COPY --from=server-deps /build/server/node_modules ./node_modules
COPY server/package.json ./package.json
COPY server/src ./src
# The client build lands where config.clientDist expects it.
COPY --from=client-build /build/client/dist ./public

# Run as the unprivileged user that the node image already provides, rather
# than root.
USER node

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:'+(process.env.PORT||3001)+'/api/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "src/index.js"]

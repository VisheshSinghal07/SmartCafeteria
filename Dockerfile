FROM node:24-bookworm-slim AS base
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS dependencies
COPY backend/package.json backend/package-lock.json ./
COPY backend/prisma ./prisma
RUN npm ci && npm run prisma:generate

FROM dependencies AS migrate
USER node
CMD ["npm", "run", "db:migrate:deploy"]

FROM dependencies AS build
COPY backend/tsconfig.json ./
COPY backend/src ./src
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim AS dashboard
WORKDIR /web
COPY web-dashboard/package.json web-dashboard/package-lock.json ./
RUN npm ci
COPY web-dashboard/index.html web-dashboard/*config.* ./
COPY web-dashboard/src ./src
ENV VITE_API_BASE_URL=/api/v1
RUN npm run build

FROM base AS runtime
ENV NODE_ENV=production PORT=5000 UPLOAD_DIR=/app/uploads DASHBOARD_DIR=/app/dashboard
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=dashboard /web/dist ./dashboard
RUN mkdir -p "$UPLOAD_DIR" && chown node:node "$UPLOAD_DIR"
USER node
EXPOSE 5000
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=5 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:5000/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["node", "dist/server.js"]

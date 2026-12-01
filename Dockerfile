# ==============================================================================
# Stage 1: Builder (Frontend-Bundle + TypeScript-Backend + Native SQLite Addon)
# ==============================================================================
FROM node:22-alpine AS builder

WORKDIR /app

# Build-Tools für better-sqlite3 auf Alpine Linux (musl)
RUN apk add --no-cache python3 make g++

COPY package.json package-lock.json* ./
RUN npm ci

COPY tsconfig.json tsconfig.server.json vite.config.ts ./
COPY src ./src

# Baut statisches Frontend (dist/client) und kompiliert Node-Backend (dist/server)
RUN npm run build

# Dev-Dependencies entfernen, sodass nur schlanke Production-Module übrig bleiben
RUN npm prune --omit=dev

# ==============================================================================
# Stage 2: Schlankes Alpine Production-Image (DEP-1 & DEP-2)
# ==============================================================================
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV DB_PATH=/app/data/commute.db

# Runtime-Bibliothek für C++-Addons (libstdc++) bereitstellen & Datenverzeichnis für SQLite-Volume anlegen
RUN apk add --no-cache libstdc++ && \
    mkdir -p /app/data && \
    chown -R node:node /app

COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist

# Persistentes Volume für SQLite-Datenbank (DEP-2)
VOLUME ["/app/data"]

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "dist/server/index.js"]

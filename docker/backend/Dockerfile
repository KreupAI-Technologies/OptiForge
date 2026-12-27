# Build stage
FROM node:22-alpine AS builder

WORKDIR /app

# Install dependencies first (better caching). The postinstall hook runs
# `prisma generate`, so the schema must be present before npm ci.
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci

# Copy source and build
COPY . .
RUN npm run build

# Production stage
FROM node:22-alpine AS runner

WORKDIR /app

# Set production environment
ENV NODE_ENV=production

# Production dependencies only. Scripts are skipped: the postinstall hook runs
# `prisma generate`, and the Prisma CLI is a dev dependency. The generated
# client is copied from the builder instead (same Alpine engine).
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma

# Copy built assets from builder
COPY --from=builder /app/dist ./dist

# Render starts this image with scripts/render-start.sh, which can also load
# sample data files (DB_CATCH_UP=seed).
RUN apk add --no-cache bash
COPY scripts ./scripts
COPY prisma/demo-seed ./prisma/demo-seed

# Local file storage (used when S3_* is not set): writable by the app user.
# Mount a persistent volume here (docker-compose does).
RUN mkdir -p /app/uploads && chown node:node /app/uploads

# Run as the non-root user Alpine's node image provides.
USER node

# Expose backend port (NestJS reads PORT env var at runtime; default 3001 per ADR-0004).
ENV PORT=3001
EXPOSE 3001

# Health check using Terminus endpoint on $PORT
HEALTHCHECK --interval=30s --timeout=3s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://localhost:' + (process.env.PORT || 3001) + '/' + (process.env.API_PREFIX || 'api/v1') + '/health/live').then(r => r.ok ? process.exit(0) : process.exit(1)).catch(() => process.exit(1))"

# Run the application
CMD ["node", "dist/main"]

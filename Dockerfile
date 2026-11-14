# syntax=docker/dockerfile:1.7
# Multi-stage build producing a small, non-root Next.js standalone image.

FROM node:22-alpine AS base
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

# ---- dependencies -----------------------------------------------------------
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# ---- build -------------------------------------------------------------------
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Prisma needs a datasource URL at generate time only for validation; any value works.
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build" \
    DIRECT_URL="postgresql://build:build@localhost:5432/build" \
    AUTH_SECRET="build-time-placeholder-secret-not-used-at-runtime"
RUN npx prisma generate && npm run build

# ---- runtime -----------------------------------------------------------------
FROM base AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN addgroup -S nextjs && adduser -S nextjs -G nextjs

COPY --from=build --chown=nextjs:nextjs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nextjs /app/.next/static ./.next/static
COPY --from=build --chown=nextjs:nextjs /app/public ./public
# Prisma CLI + schema so `prisma migrate deploy` can run from the image.
COPY --from=build --chown=nextjs:nextjs /app/prisma ./prisma
COPY --from=build --chown=nextjs:nextjs /app/prisma.config.ts ./prisma.config.ts
COPY --from=build --chown=nextjs:nextjs /app/node_modules/prisma ./node_modules/prisma
COPY --from=build --chown=nextjs:nextjs /app/node_modules/@prisma ./node_modules/@prisma

USER nextjs
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- http://127.0.0.1:3000/login >/dev/null || exit 1

CMD ["node", "server.js"]

FROM node:26.13.1-bookworm-slim AS base
WORKDIR /app

FROM base AS build
# The SQLite driver can compile from source when no prebuilt binary is available.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates python3 make g++ \
    && rm -rf /var/lib/apt/lists/* \
    && npm install --global corepack@0.36.0
COPY . .
RUN corepack pnpm install --frozen-lockfile \
    && corepack pnpm build

FROM base AS runtime
ENV NODE_ENV=production \
    NITRO_HOST=0.0.0.0 \
    NITRO_PORT=3000 \
    NUXT_DATABASE_PATH=/app/data/tannen-tracker.sqlite

RUN install -d -o node -g node /app/data
COPY --from=build /app/.output/ ./.output/
COPY --from=build /app/scripts/migrate.mjs ./.output/server/migrate.mjs
COPY --from=build /app/drizzle/ ./drizzle/

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s \
    CMD node -e "fetch('http://127.0.0.1:' + process.env.NITRO_PORT + '/api/health').then(r => { if (!r.ok) process.exitCode = 1 }).catch(() => { process.exitCode = 1 })"
CMD ["sh", "-c", "node .output/server/migrate.mjs && exec node .output/server/index.mjs"]

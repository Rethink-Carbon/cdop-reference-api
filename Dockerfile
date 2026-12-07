# syntax=docker/dockerfile:1.7
FROM node:24-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /repo

FROM base AS build
RUN apt-get update && apt-get install -y --no-install-recommends unzip && rm -rf /var/lib/apt/lists/*
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .npmrc ./
COPY apps/api/package.json apps/api/package.json
COPY apps/docs/package.json apps/docs/package.json
COPY packages/cdop-schemas/package.json packages/cdop-schemas/package.json
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --ignore-scripts
COPY tsconfig.base.json ./
COPY packages/cdop-schemas packages/cdop-schemas
COPY apps/api apps/api
COPY apps/docs apps/docs
COPY docs docs
COPY SCHEMA-FEEDBACK.md SCHEMA-FEEDBACK.md
COPY supabase supabase
# Only the HAL Explorer download is optional; a failed TypeScript build must fail the image.
RUN pnpm --filter @cdop/schemas build && pnpm --filter @cdop/api build \
 && (node apps/api/scripts/fetch-explorer.mjs || true)
# The documentation site at /docs (ADR 0012): static pages, and their libraries' licences.
RUN pnpm --filter @cdop/docs build
# apps/api/package.json has no "files" field, so deploy copies the whole package: public/ (with
# HAL Explorer's vendored build), openapi/ and schemas/ arrive with dist/. Copying them again
# nested each inside itself (public/public); the tests fail the build if deploy stops copying them.
RUN pnpm --filter @cdop/api deploy --prod --legacy /out/api \
 && test -f /out/api/public/analytics.js && test -f /out/api/openapi/openapi.json \
 && test -f /out/api/public/atlas/cad-trust/comparison.html \
 && test -f /out/api/public/atlas/cad-trust/mapping-report.json \
 && cp -r supabase /out/api/supabase \
 && mkdir -p /out/api/public/docs \
 && (cd apps/docs/dist/docs && find . -type f ! -name '*.map' ! -path './server/*' -exec cp --parents {} /out/api/public/docs/ \;)

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=build /out/api /app
# /rels/* pages, and the MCP rel and feedback resources, are read from these at run time.
COPY docs /app/docs
COPY SCHEMA-FEEDBACK.md /app/SCHEMA-FEEDBACK.md
# Licence texts for the third-party code and data the service serves, at /licenses.
COPY THIRD-PARTY-NOTICES.md /app/THIRD-PARTY-NOTICES.md
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/index.js"]

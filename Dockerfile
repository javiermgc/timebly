# syntax=docker/dockerfile:1

# --- deps: install everything ---
FROM node:26-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# better-sqlite3 ships prebuilt binaries for linux x64/arm64 (glibc and musl), so no compiler is needed;
# --ignore-scripts skips npm's implicit node-gyp rebuild (the only other install script is macOS-only fsevents).
# Behind a TLS-intercepting proxy, pass its CA: `docker build --secret id=ca,src=/path/to/ca.pem .`
RUN --mount=type=secret,id=ca,required=false \
  if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi; \
  npm ci --ignore-scripts

# --- build: client bundle + service worker, then drop dev dependencies ---
FROM deps AS build
COPY . .
RUN npm run build \
  && npm prune --omit=dev \
  && find src -name '*.test.*' -delete \
  # better-sqlite3: keep only this platform's glibc binary, drop the SQLite sources (~25 MB).
  && keep="linux-$(node -p process.arch).node" \
  && find node_modules/better-sqlite3/prebuilds -type f ! -name "$keep" -delete \
  && rm -rf node_modules/better-sqlite3/deps node_modules/better-sqlite3/src

# --- runtime: Node runs the server's TypeScript directly (native type stripping) ---
FROM node:26-bookworm-slim AS runtime
ENV NODE_ENV=production \
    PORT=9889 \
    HOST=0.0.0.0 \
    DATABASE_PATH=/data/timebly.db \
    LOG_LEVEL=info \
    TRUST_PROXY=true
WORKDIR /app
# Pick up Debian security fixes newer than the base image, and drop npm/npx/corepack: the server only
# needs `node`, and npm's bundled dependencies are the bulk of the image's known vulnerabilities.
RUN apt-get update \
  && apt-get upgrade -y --no-install-recommends \
  && rm -rf /var/lib/apt/lists/* \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
     /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist/client ./dist/client
COPY --from=build /app/src/server ./src/server
COPY --from=build /app/src/shared ./src/shared
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 9889
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||9889)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "src/server/index.ts"]

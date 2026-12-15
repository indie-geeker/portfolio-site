# syntax=docker/dockerfile:1.7

FROM node:24-bookworm-slim AS base
RUN npm install --global --no-fund --no-audit pnpm@12.9.1 \
  && npm cache clean --force \
  && rm -rf /root/.npm /tmp/*
WORKDIR /app

FROM base AS deps
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
  pnpm install --frozen-lockfile

FROM deps AS prod-deps
RUN pnpm prune --prod --ignore-scripts

FROM deps AS build
COPY . .
ARG PUBLIC_SITE_URL
ARG PUBLIC_SITE_NAME=独立极客
ARG PUBLIC_GA4_ID=
ARG PUBLIC_UMAMI_ID=
ENV PUBLIC_SITE_URL=${PUBLIC_SITE_URL} \
    PUBLIC_SITE_NAME=${PUBLIC_SITE_NAME} \
    PUBLIC_GA4_ID=${PUBLIC_GA4_ID} \
    PUBLIC_UMAMI_ID=${PUBLIC_UMAMI_ID}
RUN test -n "$PUBLIC_SITE_URL" && pnpm build

FROM base AS runtime
# 安装 tsx 以支持容器内运行 pnpm db:migrate / admin:init / content:backup / content:restore
RUN npm install --global --no-fund --no-audit tsx@4.23.13 \
  && npm cache clean --force \
  && rm -rf /root/.npm /tmp/*

# 1. 生产依赖层：仅随 package.json / pnpm-lock.yaml 变动，日常改代码命中镜像层缓存
COPY --from=prod-deps /app/node_modules ./node_modules

# 2. 运行配置、数据库迁移与维护脚本层：变动频率低
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json ./
COPY migrations ./migrations
COPY scripts ./scripts
COPY src/lib/server ./src/lib/server

# 3. 应用构建产物层（约 3 MB）：日常更新仅增量推送/拉取此层
COPY --from=build /app/dist ./dist

RUN mkdir -p /data && chown node:node /data

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4321 \
    CONTENT_DATA_DIR=/data \
    PNPM_CONFIG_VERIFY_DEPS_BEFORE_RUN=false

USER node
EXPOSE 4321

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:4321/health?ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

CMD ["node", "dist/server/entry.mjs"]

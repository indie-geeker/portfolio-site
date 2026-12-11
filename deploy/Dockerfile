FROM node:24-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install --global pnpm@12.9.1
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ARG PUBLIC_SITE_URL
ARG PUBLIC_SITE_NAME=独立极客
ENV PUBLIC_SITE_URL=${PUBLIC_SITE_URL} PUBLIC_SITE_NAME=${PUBLIC_SITE_NAME}
RUN test -n "$PUBLIC_SITE_URL" && pnpm build

FROM node:24-bookworm-slim
RUN npm install --global pnpm@12.9.1
WORKDIR /app
COPY --from=build /app /app
RUN mkdir -p /data && chown node:node /data
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4321 CONTENT_DATA_DIR=/data
USER node
EXPOSE 4321
CMD ["node", "dist/server/entry.mjs"]

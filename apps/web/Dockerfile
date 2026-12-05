ARG REGISTRY=docker.m.daocloud.io
FROM ${REGISTRY}/library/node:22-alpine AS build

RUN corepack enable

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

ARG NPM_REGISTRY=https://registry.npmmirror.com
RUN pnpm config set registry $NPM_REGISTRY \
  && pnpm install --frozen-lockfile

COPY packages packages
COPY apps/web apps/web
COPY tsconfig.base.json ./

RUN pnpm --filter @crf/shared build \
  && pnpm --filter @crf/web build

ARG REGISTRY=docker.m.daocloud.io
FROM ${REGISTRY}/library/nginx:1.27-alpine

COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html

EXPOSE 80

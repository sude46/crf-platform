# 默认使用可访问的镜像加速地址，可通过 --build-arg REGISTRY=docker.io 切换
ARG REGISTRY=docker.m.daocloud.io
FROM ${REGISTRY}/library/node:22-alpine

RUN corepack enable

WORKDIR /app

# 先复制依赖清单，利用镜像层缓存
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

ARG NPM_REGISTRY=https://registry.npmmirror.com
RUN pnpm config set registry $NPM_REGISTRY \
  && pnpm install --frozen-lockfile

COPY packages packages
COPY apps/api apps/api
COPY tsconfig.base.json ./

RUN pnpm --filter @crf/shared build \
  && pnpm --filter @crf/api build

ENV NODE_ENV=production
EXPOSE 3000

CMD ["node", "apps/api/dist/main.js"]

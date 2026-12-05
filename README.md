# CRF 临床研究表单平台

基于 MongoDB 的可自定义 CRF 表单录入系统，支持后期追加字段、历史数据兼容、条件显隐与数据域校验。

## 技术栈

- 前端：Vue 3 + TypeScript + Vite + Element Plus + Pinia
- 后端：NestJS + Mongoose + JWT + Swagger
- 数据库：MongoDB
- 共享层：`@crf/shared`（Schema 类型、规则引擎、校验器）

## 目录结构

```text
.
├─ apps/
│  ├─ api/          # NestJS API
│  └─ web/          # Vue3 前端
├─ packages/
│  └─ shared/       # 前后端共用类型与规则引擎
├─ docker-compose.yml
└─ pnpm-workspace.yaml
```

## 环境要求

- Node.js >= 20
- pnpm >= 9
- MongoDB 6/7（本地服务或 Docker）

## 启动

```bash
# 安装依赖
pnpm install

# 构建共享包
pnpm build:shared

# 启动后端（需先启动 MongoDB）
pnpm dev:api

# 启动前端
pnpm dev:web
```

默认地址：

- 前端：http://localhost:5173
- API：http://localhost:3000/api
- Swagger：http://localhost:3000/api/docs

## 默认管理员

首次启动后端会自动创建管理员账号。仓库不保存默认密码，请先配置环境变量：

```bash
# 本地开发
cp apps/api/.env.example apps/api/.env
# 修改 apps/api/.env 中的 JWT_SECRET 和 ADMIN_PASSWORD

# Docker 部署
cp .env.example .env
# 修改 .env 中的 MONGO_PASSWORD、JWT_SECRET、ADMIN_PASSWORD
```

管理员邮箱默认为 `admin@crf.local`，密码为你设置的值。

## 冒烟测试

```bash
SMOKE_EMAIL=admin@crf.local SMOKE_PASSWORD=你的密码 SMOKE_BASE_URL=http://localhost:8080 pnpm test:smoke
```

检查健康检查、登录、项目、已发布模板、受试者、数据管理、动态数据视图等关键接口，并扫描项目、模板、受试者、提交、方案偏离、不良事件中的连续问号乱码。PowerShell 请先分别设置 `$env:SMOKE_EMAIL`、`$env:SMOKE_PASSWORD`、`$env:SMOKE_BASE_URL`，再执行 `pnpm test:smoke`。

## 演示数据

```bash
SEED_EMAIL=admin@crf.local SEED_PASSWORD=你的密码 pnpm seed:demo
```

默认补齐到 10 名受试者，包含筛选、入组、完成、退出、筛选失败等状态，以及入院、术前、术后录入数据和方案偏离、不良事件示例。脚本按姓名去重，重复执行不会重复创建受试者。

## 语音录入、OCR 与动态列

- 语音录入：文本和多行文本字段下方提供“语音录入”，使用浏览器 Web Speech API，建议 Chrome/Edge，并在 localhost 或 HTTPS 下允许麦克风权限。
- 图片识别：字段下方“图片识别”使用 Tesseract.js 在浏览器本地识别中英文，首次使用需要联网加载中文模型，图片不会上传服务器。
- 动态数据视图：受试者列表右上角进入，选择已发布模板和访视阶段，按模板字段动态生成列并展示该阶段的提交数据。

## MongoDB

本地已安装 MongoDB 时，直接使用：

```text
mongodb://127.0.0.1:27017/crf_platform
```

或使用 Docker：

```bash
docker compose up -d mongo
```

## 常用脚本

| 命令 | 说明 |
|---|---|
| `pnpm dev` | 同时启动前后端 |
| `pnpm dev:api` | 启动后端 |
| `pnpm dev:web` | 启动前端 |
| `pnpm build` | 构建 shared、api、web |
| `pnpm test` | 运行 shared 单元测试 |

## 开发进度

- [x] M1 monorepo、共享 Schema 类型、规则引擎、JWT 登录闭环
- [x] M2 模板管理、可视化设计器、动态渲染与版本发布
- [x] M3 受试者、提交数据持久化与动态表单
- [x] M4 版本兼容、条件联动、权限、导出
- [x] M5 部署与演示材料
- [x] M5 OCR 图片识别、语音录入与动态数据视图

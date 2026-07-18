# @lifeos/server

LifeOS 的可选同步/API 服务。单机模式不需要启动它；设置 `DATABASE_URL` 后使用 PostgreSQL 保存设备和同步变更。

## 运行

```bash
npm ci
cp .env.example .env
npm run dev
```

不设置 `DATABASE_URL` 时使用内存存储，适合开发接口；生产环境必须配置 PostgreSQL。

## API

```text
GET  /health
GET  /v1/devices
POST /v1/sync/push
POST /v1/sync/pull
POST /v1/ai/run       # 当前返回 AI_NOT_CONFIGURED
```

除 `/health` 外，所有接口都要求 `Authorization: Bearer <token>`。令牌通过
`LIFEOS_API_TOKENS=token:userId,another-token:another-user` 配置；生产环境还必须显式配置
`CORS_ORIGIN`。不同用户的设备和同步记录完全隔离。

每个 push change 必须携带全局唯一的 `changeId`。服务端按 `userId + changeId` 去重，
同一请求可安全重试。删除通过 `operation: "delete"` 作为墓碑传播。

PostgreSQL 表由 `migrations/` 管理；服务端启动不会自动修改数据库结构。Docker Compose
会在首次创建数据库卷时执行这些迁移。

已有数据库需要按文件名顺序执行尚未应用的迁移。例如从早期单用户版本升级时执行：

```bash
psql "$DATABASE_URL" -f migrations/002_user_isolation.sql
```

迁移会把旧记录归入 `legacy-user`，保留原有设备和同步数据。

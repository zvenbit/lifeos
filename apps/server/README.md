# @lifeos/server

LifeOS 的可选同步/API 服务。单机模式不需要启动它；设置 `DATABASE_URL` 后使用 PostgreSQL 保存设备和同步变更。

## 运行

```bash
npm install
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

同步首版使用按 `updatedAt`、`deviceId` 决胜的 Last-Write-Wins。删除通过 `operation: "delete"` 作为同步记录传播，后续再增加 tombstone 清理策略和 CRDT。

# 包 B — cnb 外围：导入器、联动注册、观测、基准

## 改动文件
- 新增 `src/legacy-store.mjs`：`readLegacyState(dir, { key, allowLocal, publicUrl })` → `{ found, state, sources }`；覆盖三文件、单文件 v1、`store.pending`（只回放 replace）、全部旧校验与默认值补齐；只读，不改名/不删除；`state` 无 `logs`/`version`。
- `src/registration-relay.mjs`：401/403 连续 3 次 → `needsAction: true` + 停止自动重试 + `lastError` 带处置提示；`sync()`、注册密钥轮换、服务器配置变化即恢复；非认证失败保留原退避；相同错误系统日志按「每 10 次或每小时」（已重复 n 次）聚合；`status()` 附加 `needsAction`；`loadRegistrationRelay` 放宽可选 `authFailures`/`needsAction`。
- 新增 `src/runtime-metrics.mjs` + `src/server.mjs` 启停：30s 采样 `eventLoopUtilization()` 与 delay p99/max，连续 2 次 ≥0.8 写一条 `system` 日志（5 分钟限频），`snapshot()` 暴露利用率与 p99/max；未动 `app.mjs`、未加 env。
- 新增 `test/legacy-fixtures/index.mjs`、`test/panel-legacy-import.test.mjs`、`test/panel-runtime-metrics.test.mjs`、`scripts/bench-store.mjs`。
- `test/registration-relay.test.mjs`、`test/panel-registration-relay.test.mjs`：残留的 `stats.json`/`logFiles`/`snapshots`/`storage.write` 断言改成 SQLite 断言（`panel.sqlite` 字节、`store.logs.page`、`metrics().writes`），夹具显式 `close()` 每个 Store。

## 验证
- 四个自测文件 → **41/41**（导入 5、观测 5、联动 20+11）。
- 导入端到端（真实数据只读副本 → `new Store()`）：11 账号 / 379 hourly / 18 daily / 11 delivery，凭据与 SSO 均解密，3 个 `.migrated-*.bak`、无残留、重启不重复导入；夹具端到端同样通过且 `requests.log` 未被触碰。
- 启动冒烟：一次性端口起 `src/server.mjs`，`POST /api/session` 200，`panel.sqlite` 与 `logs.sqlite` 落地。
- R4 旁证：真实数据 11 条 delivery 中 1 条 `failed / attempts=206`，`lastError=联动服务器未匹配注册密钥`；新逻辑第 3 次即停。

## 基准（`node scripts/bench-store.mjs`：11 账号 / 720 hourly / 每通道 1000 条 / 请求约 11KB）
| 操作 | 旧 CPU/次 | 新 CPU/次 | 旧写盘 | 新写盘 |
|---|---|---|---|---|
| `patch(checkedAt)` | 65.6ms | 0.16ms（410×） | 462KB | 1KB |
| `patch(workerUsage)` | 53.2ms | 0.16ms（340×） | 462KB | 1KB |
| `record(health)` | 56.2ms | 0.15ms（367×） | ~0 | ~0 |
| `record(request ~11KB)` | 87.4ms | 0.57ms（152×） | 475KB | 15KB |

- 探活周期（11×patch + record + patch）**1853ms → 4.7ms CPU**；空闲占 60s 周期 **3.1% → 0.01%**。
- 写量推算（20 请求/分 + 每 60s 探活）：旧约 24GB/天（仅探活就 14.7GB/天）——与线上 95GB / 2–3 天吻合；新约 0.45GB/天，同量级要 ~200 天。
- 旧实现数值与 design.md §1 实测（62/99ms）一致，说明造数与口径可信。

## 偏离设计
- 「需处理」用 `needsAction` + `lastError` 文案表达，不改前端（只保证字段向后兼容）。
- `legacy-store.mjs` 自包含：内联 `DEFAULT_SETTINGS`/`DEFAULT_SSO`/`withSsoDefaults`/`normalizeUpstreamMode`/`validateInferenceProbe`/`runtimeDefaults` 的副本，因为 `store.mjs` 反向 import 本模块；**store.mjs 改这些默认值时必须同步**。

## 遗留与风险
- `package.json` `engines.node` 仍 `>=26.12.1`（A 已记录，不在 B 所有权）。
- 同一目录开第二个 `Store` 会让旧实例句柄脱离 `db.mjs` 的 `connections` 表，Windows 上 `rmSync` 报 EPERM；建议 `Connection` 按文件做引用计数。
- 联动错误的去重计数是进程内状态，重启后首条相同错误会再记一次。

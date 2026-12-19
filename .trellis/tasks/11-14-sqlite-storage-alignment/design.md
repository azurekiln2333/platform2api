# 设计：SQLite 存储对齐与 CNB commit 成本修复

## 1. 根因（已实测，不是推断）

- 日志文件只在启动时读一次（`cnb2api-panel/src/store.mjs:482` 的 `readLog`），运行时日志 API 读内存 `store.state.logs`。**不是"每次读文件再全量解析"**。
- 真正的成本在 `Store.commit()`（`store.mjs` 约 726 行）：`structuredClone(this.state)`（含三通道日志）→ `persist()`：`documents()` 整体序列化 accounts / stats / panel，有变化的文档 `JSON.parse` → 加密 → `JSON.stringify` → 先写 `store.pending`、再写 tmp、`rename`、`unlink`，同步 `flush:true`；每个日志通道对 previous 与 entries 各做两次 `JSON.stringify` 比较。
- 线上规模实测（Node 24，11 账号 / 720 个 hourly 桶 / 每通道 1000 条，脚本在 `research/baseline-bench/`）：

  | 请求日志每条大小 | patch 一个 checkedAt | record 一条请求 | stats.json |
  |---|---|---|---|
  | 约 0.4KB | 约 19ms | 约 23ms（写盘约 11ms） | 约 467KB |
  | 约 10KB（内存里请求通道 12MB） | 约 62ms | 约 99ms | 约 467KB |

  全部是主线程同步 CPU + fsync。请求日志真实形态含 `initialMessage`（≤4000 字符）和 `requestDiagnostics`（≤64 条消息结构），所以越接近线上越慢。
- 每次 commit 约 1MB 写入（stats.json + 同量的 store.pending）× 三次 fsync，与线上约 440KB/s 的写量吻合。
- 触发频率：每个请求至少一次 `record`，健康周期（默认 60s）对每个账号 `patch` + `record`，`worker-usage` 每账号再 `patch`，联动投递每次 2 次 commit + 1 条日志。
- 未解释：容器累计读 93.7GB。运行时代码里没有整文件读取，A 包在报告里给出结论，查不到就如实写"未找到来源"。

## 2. 对齐约定（所有面板共同遵守）

参照实现：`platform2api/src/store.mjs`（已用 `node:sqlite`）。

| 项 | 约定 |
|---|---|
| 引擎 | Node 服务用内置 `node:sqlite`（`DatabaseSync`，只用 `exec` / `prepare().run/get/all` / `close`，不用 `function` / `aggregate` / session，保证 Node 24 与 26 都可用）；Python 服务沿用标准库 `sqlite3` |
| 位置 | 每个服务只写自己的数据目录；状态库与日志库分文件（日志库放日志目录，丢了不影响账号） |
| PRAGMA | `journal_mode=WAL`、`busy_timeout=5000`、`foreign_keys=ON`；日志库与运行时统计 `synchronous=NORMAL`，账号配置 / 凭证 / 设置 / SSO 这类低频写入之后必须落盘（`wal_checkpoint(FULL)` 或临时切 `synchronous=FULL`，二选一） |
| 版本 | `schema_version(version, applied_at)` + 顺序迁移数组；版本不连续或高于代码已知版本时拒绝启动 |
| 事务 | 所有写入在 `BEGIN IMMEDIATE` 事务内；先落库成功，再发布内存状态；失败抛错、内存不变 |
| 旧数据导入 | 首次启动检测到旧文件且库不存在 → 读取并校验 → **单事务**写入 + `legacy_imports(source, checksum, backup, imported_at, completed)` 清单 → 提交后把旧文件改名 `<name>.migrated-<时间戳>.bak` → 标记 completed。崩溃在任一点都可恢复；清单外还存在旧文件 → 拒绝启动并说明；校验失败 → 进程非零退出，**绝不以空库启动**，旧文件原样保留 |
| 旧日志 | 不读、不迁、不改名、不删除（用户 2026-11-14 指示，覆盖 11-11 任务 C1 的日志部分） |
| 日志保留 | 按条数或天数保留，裁剪摊销（不是每次插入都裁），有索引；列表只解析当前页，详情按 id 读 |
| 慢写观测 | 单次写事务 >50ms 记录，按操作名在 60 秒窗口内聚合（次数 / 最大耗时），不刷屏 |
| 接口 | 对外管理接口路径与响应形状不变 |
| 测试 | 临时目录夹具，测可观测行为；不写计时断言；不读写仓库 `data/` 与真实部署目录 |

## 3. cnb2api-panel 目标架构

### 3.1 文件

- `data/panel.sqlite`：账号、设置、SSO、统计、联动注册状态。
- `logs/logs.sqlite`：三个日志通道（`PANEL_LOG_DIR` 仍必须在 `PANEL_DATA_DIR` 之外）。
- `data/master.key` 沿用，AES-256-GCM 格式不变（`iv(12) | tag(16) | data` 的 base64）。

### 3.2 `panel.sqlite` 表（建议，实现可微调）

- `schema_version`、`legacy_imports`：同 platform2api。
- `settings(id=1, settings TEXT, sso TEXT)`：`sso.clientSecret` 为加密串。
- `accounts(id PK, position UNIQUE, config TEXT, secrets TEXT /*加密*/, runtime TEXT, updated_at)`：`config` 是非 `RUNTIME_FIELDS` 字段，`runtime` 是 `RUNTIME_FIELDS`。运行时高频更新只写 `runtime` 一列，不重新加密 `secrets`。`position` 保持账号顺序，增删时在同一事务内重排。
- `stats_hourly(at PK, data)`、`stats_daily(day PK, data)`（以现有 `state.daily` 的真实形状为准）。
- `meta(key PK, value)`：`tokenUsage`、`tokenUsageStartedAt`、`creditHistory`、`registrationRelay`。

### 3.3 `logs.sqlite`

- `logs(seq INTEGER PK AUTOINCREMENT, id TEXT UNIQUE, channel TEXT, at TEXT, kind TEXT, account_id TEXT, status INTEGER, model TEXT, payload TEXT)`，索引 `(channel, seq DESC)` 及 `logs.mjs` 里过滤会用到的列。
- 每通道保留最近 1000 条（与现有界面一致），裁剪摊销执行。

### 3.4 内存状态与写入语义

- `store.state` 形状不变（`settings / sso / accounts / hourly / daily / tokenUsage / tokenUsageStartedAt / registrationRelay / creditHistory`），**只去掉 `logs`**，所以 70 处 `store.state` 读方不用动。
- 日志改走 `store.logs`：`append`（由 `record()` 调用）、`page(channel, params)`、`get(id)`。`app.mjs` 现有两处读 `state.logs` 的地方（约 815、827 行）改接这里；`logs.mjs` 的过滤 / 分页 / 下载语义与响应形状保持不变，`test/panel-log-pagination.test.mjs` 必须继续通过。
- **写入语义保持"先落库、再发布"**。发布时对被改实体做 copy-on-write：绝不原地修改已发布的对象（调用方可能持有旧引用并跨 `await` 复用），`patch` 只替换被改账号对象与 `accounts` 数组。
- 热路径（每请求、每探活、每联动投递、每次 worker-usage 刷新）必须是 O(被改实体)：
  - `record(entry)`：插一行日志；若是请求，再更新当前小时桶、当天桶、全局 `tokenUsage`、涉及账号的计数，只写这些行。
  - `patch(id, fields)`：只写该账号变化的列。
  - `refreshQuotaProtection` 的派生字段语义保持：每次写入后相关账号的 `quotaProtection` 要刷新并持久化。
- 通用 `commit(mutate)` 保留给少见的配置变更和现有外部调用者（约 10 处，含 `registration-relay.mjs`）。它的成本不得随日志 / hourly 体量增长，按切片比较，只写变化的行。**B 包会同时改 `registration-relay.mjs`，A 不要碰该文件，因此 `commit(mutate)` 的签名与语义必须保持兼容。**
- 慢 commit 观测：Store 对每个写事务计时，超过 `SLOW_COMMIT_MS = 50`（常量，不加 env）则按操作名聚合，60 秒窗口内至多一条 `system` 日志（次数 / 最大耗时 / 操作名）；提供 `store.metrics()` 快照（总提交数、慢提交数、最大耗时、最近一次慢提交时间）。

### 3.5 旧数据导入（A、B 共用的接口）

B 提供 `src/legacy-store.mjs`：

```js
// 读取旧文件格式并还原成"旧 Store 构造函数得到的内存状态"（不含 logs）。
readLegacyState(directory, { key, allowLocal, publicUrl }) →
  { found: boolean,
    state: { settings, sso /* clientSecret 已解密 */, accounts /* secrets 已解密对象 */,
             hourly, daily, tokenUsage, tokenUsageStartedAt, registrationRelay, creditHistory },
    sources: [{ name: "accounts.json", path, checksum }, ...] }  // 含 store.pending 与单文件旧格式的来源
```

- 逻辑从 HEAD 的 `store.mjs` 构造函数（约 443–600 行）原样搬出：三文件格式、更早的单文件格式、全部校验与默认值补齐、`store.pending` 未完成事务的恢复（只应用 accounts / stats / panel 的 `replace`，忽略日志操作）。
- A 的 Store 启动流程：`panel.sqlite` 不存在且 `found` → 单事务写入全部状态 + `legacy_imports` 清单 → 改名 `.bak` → 标记完成；崩溃恢复、清单外旧文件冲突、校验失败退出，照 `platform2api/src/store.mjs` 的 `initialize` / `finishLegacyBackups` 结构实现。
- `master.key` 缺失但有旧文件 → 与旧版一样报错，不新建密钥。
- `FileStorage` 的运行时写入逻辑、`store.pending` 机制、`migrateLogs()` 全部删除；仅保留 B 需要的 pending 恢复读取逻辑，放进 `legacy-store.mjs`。

### 3.6 联动注册（B）

现状：`registration-relay.mjs` 退避封顶 300000ms 且无次数上限；401/403（如"联动服务器未匹配注册密钥"）永远每 5 分钟重试，每次 3 次 commit + 1 条系统日志，还会把有用的 health / wake 日志挤出 1000 条上限。线上 hxk 的联动服务器 `peer-48468f8d…` 就是这样（配置不一致，需要用户去对端或面板里修正，代码只负责不再刷）。

- 认证类失败（HTTP 401/403）累计 3 次后停止自动重试，投递状态里明确"需处理"（`status` 仍是 `failed`，加 `needsAction: true`，`lastError` 带处理提示；先读清楚现有前端 / `status()` 的消费方式，不改前端，只保证字段向后兼容）。
- 恢复条件：联动服务器配置变化、该账号注册密钥变化（`registrationTokenVersion`）、手动同步（`sync()`）。
- 非认证失败（连接 / 超时 / 5xx）保持现有退避。
- 系统日志去重：相同 `(accountId, relayServerId, status, message)` 连续重复只写首条，之后按"已重复 n 次"聚合（每小时或每 N 次一条）。

### 3.7 event loop 观测（B）

`src/runtime-metrics.mjs`：每 30 秒采样 `performance.eventLoopUtilization()`；连续超过 0.8 时写一条 `system` 日志（限频 5 分钟）；`snapshot()` 返回最近利用率、最近 event loop delay 的 p99 / max。在 `server.mjs` 里启动与停止，**不动 `app.mjs`**。

### 3.8 回滚与兼容

- 新版不再写旧文件，旧镜像读不了新数据。回滚办法：停容器 → 把 `*.migrated-*.bak` 改回原名 → 移走 `panel.sqlite` 与 `logs.sqlite` → 启动旧镜像（迁移后新增的数据丢失）。写进发布说明。
- 重新升级时如果 `panel.sqlite` 与旧文件同时存在，按 §2 拒绝启动并说明，不静默二选一。
- 旧日志文件留在原处，用户可自行删除；发布说明里提一句。

## 4. zcode2api（C）

仓库 `D:\My2KProjects\zcode2api\ZCode2api`，`zcgw-server.mjs` 单文件 3720 行，Dockerfile 用 `node:24-alpine`（`package.json` 的 `engines.node` 要从 `>=22` 提到 `>=24`）。

- 现有文件存储（按 `zcgw-server.mjs` 里的常量）：`accounts.json`（明文 JWT 数组，8 处整文件 `writeFileSync` 重写，非原子）、`pool-settings.json`、`pool-state.json`（2 秒防抖 + 每分钟落盘）、`keys.json`、`security.json`、`onboard-flows.json`、`usage.jsonl`（追加 + 启动时读最后 6000 行）、`auth.json`（面板登录，已是 tmp+rename）。
- 新增 `zcgw-store.mjs`（SQLite 访问层，单一职责），`zcgw-server.mjs` 里所有对上述文件的读写改走它；库文件 `data/zcode.sqlite`。
- 旧 `accounts.json` / `pool-settings.json` / `pool-state.json` / `keys.json` / `security.json` / `onboard-flows.json` / `auth.json` 首次启动按 §2 导入并改名 `.bak`。`usage.jsonl` 不导入、不删除；新用量日志进库（保留最近 6000 条，内存环形缓冲可保留，但持久化改为插入行）。
- 账号 JWT 原先就是明文：本次**不新增加密**（没有 master.key 体系，引入会带来丢密钥丢账号的新风险），在报告里记为后续项。
- `zcgw-auto-claim.mjs` / `zcgw-version.mjs` 的小缓存文件不在本次范围。
- `tests/` 里依赖文件布局的测试（`coding-persistence.test.mjs` 等）随存储改成临时目录夹具 + SQLite。

## 5. platform2api

已是 SQLite，是参照实现，不需要改。若 cnb / zcode 的对外接口形状有任何变化，要同步 `src/adapters/cnb.mjs` / `zcode.mjs`；本任务要求形状不变，所以预期零改动。收尾时调度者更新 README 的数据目录说明。

## 6. codebuddy2api（D）

仓库 `D:\My2KProjects\codebuddy2api-main\codebuddy2api`（Python，v1.7.0）。它已经是 SQLite 的"参照实现"：`audit_store.py`（请求 / 事件日志，WAL）、`control_store.py`（控制面、api_keys、gateway_secrets）、`state_store.py`（把 `admin-sessions.json`、`credential-cooldowns.json`、`model-site-blocks.json`、`credits-ledger.json`、`trial-ledger.json`、`model-catalog*.json`、`usage-snapshots.json` 导入库，清单表 `state_imports`）。

仍看到文件写入的地方：`credential_io.py`（`.info` 凭据文件原子写）、`credential_cooldowns.py`、`credits.py`（两处）、`model_blocks.py`、`admin_auth.py`、`media_store.py`、`backups.py`。**这些是只读 grep 的结果，哪些是历史兼容路径、哪些是运行时热路径没有核实**，所以 D 先核查再动手：

1. 读代码，列清单：每一项持久化写入（文件 / 表）、写入频率、是否热路径、是否已被 `state_store` 接管，写进 `reports/D.md` 的"核查"一节。
2. 只改"仍在运行时反复写文件、且已有 SQLite 模式可套用"的部分；凭据（`.info`）：数据库为运行时的唯一真源，`.info` 文件保留为**导入 / 导出交换格式**（现有"从导入目录导入"功能不变）。
3. **停止条件**：若凭据入库要改动超过 8 个文件，或会改变导入目录 / 备份 / 对外接口的约定，就不要改代码，把方案和风险写进报告交给调度者。
4. 保持现有测试套件通过；新增的迁移走 `state_imports` 同款清单。

## 7. 风险

| 风险 | 缓解 |
|---|---|
| 导入逻辑出错导致线上账号丢失 | 单事务 + 清单 + `.bak` 不删除；导入前后内存状态逐项对比的测试；调度者发布前用真实数据副本只读加载验证 |
| 去掉整体 clone 后原地修改已发布对象 | 强制 copy-on-write，并有测试：调用方持有的旧账号对象在 `patch` 后不变 |
| 通用 `commit(mutate)` 仍被热路径调用 | 评审时 grep 全部调用点，热路径必须走专用方法 |
| `node:sqlite` 在 Node 24 / 26 行为差异 | 只用最小 API 子集；测试在本机 Node 24 跑，镜像是 Node 26.12.1，发布前用 26 的镜像再冒烟一次 |
| 发布即自动上线（watchtower） | 先在本地用真实数据副本冒烟；发布前由调度者向用户确认 |

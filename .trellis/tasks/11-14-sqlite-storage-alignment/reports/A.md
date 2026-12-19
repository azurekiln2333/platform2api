# 包 A — cnb 核心：SQLite Store

## 改动文件
- 新增 `src/db.mjs`：`Connection`（WAL、`busy_timeout=5000`、`foreign_keys=ON`、`synchronous`、事务、`checkpoint()`、`schema_version` 迁移、惰性重开）、`LogStore`（日志表 + 索引、每 200 次 append 摊销裁剪到 1000、`append/replace/page/all/get/count`，搜索在 SQL 侧用 `instr` 保持旧语义）、`closeDatabases()`。
- 重写 `src/store.mjs`：`data/panel.sqlite`（`settings/accounts(position,config,secrets,runtime)/stats_hourly/stats_daily/meta/legacy_imports`）；`initialize()` 启动即导入（单事务写全部行 + 清单，再改名 `.migrated-<ts>.bak`，`finishLegacyBackups()` 支持崩溃续做）；`commit/patch/record/create/update/remove/settings` 全部行级增量 + 脏检查（`persisted` 缓存上次序列化文本），凭据未变不重新加密；`metrics()` 与 >50ms 慢写系统日志（60s 去重）；`assertNoLegacyFiles()` 拒绝"库与旧文件并存"。
- `src/file-storage.mjs` 只保留日志分类（`logChannel`、`LOG_RETENTION`），不再做任何文件写入。
- `src/logs.mjs`：`queryLogs` 委托 `logs.page(...)`。
- `src/app.mjs`：两处日志读取改 `store.logs.get(id)` / `queryLogs(store.logs, ...)`，响应形状不变。
- `README.md`：数据目录树、文件表、加密边界、写入语义、备份与**回滚步骤**（R9）。
- 测试：重写 `test/panel-storage.test.mjs`（13 项）、新增 `test/panel-sqlite-import.test.mjs`（10 项）、新增 `test/support/sqlite-fixture.mjs`；`panel-quota-protection`/`panel-token-usage`/`panel.test`/`panel-log-pagination`/`panel-usage-history`/`panel-auth`/`panel-upstream-mode`/`panel-credit-rates`/`panel-inference-probe` 改为行级夹具。

## 验证
- `npm test`：**587/587 通过**（基线 563；新增 24 项 = 13 storage + 10 import + 1 其它）。
- `node --test test/panel-storage.test.mjs` 13/13；`node --test test/panel-sqlite-import.test.mjs` 10/10。
- 覆盖：`patch` 只改 1 行且 `store.encrypt` 调用 0 次；`record` 只加 1 行日志 + 当前小时桶/当天桶/涉及账号；写入行数与日志、hourly 体量无关（`total_changes()` 差值）；每通道保留 1000 条互不影响；旧 `*.log` 内容不变且不加载；写库失败抛错且 `state` 不变；旧账号对象不被原地修改；重启后 `deepEqual(state)`；导入的清单/`.bak`/幂等/崩溃恢复/清单外冲突/校验失败不留空库。

## 偏离设计
- `file-storage.mjs` 未删除，降级为纯分类模块（`db.mjs` 与测试仍引用 `logChannel`/`LOG_RETENTION`）。
- 新增 `assertNoLegacyFiles()`：设计只要求"导入后改名"，实现额外在每次启动校验，旧文件重新出现即拒绝启动（§3.8 单一数据源）。
- `record()` 对 audit/system 条目跳过事务（只写日志行），避免无意义 `BEGIN IMMEDIATE`。
- `state.version` 升为 2 且去掉 `logs`；日志只进 `logs/logs.sqlite`，不进内存快照。

## 93.7GB 读量
未找到来源。`readFileSync`/`statSync`/`existsSync` 在热路径只剩 `app.mjs` 的静态前端资源（每次请求 `existsSync`+`statSync`+`readFileSync`，无缓存）；`master.key`/`gateway.key` 只在启动读一次；日志与状态不再按请求读文件。面板进程自身无法解释该读量，怀疑来自容器/宿主侧（镜像拉取、stdout 日志轮转、外部备份全量复制 `data/`+`logs/`）。可选后续：启动时把 `web/dist` 读入内存。

## 遗留与风险
- `package.json` 的 `engines.node` 仍是 `>=26.12.1`，本机 Node 24.15.0 实测 `node:sqlite` 可用；未改（不在本包所有权内）。
- `src/credit-rates.mjs:10`、`src/usage-history.mjs:10` 的注释仍写"commit 每次请求克隆全量状态"，已过时；未改（非本包文件）。
- 单进程假设不变：多进程不能共享同一数据目录（WAL + 单写者）。
- 无阻塞：`reports/B-legacy-ready.md` 已出现，导入流程已接入并测试。

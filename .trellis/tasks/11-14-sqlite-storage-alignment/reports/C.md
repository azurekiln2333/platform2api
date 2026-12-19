# 包 C — zcode2api 存储迁 SQLite

## 改了什么

- 新增 `zcgw-store.mjs`（~470 行）：`data/zcode.sqlite` 单一库，表 `settings / auth / accounts / pool_state / keys / security / flows / usage / meta / legacy_imports`。只用 `exec` / `prepare().run|get|all` / `close`。
- PRAGMA：`journal_mode=WAL`、`busy_timeout=5000`、`foreign_keys=ON`、`synchronous=NORMAL`；账号 / 密钥 / 设置 / SSO / 流程这类低频写入提交后 `wal_checkpoint(FULL)`。所有写事务走 `BEGIN IMMEDIATE`，先落库再发布内存状态。
- 迁移：`schema_version` + 顺序迁移数组，版本不连续或高于代码已知版本拒绝启动。
- 导入：首次启动检测旧文件 → 单事务写全部状态 + `legacy_imports` 清单 → 提交后改名 `<name>.migrated-<ts>.bak` → 标记 completed。崩溃恢复（清单未完成 + 源文件仍在 → 再改名）、清单外旧文件 / 迁移后复现 → 拒绝启动、校验失败 → 抛错并删除刚建的空库（绝不空库启动）。`usage.jsonl` 不读、不迁、不改名、不删除。
- 行级写入：`accounts` 按 position 做 JSON 比对只改变化行；`pool_state` 按 uid upsert；`keys` 按 id 只写变化的密钥（用量计数每请求更新也只动一行）；`usage` 只追加、每 128 条摊销裁剪到 6000；`flows` 按 id upsert + 删除消失的。
- 慢写观测：单事务 >50ms 按操作名计入 60 秒窗口，窗口结束后的下一次慢写输出一条汇总（次数 / 最大耗时）；`store.metrics()` 给 commits / slow / maxMs / lastSlowAt / changes（`total_changes()`）/ 窗口。
- `zcgw-server.mjs`：`AUTH_FILE / ACC_FILE / SETTINGS_FILE / STATE_FILE / KEYS_FILE / USAGE_FILE / SEC_FILE / FLOW_FILE` 全部删除，10 处整文件读写改走 store（auth、账号增改、编码凭证持久化、身份识别、refreshAfterAuthorization、调度参数、调度状态、密钥、安全规则、授权流、用量）。调度状态的 2 秒防抖 / 每分钟落盘保留，落盘变成变化行 upsert。
- `package.json`：`engines.node >= 24`，`check` 加 `zcgw-store.mjs`；`scripts/ci-backend.sh` 同步。`Dockerfile` COPY 列表补 `zcgw-store.mjs`（**必须**，否则镜像启动即挂），`.dockerignore` 加 `zcode.sqlite*`。README 数据文件表与 compose 头部注释改为 SQLite + 回滚办法。
- 测试：新增 `tests/store.test.mjs`（9 项：导入 / 幂等 / 崩溃恢复 / 坏文件退出且不留空库 / 复现旧文件拒绝 / 写失败不留脏数据 / 只改变化行 / 用量保留裁剪 / 慢写聚合）与 `tests/helpers/store.mjs`（只读观察）。`auth-sso` / `coding-persistence` / `console-onboard` / `console-refresh` 改为读 SQLite；`console-onboard` 模拟"运行中账号被删"改用直接写库。旧格式夹具保留，顺带覆盖导入路径。

## 怎么验证

- `npm run check`：通过（Version verified: 1.3.1）。
- `npm test`：136 项 / 134 通过 / 2 跳过 / 0 失败（基线 127 / 125 / 2 / 0，新增 9 项全绿）。
- 端到端冒烟（Node 24.15，临时目录 + 旧格式夹具）：启动即导入并改名 3 个 `.bak`；`/api/settings` PATCH、`/keys` 建密钥、账号 PATCH 均落库；重启后账号、密钥、设置、会话密钥不变；账号记录为 `{"label":"acc1",...,"disabled":true,"weight":4}`。

## 偏离设计 / 需要注意

- 设计 §2 说"状态库与日志库分文件"，§4 明确 zcode 用单库 `data/zcode.sqlite`；按 §4 实现（用量表在同库，只追加 + 摊销裁剪），未拆第二个文件。
- 旧版 `pool-state.json` 实际从未落盘（`savePoolState` 写的是未定义的 `POOL.stateFile`，异常被空 catch 吞掉）。本次顺带修好：调度状态现在真的会持久化。**行为变化**：重启后冷却 / 降权 / 成功率会恢复（和 README 一直宣称的一致）。
- 旧 `accounts.json` 解析失败时，旧行为是"打错误日志 + 以空池启动"；现在按 §2 改为导入失败即抛错退出，旧文件原样保留。
- 测试原在服务运行时删数据目录，SQLite 的 `-wal/-shm` 句柄会让 `rm` 报 EBUSY；已改为先停服务再删（`auth-sso` 4 处）。

## 遗留与风险

- 账号 JWT 仍是明文（库文件 chmod 600、目录 0700）。按 §4 本次不新增加密；后续若要加，需要 master.key 体系 + 导入时补加密，属于独立任务。
- `zcgw-auto-claim.mjs`（`auto-claim.json`）与 `zcgw-version.mjs`（`zcode-version-cache.json`）仍是文件，按 §4 不在本次范围。
- 未提交、未推送（按规则）。发布前建议用 Node 26 镜像再冒烟一次（本机只有 Node 24.15，`node:sqlite` 只用最小 API 子集）。
- 回滚：停容器 → `*.migrated-*.bak` 改回原名 → 移走 `zcode.sqlite*` → 起旧镜像；新版产生的数据会丢。

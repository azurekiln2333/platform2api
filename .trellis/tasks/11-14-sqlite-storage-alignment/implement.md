# 执行计划：SQLite 存储对齐与 CNB commit 成本修复

先读 `prd.md`、`design.md`，再读本文件里属于你的工作包。UI 不涉及。

## 通用规则（所有工作包）

1. **禁止** `git commit / push / stash / reset / checkout / branch`；只改本包"文件所有权"内的文件。发现越界问题写进报告，不要自己改别人的文件。
2. 用绝对路径工作（你的终端目录是 `D:\My2KProjects\platform2api`，目标仓库不在这里）：
   - cnb：`D:\My2KProjects\cnb2api-panel`（Node，`npm test`，本机 Node 24，基线 563 项全绿）
   - zcode：`D:\My2KProjects\zcode2api\ZCode2api`（Node，`npm test`、`npm run check`）
   - codebuddy：`D:\My2KProjects\codebuddy2api-main\codebuddy2api`（Python）
3. 仓库里的未跟踪目录（`.agents/`、`.claude/`、`.codebuddy/`、`.codex/`、`.cursor/`、`.dsh/`、`.pi/`、`.trellis/` 等）一律不碰。
4. 测试：临时目录夹具，测可观测行为（哪些行被改写、日志是否追加、恢复语义、对象是否被原地修改），**不写计时断言**；不读写仓库内 `data/` 与真实部署目录；测试里不得出现真实凭证。
5. 代码风格跟随周边文件（注释密度、命名、惯用写法）。不新增第三方依赖、不新增环境变量。
6. 完成后写 `D:\My2KProjects\platform2api\.trellis\tasks\11-14-sqlite-storage-alignment\reports\<包ID>.md`，**不超过 40 行**：改了哪些文件、怎么验证（命令 + 结果数字）、偏离设计之处、遗留与风险。不贴大段代码，不写任何凭证内容。写完把自己停在空闲状态。
7. 遇到阻塞（设计冲突、测试无法通过且原因不在本包）：在报告里写清楚阻塞点后停下，不要绕过去硬改。

## 包 A — cnb 核心：SQLite Store（pi，最重）

仓库：cnb2api-panel。读 design.md §1、§2、§3.1–3.5、§3.8。

文件所有权：`src/store.mjs`、新增 `src/db.mjs`（可自行拆分更多模块）、`src/file-storage.mjs`（改成不再承担运行时写入，可删除；pending 恢复逻辑交给 B 的 `legacy-store.mjs`）、`src/app.mjs`（仅两处日志读取）、`src/logs.mjs`、`src/pool.mjs` / `src/worker-usage.mjs` / `src/audit.mjs` 等里**把热路径的 `store.commit(...)` 调用改成专用方法**的那几行、`README.md` 的数据目录与备份说明、受影响的既有测试 `test/panel-storage.test.mjs`、`test/panel-log-pagination.test.mjs`、其它读写日志文件或 `store.state.logs` 的测试、新增 `test/panel-sqlite-*.test.mjs`。
**不要碰**：`src/registration-relay.mjs`（B）、`src/legacy-store.mjs`（B）、`src/runtime-metrics.mjs`（B）、`src/server.mjs`（B）。

步骤：
1. 先 grep 并列出全部 `store.commit(`、`store.state.logs`、`store.record(`、`store.patch(` 调用点，区分热路径（每请求 / 每探活 / 每联动投递 / 每次 worker-usage）与少见配置变更。
2. `src/db.mjs`：打开两个库、PRAGMA、`schema_version` 迁移、事务助手、行级读写；`logs.sqlite` 的日志表、索引、摊销裁剪、`append / page / get`。
3. `Store`：加载（从 SQLite 还原 `state`，形状不变，去掉 `logs`）、`record` / `patch` / `create` / `update` / `remove` / `settings` 等改为增量写入 + copy-on-write 发布；通用 `commit(mutate)` 保持签名兼容并按切片只写变化的行；`refreshQuotaProtection` 语义保持；慢 commit 观测与 `store.metrics()`。
4. `app.mjs` 两处日志读取改接 `store.logs`，响应形状不变。
5. **等 `reports/B-legacy-ready.md` 出现**（B 完成 `legacy-store.mjs` 的标记文件）后接入导入流程（design.md §3.5）。在此之前先做 2–4。
6. 全部测试：`npm test` 全绿。新增测试至少覆盖：
   - `patch` 只改被改账号的 `runtime` 列，不重新加密任何 `secrets`（对 `store.encrypt` 打桩计数为 0）；用 `select total_changes()` 差值断言写入行数与日志 / hourly 体量无关；
   - `record(request)` 只新增一行日志，且只更新当前小时桶 / 当天桶 / 涉及账号；
   - 日志每通道只保留最近 1000 条，通道互不影响；旧 `*.log` 文件存在时内容不变且不被加载；
   - 发布语义：写库失败（如关闭连接）时抛错且 `store.state` 不变；调用方持有的旧账号对象在 `patch` 后不被修改；
   - 重启后状态等于重启前（账号、凭证、设置、SSO、统计、联动注册状态）；
   - 导入：见 B 的夹具；A 负责"Store 启动即导入"这一层的测试（清单、`.bak`、幂等、崩溃恢复、清单外旧文件冲突、失败退出且不留空库）。
7. 在报告里回答：93.7GB 读量是否能在代码里找到来源（查 `readFileSync` / `statSync` / `existsSync` 在热路径的使用）；找不到就写"未找到来源"。

## 包 B — cnb 外围：导入器、联动注册、观测、基准（pi）

仓库：cnb2api-panel。读 design.md §3.5–3.7。

文件所有权：新增 `src/legacy-store.mjs`、`test/legacy-fixtures/**`、`test/panel-legacy-import.test.mjs`、`src/registration-relay.mjs`、`test/panel-registration-relay.test.mjs` / `test/registration-relay.test.mjs`、新增 `src/runtime-metrics.mjs`、`src/server.mjs`、新增 `test/panel-runtime-metrics.test.mjs`、新增 `scripts/bench-store.mjs`。
**不要碰**：`src/store.mjs`、`src/db.mjs`、`src/file-storage.mjs`、`src/app.mjs`（A）。

顺序（先做 1，因为 A 在等它）：
1. **导入器** `src/legacy-store.mjs`，接口见 design.md §3.5。从 HEAD 的 `store.mjs` 构造函数搬逻辑（用 `git show HEAD:src/store.mjs` 对照，不要改 HEAD 的文件）；覆盖三文件格式、更早的单文件格式、`store.pending` 恢复。夹具放 `test/legacy-fixtures/`：用确定性的**测试专用** master.key 与合成账号生成（不要用真实数据）；测试用例包含正常、单文件旧格式、带 `store.pending`、文件损坏、缺 master.key 五种。测试通过后写 `reports/B-legacy-ready.md`（一行字即可，A 以此为信号）。
2. **联动注册**，design.md §3.6：读 `registration-relay.mjs` 全文与 `status()` / `reconcile()` / `sync()` 的消费方，实现认证失败停止自动重试 + `needsAction` + 恢复条件 + 系统日志去重；补行为测试（401/403 三次后不再调度、配置变化 / 手动同步后恢复、相同错误只记一条带重复计数、网络类失败仍按退避）。不改前端。
3. **event loop 观测**，design.md §3.7，`src/runtime-metrics.mjs` + `server.mjs` 启停；测试注入伪 `performance` 与伪时钟，不依赖真实时间。
4. **基准**：**等 `reports/A.md` 出现**后再做。`scripts/bench-store.mjs` 用 `research/baseline-bench/` 的造数方法，对比旧（`git show HEAD:src/store.mjs` 等取出到临时目录）与新 Store：11 账号、每通道 1000 条、请求日志每条约 10KB、720 个 hourly 桶；模拟 60 秒探活周期（每账号 `patch` + `record(health)` + 一次 worker-usage `patch`）与一段请求流量；输出每次提交的 CPU 毫秒（`process.cpuUsage`）、event loop 利用率、写入字节数。不进 `npm test`。结果写进报告，说明空闲 CPU 是否回到个位数百分比。
5. **真实数据导入校验**（用户 2026-11-11 在 11-11 任务里授权过"复制真实凭证到临时目录联调"，此处只沿用其最保守的一部分）：把 `D:\My2KProjects\data\cnb\` 下的 `accounts.json`、`panel.json`、`stats.json`、`master.key` **复制**到临时目录，用 `readLegacyState` 加载并统计账号数、是否有校验失败；**不启动服务、不联网、不修改或删除原文件、不把任何凭证内容写进报告 / 日志 / 夹具 / git**。报告里只写文件名与账号数。

## 包 C — zcode2api：存储迁 SQLite（pi）

仓库：zcode2api。读 design.md §2、§4。

文件所有权：整个 `D:\My2KProjects\zcode2api\ZCode2api`（除 `node_modules/`、`dump/`、未跟踪的 AI 工具目录）。

步骤：
1. grep 出 `zcgw-server.mjs` 中对 `ACC_FILE`、`SETTINGS_FILE`、`STATE_FILE`、`KEYS_FILE`、`USAGE_FILE`、`SEC_FILE`、`FLOW_FILE`、`AUTH_FILE` 的全部读写点，列清单。
2. 新增 `zcgw-store.mjs`；`zcgw-server.mjs` 的读写全部改走它；调度状态的 2 秒防抖 / 每分钟落盘保留，但落盘变成对变化行的 upsert。
3. 首次启动导入旧文件（design.md §2 的导入协议），`usage.jsonl` 不导入。
4. `package.json` 的 `engines.node` 提到 `>=24`，`check` 脚本把新文件加进去。
5. 受影响的既有测试改为临时目录夹具；新增存储测试（导入、幂等、崩溃恢复、校验失败退出、原子性、用量日志保留 6000 条）。
6. `npm run check` 与 `npm test` 全绿。

## 包 D — codebuddy2api：核查并补齐（pi）

仓库：codebuddy2api。读 design.md §2、§6。**先核查、后动手，有停止条件**。

文件所有权：`D:\My2KProjects\codebuddy2api-main\codebuddy2api\app/**`、`tests/**`。不动 `archive/`、`dist/`、`web/`、`preview/`。

步骤：
1. 按 design.md §6 第 1 点写出核查清单（先写进 `reports/D.md` 的"核查"一节）。
2. 只补齐仍在运行时反复写文件、且已有 SQLite 模式可套用的部分，沿用 `state_store.py` 的 `state_imports` 导入清单；`.info` 凭据文件保留为导入 / 导出交换格式。
3. 触发 §6 的停止条件就停手，报告里写方案与风险。
4. 现有测试套件通过（先跑一遍记录基线再改）。

## 调度者收尾（Claude）

1. 各包报告齐全后：cnb `npm test`、zcode `npm test` + `npm run check`、codebuddy 测试、platform2api `npm test`。
2. 抽查：`git diff --stat`、grep 热路径是否还有通用 `commit(`、导入与发布语义、基准结果。
3. 用 Node 26.12.1 镜像在本地冒烟（真实数据副本只读加载 → 启动 → 查日志页）。
4. 向用户汇报结果与回滚说明，**经用户确认后**才提交并走 `.github/workflows/build-and-release.yml` 发布 cnb（线上 watchtower 会自动拉取 `:latest`）；zcode / codebuddy 是否发布由用户决定。
5. 更新 platform2api README 的数据目录说明；`.trellis/spec` 补存储约定（`trellis-update-spec`）。

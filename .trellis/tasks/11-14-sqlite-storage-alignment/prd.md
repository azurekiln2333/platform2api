# SQLite 存储对齐与 CNB commit 成本修复

## 背景

- 线上 `cnb2api-panel`（容器 `platform2api-cnb-1`）Node 主线程 CPU 突发 60–100%，网络流量并不高；容器累计写盘约 95GB / 2–3 天。
- 根因已用线上规模数据实测复现（见 design.md §1）：`Store.commit()` 每次都整体 `structuredClone` 全部状态，并对三个日志通道（每通道最多 1000 条，请求日志每条带 `initialMessage` / `requestDiagnostics`，可达约 10KB）做整体 `JSON.stringify` 比较，再把 `stats.json`（约 0.5MB）整体重写并 fsync 三次。成本随日志与统计体量线性增长，且每次探活、每个请求、每次联动投递都是一次完整 commit。
- 用户 2026-11-14 指示：账号存储、日志存储改用 SQLite，不再靠纯文件写；原来的日志能不管就不管；账号凭证必须导入；几个面板对齐。
- 这落实了 `11-11-true-unified-console` 第二波的 R10 / C1（cnb2api-panel、zcode2api 迁 SQLite），其中"旧日志也导入"被本任务覆盖为"旧日志不迁移"。

## 需求

- R1 cnb：commit 成本不随日志 / 统计体量增长。日志不再进入内存快照，不再整体序列化；账号、设置、统计只写真正变化的行。
- R2 cnb：首次启动自动把旧 `accounts.json` / `panel.json` / `stats.json`（含 `store.pending` 未完成事务、更旧的单文件格式）导入 SQLite。账号凭证、SSO 密钥、设置、运行时字段、统计、联动注册状态零丢失，沿用原 `master.key`。
- R3 cnb：旧 `requests.log` / `audit.log` / `system.log` 不读取、不迁移、不改名、不删除。
- R4 cnb：联动注册遇到认证类失败（401/403）不再每 5 分钟无限重试；停止自动重试并给出"需处理"状态；相同错误不再每次写一条系统日志。
- R5 cnb：慢 commit（>50ms）与 event loop 利用率有观测，能在系统日志里一眼看出。
- R6 zcode2api：账号 / 密钥 / 设置 / 调度状态 / 接入流程 / 用量日志迁 SQLite，旧账号与密钥自动导入，旧用量日志不迁移。
- R7 codebuddy2api：核查仍在用文件存储的账号 / 凭据 / 状态路径，按其已有的 SQLite 模式补齐；风险过大则只出方案不动代码（design.md §6 的停止条件）。
- R8 对外管理接口的路径与响应形状不变，`platform2api` 的适配器（`src/adapters/*.mjs`）不需要改。
- R9 发布说明写清回滚办法（新版数据不再被旧镜像读取）。

## 验收

- AC1 用接近线上规模的数据（11 个账号、三通道各 1000 条日志、请求日志每条约 10KB、30 天 hourly）：新版 `patch`、`record` 的写入量与日志 / 统计体量无关。自动化测试验证"哪些行被改写、日志是否只追加一行、旧日志文件未被触碰"，不使用计时断言。
- AC2 基准脚本对比旧 / 新：空闲（仅探活周期）CPU 回到个位数百分比，无持续突发；结果写进 B 的报告。
- AC3 导入测试：旧格式夹具启动后账号、凭证、SSO、设置、统计与旧版加载出的内存状态逐项相等；旧文件改名为 `.migrated-<时间戳>.bak`；重启不重复导入；导入中途崩溃可恢复；导入失败时进程退出且不留空库。
- AC4 联动注册：认证类失败累计 3 次后不再自动重试；配置变更（联动服务器 / 注册密钥）或手动同步后恢复；系统日志对相同错误只记一条并带重复计数。
- AC5 cnb `npm test` 全绿；zcode `npm test` 与 `npm run check` 全绿；codebuddy 的测试套件与改动前一致或更好。
- AC6 `platform2api` 现有测试不受影响（`npm test`）。

## 约束

- 线上数据（`accounts.json`、`master.key`、`panel.json`、`stats.json`）必须原样可加载。
- 不新增第三方原生依赖：Node 服务只用内置 `node:sqlite`。
- 环境变量保持精简：能在面板里配的不进 env，不为本任务新增 env。
- 所有子仓库的未跟踪目录（`.agents/`、`.claude/`、`.codex/`、`.pi/` 等）不得提交。
- 不提交、不推送；发布由调度者在测试全绿并经用户确认后执行（线上跑着 watchtower，`:latest` 发布后会被自动拉取）。

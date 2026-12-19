# 包 B 进度（等待 reports/A.md 后补做基准，再写 B.md）

## 已完成

1. **导入器** `src/legacy-store.mjs`（+`test/legacy-fixtures/index.mjs`、`test/panel-legacy-import.test.mjs`）
   - `readLegacyState(directory, { key, allowLocal, publicUrl })` → `{ found, state, sources }`；state 无 `logs`/`version`，`secrets` 与 `sso.clientSecret` 已解密，`quotaProtection` 已刷新。
   - 覆盖三文件、单文件 v1、`store.pending`（只回放 replace）、损坏/缺 key/key 长度非法/孤立 accounts.json、空目录。
   - 自包含：不 import `store.mjs`（A 正在重写，且会反向 import 本模块）；内联了 `DEFAULT_SETTINGS` / `DEFAULT_SSO` / `withSsoDefaults` / `normalizeUpstreamMode` / `validateInferenceProbe` / `runtimeDefaults` 的副本，**若 A 改了这些默认值需同步**。
   - `node --test test/panel-legacy-import.test.mjs` → 5/5 绿。信号文件 `B-legacy-ready.md` 已在 03:08 写好。

2. **联动注册** `src/registration-relay.mjs`（design §3.6）
   - 401/403 连续 3 次 → `needsAction: true`、`nextAttemptAt = MAX_SAFE_INTEGER`、`lastError` 追加"已暂停自动重试，请核对注册密钥后手动同步"，`run()` 显式跳过；非认证失败保持原退避。
   - 恢复：手动 `sync()`（force）、register 令牌轮换（revision 变化）、联动服务器 origin/配置变化 —— 均重建 delivery 自然清零。
   - `status()` 新增 `needsAction`（前端未改，附加字段）。
   - 系统日志去重：相同 `(accountId, serverId, status, message)` 连续重复只写首条，之后每 10 次或每 1 小时写一条"…（已重复 n 次）"；`lastError` 长度仍 ≤160。
   - `loadRegistrationRelay` 宽放可选的 `authFailures` / `needsAction`（其余校验不变）。
   - `node --test test/registration-relay.test.mjs` → 20/20；`test/panel-registration-relay.test.mjs` → 11/11。

3. **event loop 观测** `src/runtime-metrics.mjs` + `src/server.mjs` 启停（未动 `app.mjs`）
   - 30 秒采样 `eventLoopUtilization()` 差值 + `monitorEventLoopDelay` 的 p99/max；连续 2 次 ≥0.8 写一条 `system` 日志，5 分钟内不重复。
   - `snapshot()`：utilization / samples / elevatedSamples / notices / delayP99Ms / delayMaxMs。依赖全部可注入。
   - `node --test test/panel-runtime-metrics.test.mjs` → 5/5。
   - 启动冒烟（临时目录 + 一次性端口，未动任何真实数据）：`src/server.mjs` 起来后打印 `[panel] http://127.0.0.1:19099`，`POST /api/session` 返回 200，`data/panel.sqlite`、`logs/logs.sqlite` 均已创建。

4. **真实数据导入校验**（只读副本，未启动服务、未联网、原文件未动）
   - 复制 `accounts.json` / `panel.json` / `stats.json` / `master.key` 到临时目录后 `readLegacyState`：`found: true`，账号 **11** 个（11 个凭据全部解密成功），hourly **379** 桶，daily **18** 天，SSO clientSecret 解密成功，联动服务器 1 台 / delivery 11 条，无校验失败。
   - 旁证 R4 前提：delivery 中 1 条 `failed / attempts=206`，`lastError = 联动服务器未匹配注册密钥`（新逻辑第 3 次即停）。临时目录已删除，报告内无任何凭证。
   - **端到端复核**（A 于 04:34 接好 `readLegacyState` 后）：同一份真实数据副本交给 `new Store()`，得到 11 账号 / 379 hourly / 18 daily / 11 delivery，凭据与 SSO 密钥均解密，3 个旧文件改名为 `.migrated-*.bak`、无残留、二次启动不重复导入。（夹具数据的端到端同样通过，`requests.log` 未被触碰。）

## 顺带修好的（都在包 B 文件所有权内）

- `test/registration-relay.test.mjs`、`test/panel-registration-relay.test.mjs` 里仍在读 `stats.json` / `logFiles` / `snapshots` / `storage.write` 的地方改成 SQLite 断言（`panel.sqlite` 字节、`store.logs.page`、`store.metrics().writes`）；并让夹具显式 `close()` 每个 Store，消掉 Windows 上临时目录 EPERM 的 5 项失败。
- 这两个文件在 implement.md 里同时出现在 A、B 两边（A：其它读写日志文件的测试；B：`test/registration-relay*.test.mjs`），我按 B 的所有权改了；**若 A 也在改同一处，保留语义等价的一份即可**。

## 未完成

- **基准** `scripts/bench-store.mjs`：脚本已写好并干跑验证过（旧实现从 `git show HEAD:src/store.mjs` + `HEAD:src/file-storage.mjs` 取到临时目录，其余依赖当前源码；两边用同一套造数：11 账号 / 720 hourly / 每通道 1000 条 / 请求日志约 11KB）。
  - 干跑校验：旧实现 `patch(checkedAt)` 59.4ms CPU、`record(request ~11KB)` 99.8ms CPU、探活周期 1907.8ms CPU —— 与 design.md §1 实测（62ms / 99ms）一致，说明造数与测量口径可信。
  - 脚本依赖 `store.connection` / `store.logs.connection` 计写入字节；A 若改名需同步。
  - **正式数字与 `reports/B.md` 等 `reports/A.md` 出现、A 的 Store 定型后重跑再写**（现阶段 Store 仍在变，数字不可作为结论）。

## 需要 A 知道

- `src/legacy-store.mjs` 自 03:08 起可用（`B-legacy-ready.md`）；A 已于 04:34 在 `store.mjs` 接线（`readLegacyState` + `legacy_imports` + `finishLegacyBackups` 的校验/恢复结构），接口一致，端到端已用真实数据副本验证通过（见上面第 4 项）。无需再做什么。
- 04:37 复跑：`panel-legacy-import` + `panel-runtime-metrics` + `registration-relay` + `panel-registration-relay` 共 **41/41** 仍全绿（对 A 当前 `store.mjs`/`db.mjs`）。
- A 的既有测试仍在读 `data/panel.json` / `stats.json`（如 `panel-auth.test.mjs:309`），当前 `npm test` 有十余项因此失败，与包 B 无关。
- `store.close()` 后共享连接表会留下孤儿句柄：同一目录开第二个 Store 时，第一个 Store 的句柄已不在 `connections` 里，`closeDatabases()` 关不到，Windows 上 rmSync 会 EPERM。建议 A 在 `Connection` 里按 file 做引用计数，或在测试夹具里显式 `store.close()`。

`src/legacy-store.mjs` 已就绪：`readLegacyState(directory, { key, allowLocal, publicUrl })` → `{ found, state, sources }`。

- `state` 形状：`settings / sso / accounts / hourly / daily / tokenUsage / tokenUsageStartedAt / registrationRelay / creditHistory`（无 `logs`、无 `version`），`accounts[].secrets` 与 `sso.clientSecret` 已解密，`quotaProtection` 已由 `refreshQuotaProtection` 算好。
- `key` 可省略：省略时自己读 `<directory>/master.key`，缺失/长度非 32 抛错（与旧版同样的错误文案）；传了就不碰磁盘上的 key。
- 只读：不新建、不改名、不删除任何旧文件；`store.pending` 只回放 `replace`，日志 `append` 忽略。
- `sources`：磁盘上实际存在的 `panel.json` / `accounts.json` / `stats.json` / `store.pending`，`{ name, path, checksum }`（sha256，值为文件原始字节）。
- `found=false` 时 `state` 为 `null`。
- 校验失败抛错（文案与旧构造器一致），调用方负责"非零退出、不以空库启动"。

测试：`node --test test/panel-legacy-import.test.mjs`，5 项全绿（三文件格式、单文件 v1、`store.pending`、损坏/缺 key/多余文件、空目录）。夹具在 `test/legacy-fixtures/index.mjs`（测试专用 master.key，无真实凭证）。

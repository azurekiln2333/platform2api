# PI-4 · CNB 核查与缺口（cnb2api-panel）

## ① 无密钥必须拒绝 —— 已满足，未改产品代码

- 唯一入口 `src/app.mjs:460-474`：`key = Bearer` 或 `x-api-key`，`equals(key, gatewayKey)` 不成立即 401；`equals`（`app.mjs:40`）要求两侧非空字符串并做常量时间比较，不存在「双方都空就放行」。
- `gatewayKey` 恒非空：`resolveGatewayKey`（`src/gateway-key.mjs`）环境变量优先（<12 字符/非可打印/等于 adminKey 抛错），否则读或生成 `data/gateway.key`（0600，空文件也抛错）。没有关闭鉴权的开关。
- 管理密钥与旧 `PLATFORM_TOKEN` 只作用于管理接口，不能调推理；文案核查 `README.md`/`.env.example`/`web/src/**`/`src/**` 无「开放模式 / 无需密钥 / 免鉴权」，无需清理。
- **改动文件（仅一个）**：新增 `test/panel-gateway-fail-closed.test.mjs`（6 例）——全部推理路由（`/v1/chat/completions`、`/v1/responses`、`/v1/messages`、`/v1/messages/count_tokens`、`/v1/models`、`/models`、5 个 `/v1/quota|dashboard/billing/*`）无凭据必须 401 且带 Anthropic 错误外壳；空 `Bearer`/空 `x-api-key`/空头不通过；管理密钥不开放推理；401 不回显可用密钥或路径；空账号池仍 401；未设 `GATEWAY_KEY` 时生成密钥后仍 401 且管理端可取回。

## ② 真实凭证联调（规则 7）

- 只读来源 `D:\My2KProjects\data\cnb\`（部署目录；compose 卷 `./data:/app/data`，面板数据在 `cnb\data\`）。用到的文件：`accounts.json`、`panel.json`、`stats.json`、`master.key`、`.env`（只取路径项）、`docker-compose.yaml`（只取卷行）。
- 做法：整目录复制到 `%TEMP%\pi4-cnb-*`，以 `dataDir=<temp>\data`、`logDir=<temp>\logs`、本地测试 adminKey 启动面板，**不调 `pool.start()`**，不连任何真实上游。
- 结果：**11 个账号全部加载成功**（10 enabled / 1 disabled；runtime 全部 pending），`proxyKey`/`pat`/`registrationToken` 均解出；`GET /api/accounts` 200=11、`/api/models` 8、`/api/settings` 14 键、`/api/overview` 385 小时桶、`POST /api/access/key` 可取回网关密钥。
- 端到端（只读）：platform2api 现版 `src/adapters/cnb.mjs` + `client.mjs` 对同一实例 `listAccounts()` 返回 11 条（nativeId/label/status/display×12/actions 齐全）；`await capabilities()` = `{accounts:{add:["credentials"],batch:[enable,disable,probe,tags,delete]},keys,models,logs,usage,settings}`；health = down / HTTP 503 `{status:"degraded",ready:0}`（账号均 pending 未探活，如实反映，非缺陷）。
- 安全：原目录 52 文件哈希前后一致、未改动；面板写入（`gateway.key`、`audit.log`）只落在临时副本；smoke 脚本在 `%TEMP%` 内、用后即删；凭证内容未进报告/测试/git。另见遗留 `data\data_5E8ZP\`（他人会话拷贝），未触碰。

## ③ 调研（供第二波 SQLite 迁移，本波未改存储）

- `data/panel.json` v2 `{version,settings,sso}`，`sso.clientSecret` 用 `master.key` 加密；settings = `DEFAULT_SETTINGS`（strategy/sessionAffinity/maxAttempts/cooldownSeconds/healthIntervalSeconds/connectTimeoutSeconds/idleTimeoutSeconds/dshCompat/claudeCodeCompat/requestOverrides/upstreamHeaders/registrationRelay/quotaProtection/inferenceProbe）。
- `data/accounts.json` v1 `{version,accounts[]}`，每账号 `secrets` 整体加密；`data/stats.json` v1 `{hourly,daily,tokenUsage,tokenUsageStartedAt,registrationRelay,creditHistory,accounts{id→运行期字段}}`，hourly 保留 30 天（`store.mjs:1028`）、daily 400 天、token 用 base-36 压缩（`usage-history.mjs:26`）。
- `data/master.key`（32B）、`data/gateway.key`、`data/store.pending`（多文件事务意图，重启重放）、`panel.json.v1.bak`（v1→v2 备份，`store.mjs:555`）。
- `logs/{requests,audit,system}.log` 为 **JSONL**，内存每通道仅留最近 1000 条（`retainLogs`），启动整文件读入逐行校验，格式错即抛错（`file-storage.mjs` `readLog`）。
- **多密钥：不支持**。仅一把 `gatewayKey`，`GET /api/access` 给掩码、`POST /api/access/key` 给明文，无密钥列表/限制/用量/轮换接口（换钥只能改 env 或删文件重启）。
- **日志接口**（`src/logs.mjs`、`app.mjs:821-843`）：`GET /api/logs/{requests|audit|system}` + `/api/logs/requests/:uuid` 详情；参数 `limit`(1–100，默认 20)、`offset`、`q`（跨 accountName/actor.name/action/ip/model/message/requestId/initialMessage.text）、`outcome`、`kind`、`download=1`。**缺** from/to、model/account/key 结构化筛选、状态码筛选、游标分页。
- **用量接口**：`/api/usage/history?days=7|30|90|365`（日粒度+总计+按账号）、`/api/usage/comparison`、`/api/overview`。**缺** 任意区间、按模型/密钥拆分、>30 天小时粒度、游标分页。

## ④ 验证

- `node --test test/*.test.mjs` → **563 pass / 0 fail**（加 6 例前 557）；单独跑新文件 6 pass。
- `git status` 仅 `?? test/panel-gateway-fail-closed.test.mjs`；未提交、未改产品代码；`web/` 未改动故未跑前端构建。

## 需要他人处理 / 风险

- 第二波 CNB 侧新增：密钥表与多密钥管理、日志 `from/to`+`model/account/key` 筛选与游标分页、用量任意区间与按模型/密钥拆分、SQLite 化（`master.key` 密文与 `store.pending` 事务语义需一并替换）。
- `data/` 与 `logs/` 必须分目录（日志目录不得在数据目录内，`file-storage.mjs:43`），compose 卷规划须保留。

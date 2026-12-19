# PI-2 · ZCode 网关默认拒绝 —— 报告

## 改动的文件（全部在 `D:\My2KProjects\zcode2api\ZCode2api`，未越界、未提交）
- `zcgw-server.mjs`
  - `authenticate()`：删除 `openMode` 与 loopback 放行分支，改为**默认拒绝**——既无 `GATEWAY_KEY` 也无任何启用中密钥时推理接口一律 `401 {"error":{"message":"尚未配置 API 密钥","type":"authentication_error"}}`，本机回环同样拒绝，无环境变量可恢复放行。
  - `GET /keys`：`openMode` → `gatewayConfigured`（主密钥或 ≥1 把启用中密钥）。
  - `GET /api/access` 掩码占位、「未配置主密钥」类文案；`POST /api/access/key` 404 文案。
  - 启动日志与 `0.0.0.0` 自检改为按**启用中**密钥计数，提示「网关会拒绝所有推理调用（401）」。
  - `/api/auth/settings` 注释去掉「开放模式」措辞（行为不变，属面板登录方式，非网关鉴权）。
- `dashboard.html` 密钥页状态条改读 `gatewayConfigured`；底部提示去掉开放模式说明。`web/src/views/AccessView.vue` 默认掩码与 `keyHint` 改为「未配置主密钥；请在「密钥」页创建密钥」。`README.md` 两处改为「默认拒绝」表述。
- `tests/gateway-default-deny.test.mjs`（新增 7 用例）。

## 验证命令与结果
- `npm run check` → `Version verified: 1.3.0`
- `node --test tests/*.test.mjs` → **127 用例，125 通过，0 失败，2 跳过**（跳过为既有真实 Chromium/CDP 用例，与本次无关）；新文件 **7/7 通过**
- `cd web && npm run build` → 通过（vue-tsc + vite）
- 提交状态：协调者已将本包改动提交为 `e7a3d91 fix(gateway): reject inference when no key is configured`（5 文件，+226/−23），随后发布 `161b2f9 chore: release 1.3.0`；已核对提交内 `openMode`/「开放模式」零引用、默认拒绝与 `gatewayConfigured` 均在。我另做的 2 处小改（鉴权门注释措辞、Anthropic 端点正反断言）仍在工作树未提交，按规则 3 不自行提交。
- 新测试覆盖：无配置时 `/v1/chat/completions` 与 `/v1/messages` 均 401 且消息为「尚未配置 API 密钥」（测试自身从 127.0.0.1 发起，故证明回环无后门）；伪造 `x-forwarded-for`/`x-real-ip` 无效；仅剩已禁用密钥仍 401；主密钥与 `x-api-key` 两种风格均可通过鉴权（落到 503 账号池而非 401）；新建密钥是唯一有效凭据，软删除后重回 401；`/keys` 无 `openMode`；四个发布文件全文不含「开放模式」/`openMode`。

## 真实凭证联调（规则 7）
- 用到的源文件：`D:\My2KProjects\data\data_5E8ZP\data\zcode\accounts.json`（5898 B，源内 8 条账号）。**只读复制**到临时数据目录，全程未写回；联调后核对源文件大小与修改时间未变（仍 2026/11/8 18:56）。临时目录用后删除，脚本置于系统临时目录且已清理。
- 启动方式：`ZCGW_DATA_DIR=<临时副本>`、`ZCODE_HOME=<临时空目录>`、`ZCODE_UPSTREAM_ORIGIN=http://127.0.0.1:1`（**人为阻断真实上游**，不消耗真实额度）、`ZCGW_CLAIM_ENABLED=false`、`GATEWAY_KEY` 空。
- 加载结果：`/health` 200；`/api/overview.accounts` 为**数组，8 条，全部 enabled**（字段含 `label/uid/realm/quota/eligibility/tokenUsage` 等）；`/panel/state` = `{"authRequired":false,"authed":true}`。面板前端正是读 `/overview`（`web/src/console.ts:125`），故面板能读到这 8 条。
- 默认拒绝实测：`/keys` 返回 `gatewayConfigured=false`、0 把密钥；无密钥推理 **401 / 尚未配置 API 密钥**。
- 鉴权正向实测：临时建一把 key 后带 key 推理得 **502 /「所有账号尝试失败」**——说明已通过鉴权并真正进入账号选择（8 条真实账号被选中尝试），仅因上游被人为断开而失败。未打印任何凭据、账号标识或密钥；未向真实上游发出请求。

## 与契约的差异 / 判断
1. `GET /keys` 的 `openMode` 被替换而非留作恒 `false`：留着会与 R11 冲突；两处消费者已同步，旧面板读到 `undefined` 只是不显示警示，不会误报。
2. ZCode 密钥管理仍走旧面板约定 `GET/POST /keys`、`POST /keys/:id/(update|delete|reset)`，**不是** design §5 的 `/api/keys`；本波不改路由（不属本包），已写进「需要他人处理」。
3. `GET /v1/models` 保持公开：仅静态模型清单，不触达账号、不耗 token，属元数据而非推理接口。
4. 密钥被禁用且无其他可用密钥时返回 401「尚未配置 API 密钥」而非 403，严格照 design §6。
5. ZCode 侧本波**不做 SQLite**（派单明确第二波）；规则 7 中「迁移进 SQLite」在 ZCode 仓库由第二波 CX-B 承接，本包已证真实 `accounts.json` 能被网关完整加载。

## 未完成 / 风险
- 未做 SQLite；未提交、未推送、未发版（仅工作树改动）。
- Overview 的 `quota` 为空属预期：额度刷新需访真实上游，本次被人为阻断。

## 需要他人处理
- CX-A（第二波同步 `platform2api/src/adapters/zcode.mjs`）：键管理走 `POST /keys/:id/update|delete|reset`；「该渠道是否有可用密钥」用 `gatewayConfigured`；ZCode 侧无密钥时推理恒 401。
- CX-B：密钥页「该渠道还没有可用密钥」警示条对 ZCode 用 `gatewayConfigured === false`，不要依赖已删除的 `openMode`。

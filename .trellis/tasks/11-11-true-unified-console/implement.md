# Implement：工作包与分派

任务目录：`.trellis/tasks/11-11-true-unified-console/`（下文 `$T`）。调度者：platform2api 窗口里的 Claude。

## 所有 worker 的共同规则

1. 先读 `$T/prd.md`、`$T/design.md`（第 1、2、6 节必读），再读本文件里自己的工作包。任务已创建并启动，**不要**再创建 Trellis 任务，也不要向用户询问是否建任务。
2. **只改自己「文件所有权」内的文件**。多个 agent 同时在同一工作树里干活，越界会互相覆盖。需要别人改的地方，写进报告的「需要他人处理」。
3. 不 `git commit` / `push` / `stash` / `checkout` / `reset`，不发版，不碰真实 `data/` 目录，不启动会连真实上游账号的操作。
4. 先读代码再动手，结论以代码为准，不凭文档推断。
5. 完成后自己跑验证命令，然后写报告 `$T/reports/<工作包ID>.md`（≤40 行）：改了哪些文件、验证命令与结果（照实，失败就写失败）、未完成 / 有风险的点、需要他人处理的事。写完报告即结束，不要继续扩大范围。
6. 遇到契约（design.md 第 5 节）不够用：按最合理的方式实现，并在报告里写明差异；不要停下来等。

7. **真实凭证联调（用户 2026-11-11 追加，覆盖规则 3 中「不碰真实数据」对该目录的限制）**：各平台真实凭证在 `D:\My2KProjects\data`。把它当只读来源：复制到临时数据目录后启动服务联调，必须调到「凭证 / 账号加载成功」（新 SQLite 存储能正确导入并列出账号，面板能读到）才算完成；没调通不要写完成报告。不得修改或删除该目录原文件，不得把凭证内容写进报告、日志、测试夹具或 git。报告里写明用哪些文件验证、加载出几个账号。

## 第一波（并行）

### CX-A · 面板后端（codex `cx-a`，重活）
- 所有权：platform2api 的 `src/**`、`test/**`、`package.json`。
- 内容：
  1. `src/store.mjs` 改为 SQLite（design 第 6 节），含旧 JSON 自动导入与测试。
  2. 扩展三个适配器并实现 design 第 5 节全部接口（channels / overview / accounts 描述符与操作 / keys / models / logs / usage / settings）。能力以各服务**现有**管理接口为准，缺的在 `capabilities` 如实声明，并在报告列出「服务端缺口」供第二波补齐。
  3. 旧接口保持可用（`/api/auth/*`、`/api/session`、`/api/p/<system>/...` 透传）。
- 验证：`npm test` 全过；新增接口都有测试（含单渠道失败时 `errors` 局部返回）。

### CX-B · 面板前端（codex `cx-b`，重活）
- 所有权：platform2api 的 `web/**`，**不含** `web/src/views/LoginView.vue` 与 `web/src/components/settings/AuthSettingsSection.vue`（归 PI-1）。
- 内容：按 design 第 1–4 节重做外壳与 6 个页面；删除 `web/src/views/{cnb,codebuddy,zcode}/` 的独立路由，可复用的逻辑挪到合并页或 `web/src/channels/<system>/` 嵌入组件；旧路由重定向；设置页「通用 › 登录方式」处直接 `import AuthSettingsSection from '../components/settings/AuthSettingsSection.vue'`（PI-1 交付，无 props）。
- 后端接口与 CX-A 并行落地：`web/src/api.ts` 严格按 design 第 5 节写；可在测试里用假数据。
- 验证：`web` 下类型检查与 `npm run build` 通过；逐条自查 design 第 2 节 15 条规则与第 3 节映射表，在报告里给出映射表逐项对应的落点。

### PI-1 · 登录方式表单与登录页（pi `pi-panel`，小活）
- 所有权：platform2api 的 `web/src/views/LoginView.vue`、`web/src/components/settings/AuthSettingsSection.vue`（新建）。其余文件只读。
- 内容：按 design 4.6「通用 › 登录方式」与 4.7 实现。后端已存在：`GET/PATCH /api/auth/settings`、`GET /api/auth/config`（见 `src/app.mjs`、`src/sso.mjs`、`src/store.mjs` 的 `viewSso`），以现有后端字段为准。组件自带加载 / 保存 / 报错，不需要 props。如需在 `web/src/api.ts` 加函数，**不要改该文件**，在组件内直接 `fetch`，并在报告注明。
- 验证：`web` 类型检查通过。

### PI-2 · ZCode 网关默认拒绝（pi `pi-zcode`，小活）
- 所有权：`D:\My2KProjects\zcode2api\ZCode2api` 仓库。
- 内容：design 第 6 节「网关默认拒绝」。找到无主密钥且无启用密钥时放行的逻辑，改为 401；清除服务端、自带前端、README 中「开放模式」相关文案与逻辑；补测试。不做 SQLite（第二波）。
- 验证：该仓库测试全过。

### PI-3 · CodeBuddy 核查与缺口（pi `pi-codebuddy`，小活）
- 所有权：`D:\My2KProjects\codebuddy2api-main\codebuddy2api` 仓库。
- 内容：① 核查无密钥时推理接口是否拒绝，不是则修并补测试；② 对照 design 第 5 节，核查密钥 / 模型 / 日志（筛选 + 分页）/ 用量 / 设置的管理接口是否齐备，小缺口直接补（保持向后兼容），大缺口只写进报告。
- 验证：该仓库测试全过。

### PI-4 · CNB 核查与缺口（pi `pi-cbweb`，小活）
- 所有权：`D:\My2KProjects\cnb2api-panel` 仓库。
- 内容：① 核查无密钥时推理接口是否拒绝，不是则修并补测试、清文案；② 只做调研并写进报告：现有存储文件清单（账号 / 设置 / 日志 / 用量 / 审计各存在哪、什么格式）、是否支持多把网关密钥、日志与用量管理接口的筛选分页能力。供第二波 SQLite 迁移使用，本波**不要**改存储。
- 验证：该仓库测试全过。

### 第一波追加（2026-11-11，R13–R16，design 第 8 节 + 4.3 / 4.6 / 第 5 节已更新）

- **CX-A 追加**（排在原 3 项之后，同一份报告）：4. 渠道注册表与去写死（8.1）；5. 统一推理网关 `src/gateway/**`、统一密钥存储、路由设置、网关日志（8.2–8.4）；6. 测试：用假上游服务覆盖 AC10 与 AC12（含流式、失败切换、401/403/429、假第四渠道）。
- **CX-B 追加**：密钥页按新版 4.3（两类密钥、「用在哪里」→「可用渠道」）；设置页加「通用 › 统一入口路由」；日志页加「入口」筛选；渠道名称 / 颜色 / 数量全部来自 `/api/channels`，前端不出现写死的三渠道列表（8.1）。

## 第二波（第一波验收后由调度者派发）

- 各渠道日志记录面板透传的 `X-Platform-Request-Id`（并入下面各仓库的 SQLite 迁移）。

- CX-A → cnb2api-panel：存储迁 SQLite（账号 / 设置 / 日志 / 用量 / 审计）+ 多密钥管理（若缺）+ 日志筛选分页接口；并同步 platform2api `src/adapters/cnb.mjs`。
- CX-B → zcode2api：存储迁 SQLite + 日志筛选分页接口；并同步 platform2api `src/adapters/zcode.mjs`。
- PI：第一波验收发现的小修、CodeBuddy 剩余缺口、README / `.env.example` / compose 文案同步、`.trellis/spec` 更新。

## 收尾（调度者）

- 四个仓库跑测试、`web` 构建、起本地服务冒烟 6 个页面；对照 prd AC1–AC9。
- 通过后向用户汇报，由用户决定提交与发版（提交信息用 conventional commit，不带 AI 署名）。

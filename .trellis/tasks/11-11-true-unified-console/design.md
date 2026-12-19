# Design：统一控制台

所有 worker 必读第 1、2、6 节；再读自己工作包涉及的章节。

## 1. 信息架构（硬性）

侧边栏自上而下，仅此 6 项，不分组、不折叠、无渠道小节：

| 顺序 | 名称 | 路由 | 内容 |
| --- | --- | --- | --- |
| 1 | 概览 | `#overview` | 跨渠道汇总、渠道状态、待处理 |
| 2 | 账号 | `#accounts` | 三渠道账号，卡片 / 列表 |
| 3 | 密钥 | `#keys` | 三渠道密钥 + 接入信息 |
| 4 | 模型 | `#models` | 三渠道模型 |
| 5 | 日志 | `#logs` | 页签：请求日志 / 用量统计 /（有才显示）系统事件 |
| 6 | 设置 | `#settings` | 通用 + 各渠道设置 |

- 侧边栏底部：当前用户、主题切换图标、退出。主题不是设置项。
- 筛选状态写进 hash 查询串（如 `#accounts?system=cnb&status=error`），刷新 / 前进后退 / 分享链接都保持。
- 旧路由重定向：`#<system>/<slug>` → 第 3 节映射到的合并页并带 `?system=<system>`；未知 slug → `#overview`。
- 页面不得写死三个渠道：渠道列表来自 `GET /api/channels`。

## 2. 通用交互规则（每一页都必须满足）

1. **渠道筛选**：列表页顶部统一一个分段控件 `全部 | CNB | CodeBuddy | ZCode`，每段带数量。位置、样式四页一致，用同一个组件。
2. **部分失败不阻塞**：某渠道请求失败时，其余渠道正常渲染；页面顶部出现一条可关闭的警示条「CNB 暂时不可达：<原因>　[重试]」。禁止整页报错、禁止白屏。
3. **三态齐全**：加载（骨架 / 行内 spinner，不清空已有数据）、空（一句说明 + 主要操作按钮）、错误（原因 + 重试）。
4. **渠道标识**：每一行 / 每张卡片都有 `SystemBadge`，颜色固定，全站一致。
5. **破坏性操作**：确认框标题写清对象（「删除密钥『prod-01』（ZCode）」），确认按钮为危险色且文字是动词（「删除」而非「确定」）；操作中按钮禁用并显示进度；失败保留对话框并显示原因。
6. **表单**：有改动才启用「保存」；保存中禁用；成功 toast；失败在字段旁显示原因且不丢失用户输入；离开有未保存改动的页面要拦截确认。
7. **密文**：密钥 / secret 输入框 `type=password` + 显示切换；已保存的 secret 显示占位「已保存，留空则不修改」，绝不回填真实值。
8. **复制**：所有密钥、地址、ID 旁有复制按钮，复制后按钮短暂变「已复制」。
9. **时间**：列表显示相对时间（「3 分钟前」），`title` 给出本地绝对时间；详情显示绝对时间。
10. **数字**：token / 请求数用千分位或 k/M 缩写，`title` 给精确值；额度用进度条 + `已用/总量`，不同渠道单位照实显示，不换算、不相加。
11. **文案**：中文、动词开头、不出现环境变量名和内部接口路径（如 `PANEL_ADMIN_KEY`、`GET /api/settings`）作为正文说明；不出现「开放模式」。
12. **禁止纯信息卡片**：页面上每个区块要么可操作，要么是运行数据。静态说明文字最多一行灰字，不单独成卡。
13. **响应式**：≥1280 正常；768–1279 侧边栏收为图标栏；<768 侧边栏为抽屉，表格横向滚动且首列固定。
14. **键盘**：对话框 Esc 关闭、Enter 提交、焦点落在第一个输入；表格操作按钮有 `aria-label`。
15. 沿用现有 `styles.css` 的设计语言（R9 旧约定：视觉对齐 cnb2api-panel），不引入新 UI 库。

## 3. 旧功能 → 新位置映射（R9，逐项落地）

| 旧页面 | 新位置 |
| --- | --- |
| 各渠道「运行概览」 | 概览页：渠道状态卡 + 小时请求分布（按渠道堆叠）+ 账号额度入口 |
| 各渠道「账号管理」「AccountEditor」 | 账号页；编辑为抽屉 / 对话框，字段按渠道描述符 |
| CodeBuddy / ZCode「账号授权」、CodeBuddy「导入刷新令牌」 | 账号页「添加账号」对话框：第一步选渠道，第二步该渠道的授权 / 导入流程 |
| ZCode「定时领取」「可领取资格」「领取 Coding Plan」 | 定时领取 → 设置页 ZCode 分区；资格与领取 → 账号详情抽屉里的操作 |
| ZCode 运维「号池与冷却」「额度明细」「最近一次探测」 | 账号页：状态筛选含「冷却中」；额度明细与探测结果在账号详情抽屉；批量「探测」在工具栏 |
| ZCode 运维「请求统计」、CNB「用量统计」 | 日志页「用量统计」页签 |
| ZCode 运维「IP 管控」 | 设置页 ZCode 分区 |
| CodeBuddy「运维」 | 逐项归位：开关 / 参数 → 设置页 CodeBuddy 分区；诊断数据 → 概览或账号详情 |
| CNB / ZCode「接入配置」（连接信息、快速开始） | 密钥页顶部「接入信息」区：每渠道一行（地址 + 复制 +「示例」抽屉） |
| ZCode「托管密钥」、ZCode / CodeBuddy「密钥管理」、CNB 网关密钥 | 密钥页 |
| 各渠道「模型列表」 | 模型页 |
| 各渠道「日志」 | 日志页「请求日志」页签；CodeBuddy 其他日志类别 → 「系统事件」页签 |
| 各渠道「设置」（调度、请求改写、注册中继、CNB OIDC…） | 设置页对应渠道分区 |
| 面板「服务接入」表 | 设置页「通用 › 服务连接」（可编辑地址 + 测试连接） |
| 面板「登录与权限 / 面板信息 / 外观 / 安全边界」卡片 | 删除。登录 → 「通用 › 登录方式」表单；版本号 → 页脚一行小字 |

复杂的渠道专属编辑器（如 CNB 请求改写、注册中继）可保留为独立组件，放 `web/src/channels/<system>/`，由合并页嵌入；**不得**再有独立路由。

## 4. 页面规格

### 4.1 概览
- 第一行 4 个指标：账号（可用 / 总数）、今日请求、今日 token、今日失败率。每个指标下方一行小字给出三渠道分项。
- 第二行渠道状态：每渠道一张紧凑卡（健康点 + 文案、账号 可用/总数、额度条或「—」、今日请求）。点击 → `#accounts?system=x`。渠道不可达时卡片显示原因与「重试」。
- 第三行：今日小时请求分布（按渠道堆叠柱）。
- 第四行「待处理」：异常 / 凭据过期账号、无可用密钥的渠道、额度将尽等，每条带跳转。为空时显示「一切正常」。
- 右上角：刷新、自动刷新开关（默认关，60s）。

### 4.2 账号
- 工具栏：渠道筛选 · 状态筛选（全部 / 正常 / 异常 / 已停用 / 冷却中）· 标签筛选 · 搜索 · 视图切换（卡片 | 列表，存 localStorage）· 刷新 · 主按钮「添加账号」。
- 勾选后工具栏变为批量操作：启用 / 停用 / 探测 / 打标签 / 删除（只显示所选账号所属渠道都支持的操作）。
- **卡片**（网格，最小列宽 300px）：头部 渠道徽标 + 名称 + 状态；主体 额度条（有才显示）+ 适配器给出的 `display` 描述符前 4 项；底部 标签 + 启停开关 + 「⋯」菜单。
- **列表**：列 = 勾选 / 渠道 / 账号 / 状态 / 额度 / 最近使用 / 标签 / 操作。渠道差异字段不加列，放进「账号」单元格的第二行灰字（`primary` 描述符）。
- 点击卡片或行 → 右侧**详情抽屉**：全部 `display` 描述符、额度明细、最近探测、全部 `actions`。
- 描述符 `kind`：`text | mono | time | badge | quota | bool`，通用组件渲染；页面不得出现 `v-if="system === 'cnb'"` 这类分支。
- 「添加账号」：步骤 1 选渠道（单选卡片，不可达的渠道置灰并说明原因）；步骤 2 渲染该渠道流程（授权轮询 / 导入令牌 / 手填凭据）。

### 4.3 密钥（两类密钥同表，见第 8 节）
- 顶部「接入信息」：第一行**统一地址**（面板对外地址 + `/v1`，复制，「示例」抽屉给 curl / SDK 片段）；其下每渠道一行直连地址（渠道徽标、地址、复制、示例）。
- 没有任何启用中的统一密钥时，警示条：「还没有可用的统一密钥，统一地址会拒绝所有调用。　[新建密钥]」。某渠道没有直连密钥不告警（直连是可选用法）。
- 表格列：名称 / 使用地址（`统一地址` 或 `<渠道> 直连`）/ 可用渠道（`全部渠道` 或渠道徽标组）/ 密钥（掩码）/ 状态开关 / 限制摘要（模型、额度、到期、IP）/ 用量 / 最近使用 / 创建时间 / 操作（编辑、轮换、重置用量、删除；不支持的不显示）。筛选：使用地址、渠道。
- 「新建密钥」对话框：
  1. **用在哪里**（单选卡片）：`统一地址（推荐）— 一把密钥调用多个渠道` ｜ `渠道自己的地址 — 只在某个渠道的域名下使用`。
  2. 选统一地址 → **可用渠道**：`全部渠道（以后新增的渠道自动包含）` ｜ `指定渠道`（多选，至少一个）。选渠道自己的地址 → 单选一个渠道（不可达的置灰并说明）。
  3. 名称（必填）。
  4. 限制（可选，折叠）：统一密钥固定提供 模型白名单 / 到期时间 / 请求或 token 额度 / IP 白名单（由面板网关执行，各渠道一致）；直连密钥只显示该渠道 `capabilities.keys.fields` 列出的项。
  - 提交后同一对话框切到结果态：完整密钥 + 复制 + 对应调用地址 + 「关闭后无法再次查看」；关闭按钮文字「我已保存」。
- 编辑统一密钥可改名称、可用渠道、限制、启停；密钥值不可改，只能轮换（轮换后旧值立即失效，需确认）。
- 渠道内置 / 主密钥（`builtin: true`）标注「内置」，不可删除。面板自动签发给自己用的上游凭据（第 8 节）不出现在此表。

### 4.4 模型
- 工具栏：渠道筛选 · 搜索 · 「合并同名模型」开关（开：同一模型 ID 一行，渠道列显示多个徽标）。
- 列：模型 ID（复制）/ 渠道 / 状态（渠道支持启停才显示开关）/ 适配器给出的描述符（别名、上游名、备注…）/ 操作。

### 4.5 日志
- 页签：请求日志 | 用量统计 | 系统事件（仅当至少一个渠道提供该类日志）。
- 请求日志筛选条：渠道 · 时间范围（近 1 小时 / 24 小时 / 7 天 / 自定义）· 结果（全部 / 成功 / 失败）· 模型 · 账号 · 密钥 · 关键字。列：时间 / 渠道 / 模型 / 账号 / 密钥 / 状态码 / 耗时 / 输入·输出 token / 流式。
- 服务端游标分页，每页 50，底部「加载更多」；跨渠道按时间倒序归并。自动刷新开关默认关。
- 点行 → 详情抽屉（描述符 + 原始 JSON 折叠区，带复制）。敏感头与密钥在后端脱敏。
- 用量统计：时间范围 + 渠道筛选；每日请求 / token（按渠道堆叠）；按模型 / 密钥 / 账号 Top 列表；渠道专属图表（如 CNB 额度消耗速率、工作区自报用量）作为带渠道徽标的附加区块，仅当筛选包含该渠道时显示。

### 4.6 设置（单页，页内锚点导航：通用 / CNB / CodeBuddy / ZCode）
- **通用 › 登录方式**（R7）
  - 「面板密钥登录」开关。说明一行：使用部署时设置的面板密钥登录。
  - 「单点登录（SSO）」开关 + 表单：提供方名称、Issuer、Client ID、Client Secret（密文规则见 2.7）、Scope（默认 `openid profile email`）、允许的邮箱、允许的 Subject、回调地址（只读 + 复制）。
  - 规则：两者不能同时关闭（开关就地禁用并说明）；关闭密钥登录前必须已用 SSO 登录验证过（后端已有此校验，前端把后端报错原样显示）；启用 SSO 时后端做 discovery 校验，失败显示在 Issuer 字段旁。
  - 一个「保存」按钮管整组。
- **通用 › 服务连接**：每渠道一行 —— 渠道、内部地址（可编辑）、状态、「测试连接」。
- **通用 › 统一入口路由**：渠道优先级列表（上移 / 下移排序）、每渠道「参与统一入口」开关、「失败时自动切换到下一个渠道」开关。一行灰字说明：同名模型在多个渠道都有时，按此顺序选择。
- **渠道分区**：由 `GET /api/settings` 返回的 `groups` 模式驱动渲染（字段类型 `text | number | bool | select | secret | textarea | list`）；每组独立保存。三家都有且语义相同的设置（如日志保留天数、调度 / 重试 / 冷却里确实同义的项）提到「通用」，一处修改同时写入三家；不同义的不要硬合并。无法模式化的复杂编辑器按第 3 节作为嵌入组件。
- 页脚一行小字：`platform2api v<version>`。除此之外不显示版本 / 数据目录 / 安全边界等静态信息。

### 4.7 登录页
- 依据 `GET /api/auth/config`：密钥登录启用 → 显示密钥输入；SSO 启用 → 显示「使用 <提供方名称> 登录」按钮；两者都启用则都显示，SSO 按钮在上。`?auth_error=<reason>` 翻译成中文可读错误。

## 5. 面板后端契约（`/api/*`，均需会话；CX-A 实现，CX-B 按此对接）

聚合类接口统一返回 `{ items, errors: [{ system, message, code }] }`，单渠道失败只进 `errors`，HTTP 仍 200。条目 ID 统一为 `"<system>:<nativeId>"`。

```
GET    /api/channels            → [{ system, label, health, detail, inferenceUrl, capabilities }]
         capabilities = { accounts:{ add:[flowKind], batch:[action] }, keys:{ create, update, delete, reveal, rotate, resetUsage, fields:[{key,label,type,help}] },
                          models:{ toggle }, logs:{ kinds:["request","system"], filters:[...] }, usage:{ extras:[id] } }
GET    /api/overview            → { generatedAt, totals:{ accounts:{total,ok,error,disabled}, requestsToday, tokensToday, errorsToday },
                                    channels:[{ system, ok, health, detail, accounts, quota|null, requestsToday, tokensToday, error? }],
                                    hourly:[{ hour, <system>: n }], attention:[{ system, kind, message, link }] }
GET    /api/accounts?system&status&tag&q
         → items:[{ id, system, label, status, enabled, quota|null, lastUsedAt, tags, primary, display:[{key,label,value,kind}], actions:[{id,label,danger?,confirm?}] }]
POST   /api/accounts/:id/actions/:action   PATCH /api/accounts/:id   DELETE /api/accounts/:id
PUT    /api/accounts/:id/tags              POST /api/accounts/auth/:system/(start|poll|complete)   （已存在，保留）
GET    /api/keys?system&via     → items:[{ id, via:"unified"|"direct", system|null, channels:"*"|[system], name, masked, enabled, builtin, createdAt, lastUsedAt, usage|null, limits:{models?,quota?,expiresAt?,ipAllow?} }]
         统一密钥 id = "unified:<id>"、system=null；直连密钥 id = "<system>:<nativeId>"、channels=[system]
POST   /api/keys { via:"unified", channels:"*"|[system], name, ...limits } | { via:"direct", system, name, ...limits }  → { item, secret }
PATCH  /api/keys/:id     DELETE /api/keys/:id
GET/PATCH /api/gateway/routing  → { order:[system], enabled:{<system>:bool}, failover:bool }
（`/api/channels` 另返回 `unifiedUrl`；每个渠道带 `color` 与 `inference:{ url, routes:[path] }`）
POST   /api/keys/:id/actions/(rotate|reset-usage|reveal)
GET    /api/models?system       → items:[{ id, system, model, enabled|null, display:[...], actions:[...] }]
POST   /api/models/:id/actions/:action
GET    /api/logs?kind&system&from&to&result&model&account&key&q&limit&cursor
         → { items:[{ id, system, at, model, account, key, status, durationMs, inputTokens, outputTokens, stream, error? }], nextCursor, errors }
GET    /api/logs/:id            → { item, display:[...], raw }
GET    /api/usage?system&from&to&bucket → { series:[{ bucket, system, requests, inputTokens, outputTokens }], byModel, byKey, byAccount, extras:{ <system>: {...} }, errors }
GET    /api/settings            → { version, auth:{…现有 viewSso 字段}, services:[{ system, url, health, detail }],
                                    common:[group], channels:[{ system, groups:[{ id, title, description, fields:[{ key,label,type,value,help,options?,min?,max? }] }], embeds:[id] }] }
PATCH  /api/auth/settings（已存在）   PATCH /api/settings { serviceUrls }（已存在）
PATCH  /api/settings/common { group, values }    PATCH /api/settings/channels/:system { group, values }
```

- 适配器接口相应扩展：`capabilities / listKeys / createKey / updateKey / deleteKey / keyAction / listModels / modelAction / listLogs / getLog / usage / settings / saveSettings`，各自把服务原生字段归一化；服务缺少某能力时在 `capabilities` 里如实声明，前端据此隐藏入口（C2 降级）。
- `/api/p/<system>/...` 透传保留给嵌入式复杂编辑器使用，新页面优先走聚合接口。
- 跨渠道日志分页：每渠道各取一页后按时间归并，`cursor` 为各渠道游标的不透明编码。

## 6. 存储与安全（R10 / R11 / C1–C6）

- Node 服务使用内置 `node:sqlite`（Node ≥ 24，不加第三方原生依赖）；先核对各仓库 Dockerfile / `.node-version` 的 Node 版本，不满足则升级基础镜像并在报告里写明。
- 每个库：`PRAGMA journal_mode=WAL`、`busy_timeout`、`foreign_keys=ON`；`schema_version` 表 + 顺序迁移；写操作用事务。
- 旧数据导入：首次启动检测到旧 JSON / 日志文件且库为空 → 单事务导入 → 旧文件改名 `<name>.migrated-<时间戳>.bak`。幂等；失败则回滚、保留旧文件、进程以非零码退出并打印原因。
- 日志表按时间建索引，提供保留天数设置与定期清理；大字段（请求体详情）与列表字段分表或延迟读取。
- 网关默认拒绝：无主密钥且无启用密钥 → 推理接口 `401`，错误体说明「尚未配置 API 密钥」。不得有任何 env / 配置能恢复无鉴权放行。管理接口鉴权不变。
- 测试一律使用临时目录夹具；不得读写仓库内 `data/` 或真实部署目录。

## 8. 统一推理入口与可扩展渠道（R13–R16）

### 8.1 渠道注册（扩展点）
- 后端唯一的渠道清单：一个注册表模块（如 `src/channels.mjs`），每项 `{ system, label, color, defaultUrl, envPrefix, adapter }`。新增渠道 = 加一个适配器文件 + 一条注册项；`app.mjs`、网关、聚合接口都遍历注册表，不出现 `cnb|codebuddy|zcode` 字面量分支（现有 `proxyTarget`、`authRoute` 等正则里的写死也要改为查表）。
- 前端渠道名称、颜色、顺序全部来自 `/api/channels`；`SystemBadge` 按返回的 `color` 渲染；类型里 `SystemId` 改为 `string`。
- 适配器新增 `inference()` → `{ url, routes:[...] }`（该渠道支持的推理路径，如 `/v1/chat/completions`、`/v1/responses`、`/v1/messages`、`/v1/embeddings`，以各服务代码实际提供的为准）与 `ensureUpstreamCredential()`（见 8.3）。

### 8.2 网关行为（面板进程内，`src/gateway/**`）
- 对外路径：注册表内任一渠道支持的推理路径的并集 + `GET /v1/models`。不做协议转换，原样转发请求体与响应体。
- 鉴权：`Authorization: Bearer <key>` 或 `x-api-key`。统一密钥在面板 SQLite 里只存哈希 + 前后缀（展示用），常量时间比较。无 / 错密钥 401；已停用或过期 401；渠道或模型不在密钥范围 403；超额 429；IP 不在白名单 403。**无任何放行开关**。
- 选路：取请求里的 `model` → 在「密钥允许 ∩ 参与统一入口 ∩ 健康 ∩ 支持该路径 ∩ 模型目录含该模型」的渠道中按路由优先级取第一个。显式指定：`model` 写成 `<system>/<model>`（转发前去掉前缀）。无候选 → 404 `model_not_found`，错误体列出原因。
- 模型目录：按渠道缓存各自模型列表（TTL 60s，失败沿用旧值并标记）；`GET /v1/models` 返回密钥范围内的并集去重。
- 失败切换：仅在**尚未向客户端写出任何字节**时，对连接失败 / 502 / 503 / 429 切到下一个候选；一旦开始回传即不再切换。
- 流式：上游响应直接管道回传，不缓冲；客户端断开要中止上游请求；流式响应不设总时长上限，只设空闲超时；请求体上限单独配置（默认 32MB）。
- `/v1/*` 不走会话与 Origin 校验，不设置 Cookie；管理接口 `/api/*` 的校验不变。
- 记录：每次请求写一行网关日志（时间、统一密钥名、渠道、模型、状态码、耗时、token 用量〔能从响应 `usage` 取到才记，流式只扫描不缓冲〕、是否流式）。**不记录请求体、响应体、密钥原文**。同时累计密钥用量。

### 8.3 面板 → 渠道的上游凭据
- 面板调用渠道推理接口用该渠道的一把原生密钥：`ensureUpstreamCredential()` 首次使用时通过渠道管理接口创建（名称「platform2api 统一入口」），存面板 SQLite，永不经任何接口返回；渠道侧被删则自动重建。渠道只有单一主密钥且无法新建时，读取 / 使用其主密钥，并在报告里注明。

### 8.4 日志与用量的合并规则
- `/api/logs` 的请求日志 = 面板网关日志（`via:"unified"`，`system` 为实际转发到的渠道，`key` 为统一密钥名）+ 各渠道日志（`via:"direct"`）。渠道日志里密钥为面板上游凭据的行与网关行重复，默认丢弃。条目增加 `via` 字段；日志页筛选条增加「入口：全部 / 统一地址 / 渠道直连」。
- `/api/usage` 的 `byKey` 包含统一密钥。
- 第二波：各渠道在日志里记录面板透传的 `X-Platform-Request-Id`，面板据此把账号信息补进网关行。

## 7. 仓库路径

- platform2api：`D:\My2KProjects\platform2api`
- CNB：`D:\My2KProjects\cnb2api-panel`
- CodeBuddy：`D:\My2KProjects\codebuddy2api-main\codebuddy2api`
- ZCode：`D:\My2KProjects\zcode2api\ZCode2api`

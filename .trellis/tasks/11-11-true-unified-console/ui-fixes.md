# UI 修正波（2026-11-12 用户验收反馈）

任务目录 `$T = .trellis/tasks/11-11-true-unified-console`。原规格见 `$T/design.md`（第 2 节通用交互规则仍然有效）。本文件优先级高于 design.md 中冲突的条目。

## 共同规则

1. 只改自己「所有权」内的文件；别人的文件只读。需要别人配合的写进报告「需要他人处理」。
2. 不 `git commit/push/stash/checkout/reset`，不发版，不碰 `D:\My2KProjects\data` 原文件（要用真实数据只能复制到临时目录）。
3. 不开子代理；不通读项目，只读与自己条目相关的文件。不向用户提问，拿不准按最合理方式做并写进报告。
4. 前后端并行：按第 3 节契约对接。后端字段没到位时前端必须有回退，不能报错或白屏。
5. 做完自测（`web` 下 `npm run build`；后端 `npm test`），报告写到 `$T/reports/<包ID>.md`（≤25 行：改了哪些文件、验证结果照实写、遗留）。并行期间别人的在建文件导致的类型错误，隔一会儿重跑，仍不是自己的就在报告里注明。

## 1. 用户反馈逐条（必须全部落地）

| # | 问题 | 要求 |
| --- | --- | --- |
| F1 | 卡片上原来的快捷按钮（CNB 探活、唤醒等）被塞进「⋯」二级菜单 | 卡片底部直接显示快捷按钮（图标+文字，最多 3 个），其余才进「⋯」 |
| F2 | 「⋯」菜单点外部不关闭；点一个全部卡片的菜单都展开 | 同一时刻只开一个；点外部 / Esc / 滚动 / 选中后关闭 |
| F3 | 「启动工作区 / 唤醒」弹对话框 | 不弹框。按钮转圈 → 成功 toast「已发起唤醒：<账号名>」，失败 toast 显示原因。探活、刷新额度等非破坏性操作同理。只有破坏性操作才弹确认框 |
| F4 | 额度条显示「已用/总量」，反直觉 | 全站统一「剩余/总量」：文字「剩余 320 / 1,000」，条的填充长度 = 剩余比例；剩余 <20% 黄、<5% 或为 0 红。总量未知时只显示文字不画条 |
| F5 | 侧边栏标题长短不一 | 全部四个字：运行概览、账号管理、密钥管理、模型列表、请求日志、系统设置（页面标题同步） |
| F6 | CNB 仓库地址不能点击直达 | 仓库显示为链接，新标签页打开；点击链接不触发打开详情抽屉 |
| F7 | 列表视图里渠道徽标和复选框叠在一起 | 修布局：复选框独立一列固定宽度，渠道列不重叠；窄屏也不叠 |
| F8 | 「冷却中」是绿色背景，误导 | 冷却中用黄色（警示色）；绿色只给正常 |
| F9 | 长 ID（如 `cnb:7dde1520-0883-...`、`Quverse12/cnb2api`）多行换行，不美观 | 一律单行，超宽省略号，`title` 给全文。卡片与列表都适用 |
| F10 | 列表里文字旁多一个复制按钮 | 列表中可复制的值「点击文字即复制」（指针光标、`title="点击复制"`、复制后原地短暂显示「已复制」），去掉旁边的复制按钮。四个列表页一致 |
| F11 | 缺少 CNB 一键唤醒 | 账号页工具栏提供「唤醒全部工作区」（渠道级操作，按契约由后端声明，不写死 CNB）。一次点击直接执行，不弹框；按钮转圈；结束 toast「已发起 N 个工作区唤醒，失败 M 个」，失败明细可展开 |
| F12 | 概览页信息太少，cnb2api-panel 原概览很详细但没覆盖 | 概览页顶部加渠道筛选（复用 `ChannelFilter`）：「全部」= 现在的跨渠道汇总；选中某渠道 = 该渠道**完整**的详细概览，原面板概览里有的信息一项不能少（见第 2 节） |
| F13 | 「自动刷新（60 秒）」开关 | 改成「刷新频率」下拉：关闭 / 5 秒 / 10 秒 / 30 秒 / 60 秒，默认 5 秒；旁边灰字「更新于 N 秒前」 |

## 2. 概览详情（F12）方向

- 原面板概览的参照物：`D:\My2KProjects\cnb2api-panel\web\src\views\`（概览 / 用量相关视图）；本仓库旧版分渠道概览可用 `git show 7549cc8:web/src/views/<system>/OverviewView.vue` 查看（cnb / codebuddy / zcode 三个）。后端 U3 先据此列出每个渠道概览应有的信息清单，写进报告，再逐项提供数据。
- CNB 至少包含：账号总览与各状态数量、工作区运行状态、今日小时请求分布、每账号额度（剩余/总量）、额度消耗速率、token 用量、最近失败 / 异常。以原面板实际内容为准，只多不少。
- 展现用「区块」模式驱动，前端不写渠道专属模板：后端按渠道返回若干区块，前端按 `kind` 通用渲染。新渠道只要返回区块就能显示。

## 3. 契约（后端 U3 提供，前端按此读取并带回退）

```
账号条目 actions[]      每项增加 quick?: boolean（true 的按顺序显示为卡片快捷按钮）
                        回退：没有任何 quick 时，前端取前 2 个非 danger 操作当快捷按钮
账号条目 display[]      增加 kind:"link"，带 href（如 CNB 仓库 → 仓库主页地址，地址规则以 cnb2api-panel 原面板为准）
                        回退：没有 href 时按普通文本显示
额度对象 quota          统一含 remaining、total、unit（remaining 缺失时后端用 total-used 算好再给）
                        回退：前端发现只有 used/total 时自己算 remaining
GET /api/channels       capabilities.accounts.channelActions: [{ id, label }]   如 { id:"wake-all", label:"唤醒全部工作区" }
POST /api/channels/:system/actions/:action
                        → { total, started, failed:[{ id, label, message }] }
                        服务端限并发（≤4）、跳过已停用账号；原生有批量接口就用原生的
GET /api/overview/:system
                        → { system, generatedAt, sections:[ section ] }
   section.kind = "stats"     { id, title, items:[{ label, value, hint?, tone? }] }
                  "quotaList" { id, title, items:[{ id, label, remaining, total, unit, status? }] }
                  "series"    { id, title, unit, buckets:[{ t, values:{ <名称>: n } }] }
                  "table"     { id, title, columns:[{ key, label, kind? }], rows:[{...}] }
   tone = ok | warn | error | muted
```

- 5 秒轮询的生产约束（U3）：`/api/overview` 与 `/api/overview/:system` 加约 2 秒的服务端短缓存并合并并发请求；每渠道独立超时，慢渠道不拖累其他渠道；概览轮询只读各服务本地状态，**不得**触发对真实上游的探测或额度查询。
- 刷新控件（U2）：页面不可见时暂停；上一次请求未返回不发下一次；连续失败时保留旧数据并退避到 30 秒，成功后恢复；选择存 localStorage。

## 4. 工作包与所有权

### U1 · 账号页（pi-1）
- 所有权：`web/src/views/AccountsView.vue`、`web/src/components/accounts/**`、`web/src/components/DescriptorList.vue`、`web/src/components/CopyButton.vue`；可在 `web/src/components/accounts/` 下新建组件。样式写在自己文件的 `<style scoped>` 里，不改 `styles.css`。
- 条目：F1、F2、F3、F6（渲染 link）、F7、F8（若状态色映射在自己文件里）、F9、F10（账号列表）、F11（前端）。

### U2 · 概览页与刷新控件（pi-2）
- 所有权：`web/src/views/OverviewView.vue`、`web/src/components/StackedChart.vue`、新建 `web/src/components/RefreshControl.vue`、新建 `web/src/components/overview/**`。新增类型与请求函数写在自己文件里，不改 `api.ts` / `console.ts`。
- 条目：F12（前端，区块通用渲染 + 渠道筛选）、F13（`RefreshControl`，无 props 依赖页面逻辑：`v-model` 频率 + `@tick` 事件 + `storageKey`）。

### U3 · 后端（pi-3）
- 所有权：`src/**`、`test/**`。
- 条目：第 3 节全部契约（quick 标记、link/href、quota.remaining、channelActions 与渠道级操作接口、`/api/overview/:system` 区块）、5 秒轮询的生产约束、对应测试。CNB 的快捷操作至少标记探活与唤醒；其他渠道按原面板卡片上原有的快捷按钮标记。

### U4 · 外壳、共用样式与集成（pi-4）
- 所有权：`web/src/App.vue`、`web/src/routes.ts`、`web/src/router.ts`、`web/src/systems.ts`、`web/src/console.ts`、`web/src/console-types.ts`、`web/src/api.ts`、`web/src/styles.css`、`web/src/platform.css`、`web/src/components/QuotaBar.vue`、`web/src/views/{Keys,Models,Logs,Settings}View.vue`、`web/e2e/**`、`web/test/**`。
- 第一阶段条目：F4（`QuotaBar` 及所有用到额度的地方）、F5、F8（若状态色映射在共用文件里）、F9 / F10（密钥、模型、日志三个列表页）。
- 第二阶段（集成）：等 `$T/reports/U1.md`、`U2.md`、`U3.md` 都出现（每 60 秒看一次，最多等 40 分钟，超时就按现状继续）。然后：把其他页面里旧的「自动刷新」开关换成 U2 的 `RefreshControl`；统一类型；更新 `web/e2e`、`web/test`；跑 `npm test`（仓库根）、`web` 下 `npm run build` 与全部前端测试；修集成问题（此阶段可改任何 `web/**` 文件）；对照第 1 节 F1–F13 逐条自查并在报告里逐条写结论。

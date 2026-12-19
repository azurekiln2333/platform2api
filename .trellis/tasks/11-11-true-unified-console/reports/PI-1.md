# PI-1 · 登录方式表单与登录页

## 改动文件（仅所有权内）
- `web/src/views/LoginView.vue`（重写）：`GET /api/auth/config` 决定入口；SSO 按钮在上、密钥表单在下；`?auth_error=` 按后端 reason 翻译（含 `http_<status>`、`invalid_*` 兜底）；密钥输入 `type=password` + 显隐切换；空密钥禁用提交；文案不含环境变量名。全程 `fetch`，未改 `web/src/api.ts`。
- `web/src/components/settings/AuthSettingsSection.vue`（新建，无 props）：自带 GET/PATCH `/api/auth/settings`、加载/错误/重试三态；两个开关（就地锁定并说明「两者不能同时关闭」）；SSO 表单（提供方名称 / Issuer / Client ID / Client Secret / Scope / 允许的 Subject / 允许的邮箱 / 只读回调地址 + 复制）；改动才可保存、保存中禁用、成功 toast、失败按关键字落到字段旁；关闭任一登录方式走二次确认（标题写明对象、动词按钮、失败保留对话框）；`beforeunload` 拦未保存离开。

## 验证
- `npx vue-tsc --noEmit`：我的两个文件 0 错误（余下错误来自 CX-B 在建文件 `console.ts` / `KeysView.vue`）。
- `npx prettier --check` 两文件通过；`npx vite build` 通过。
- `node --test test/*.test.mjs`：162/162 通过；`npm test --prefix web`：15/15 通过。
- 浏览器（Playwright，真实 Chromium）自建探针跑组件：17/17（开关锁定、确认框命名对象、取消不发请求、toast、密文占位、密文显隐、客户端校验、discovery 失败落到 Issuer 字段）。过程中修掉一个真 bug：`input[type=url]` 的原生校验会拦截表单提交，导致自定义校验不执行 → 表单加 `novalidate`。

## 真实凭证联调（规则 7）
- 只读来源 → 临时目录副本（原文件 mtime 未变，跑完已删除副本）：`data_5E8ZP/data`（codebuddy / zcode / panel）与 `data/cnb`（accounts.json + master.key，CNB 侧）。
- 本地起 cnb(9002) / zcode(12283) / codebuddy(8787，Python) + 面板(19000)，服务端统一用一次性 `PLATFORM_TOKEN`；未连真实上游、未写入真实 data。
- 结果：`GET /api/accounts` 返回 **25 个真实账号，0 errors**：CNB 11、CodeBuddy 6、ZCode 8；`/api/overview` 三渠道独立健康；合并账号页在真实壳内正常渲染「全部 25 / CNB 11 / CodeBuddy 6 / ZCode 8」。
- 真实壳内跑通：登录页 → 密钥登录 → 设置页（CX-B 已 `import AuthSettingsSection`，无 props）→ 读到真实登录方式状态 → 页内校验 → 刷新确认未持久化。7/7 通过。
- 期间 ZCode 曾整列 `adapter_contract` 失败（真实账号 label 含 `@`，面板 `NATIVE_ID` 只允许 `[A-Za-z0-9._:~-]`）；CX-A 换成 `account-id.mjs` 校验后复测已全绿，无需我改动。
- 凭证内容未写入报告 / 日志 / 夹具 / git；临时目录与日志均已删除。

## 与文档的差异
- 成功提示用组件内自绘 toast（固定定位 + `role=status`），未接全局 toast store，以保持「组件自包含、不改 `api.ts`」。
- 未保存离开只拦 `beforeunload`；hash 路由切换拦不了（需要路由层支持，属 CX-B）。

## 需要他人处理
- 无阻塞项。仅提示：CX-B 若把设置页的分区标题层级改成 `h2`，我的区块内标题也是 `h2`，可能需要降到 `h3`（视觉层级，不影响功能）。

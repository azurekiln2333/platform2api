# CX-A 第一波及追加交付报告
日期：2026-11-11；范围仅 platform2api 的 src/**、test/**、package.json 与本报告。

**已完成**
- src/store.mjs：panel.sqlite、WAL/事务/schema_version；旧 panel.json/tags.json 自动原子导入、原文件备份、重启幂等、备份中断恢复、损坏时拒绝空库启动；SSO 密文延续 master.key。
- src/channels.mjs、adapters/index.mjs、server.mjs：唯一渠道注册表；环境配置、路由、聚合与网关按注册项扩展；新增渠道无需改公共路由。
- src/console*.mjs、accounts.mjs、account-id.mjs、app.mjs：channels/overview/accounts/keys/models/logs/usage/settings 管理接口、局部错误、描述符、操作、稳定游标分页与脱敏。
- src/adapters/{cnb,codebuddy,zcode}*.mjs：按真实原生接口提供能力探测、设置与日志/用量；保留原有会话、授权流程和管理透传；原生邮箱/Unicode 账号标识可加载、打标签与操作。
- src/gateway/**：统一密钥哈希与掩码、全部/指定渠道、模型/IP/到期/额度限制、路由优先级与启停；无效密钥401、范围403、额度429。
- 网关支持协议目录交集、显式渠道模型、流式背压/断连取消/空闲超时、写出前失败切换、60秒模型缓存及失效降级；模型发现不计推理额度。
- 原生上游凭据加密保存、401重建、当前及退役凭据隐藏；日志只存元数据、定时清理；统一/直连日志与用量按可用归因信息合并。
- src/proxy.mjs、http.mjs：内部密钥管理与 reveal 透传防护、可选动作请求体；CodeBuddy 写入保留 revision、空模型选择转不限、模型 routes/credits_override 保留或显式清空。
- src/adapters/README.md 更新契约；新增适配器/聚合/网关/SQLite 回归测试及独立真实凭证冒烟脚本；package.json 要求 Node≥24。

**实际验证**
- npm test：176/176通过，0失败、0跳过；覆盖 AC10/AC12 假三渠道及第四渠道、流式/非流式、切换、401/403/429、存储迁移与旧接口。
- 40个 src/test 下 .mjs 文件逐个 node --check 通过；Python 冒烟支撑脚本 ast.parse 通过。
- git diff --check -- src test package.json 通过，仅有 LF→CRLF 提示；Dockerfile 已使用 Node24，无需更改。
- 此前并行测试曾出现整文件退出且无内部堆栈；测试脚本改 --test-concurrency=1 后最终完整运行全部通过，未跳过或弱化断言。
- node test/credential-load-smoke.mjs：退出0；只读来源 D:/My2KProjects/data，复制30个文件到 OS 临时目录后运行真实服务加载器与管理 HTTP。
- CNB 来源 cnb/{accounts.json,master.key,panel.json,stats.json}：原生接口与面板均加载11个账号。
- CodeBuddy 来源 data_5E8ZP/data/codebuddy/ 全目录（含6个 .info、SQLite/WAL/SHM及目录/用量数据）：两端均加载6个账号。
- ZCode 来源 data_5E8ZP/data/zcode/accounts.json：两端均加载8个账号；合计25个，聚合 errors 为空。
- 来源文件前后 SHA256 全部一致，出站连接尝试0；子进程、临时副本全部清理；panel.sqlite 创建成功；未保存或输出任何凭证内容。
- CNB/ZCode 此次使用现有真实 JSON 加载器；验证账号加载成功，不将其表述为这两个仓库已完成 SQLite 迁移。

**契约补充与已知限制**
- /api/channels 保持数组，每项含 unifiedUrl/color/inference；版本化 key/model/settings 写入支持 revision；可选动作与DELETE请求体保留版本冲突。
- 统计统一 UTC+8 日界与完整 ISO 桶；未知/缺失统计标 partial，渠道未知值保留 null；CodeBuddy 原生七天窗口 partial 会保守影响今日完整性。
- 日志使用进程内有界不透明游标；重启后旧游标失效。用量按原生可用窗口统计，CodeBuddy 明示保留期覆盖。
- token 额度依赖响应中可识别 usage，未提供时无法计量；在途请求可能超出 token 上限。请求额度有并发预留。
- 重建后的旧原生内部密钥记录会继续隐藏、用于去重，不自动删除原生旧密钥。

**服务端缺口与需要他人处理**
- CNB 当前只有共享主密钥，不能新增独立内部密钥/多密钥CRUD；使用现有主密钥。共享密钥无法安全区分直连与统一日志，需第二波请求ID归因。
- ZCode 旧日志缺少稳定持久详情、密钥归因与流式字段，详情采用保留日志缓存；无原生账号删除；缺失能力已如实关闭。
- CodeBuddy 无原生 resetUsage，已关闭对应操作；用量统计受原生请求日志保留期限制。
- 调度者安排第二波 CNB/ZCode SQLite、CNB多密钥、原生日志筛选/分页及 X-Platform-Request-Id 记录/账号补全，再验收全任务 AC7/AC8/AC11。
- CX-B/PI负责前端、其余仓库、构建/界面验收、文档与部署文件；本包未改这些文件，未提交、推送或发版。

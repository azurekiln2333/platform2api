# PI-3 · CodeBuddy 核查与缺口

结论：CodeBuddy 侧两件事都已完成并验证——①「无密钥必须 401」原来在**出厂镜像里是失效的**（Dockerfile/compose 烘焙 `CODEBUDDY2API_ALLOW_OPEN_NOAUTH=true`，无密钥时匿名放行推理+账号池 billing），已彻底移除；②对照 design 第 5 节核查密钥/模型/日志/用量/设置管理接口，补了两个小缺口，其余缺口只记录。

## 改动文件（仓库 `D:\My2KProjects\codebuddy2api-main\codebuddy2api`）
- 去掉放行通道：`app/api_keys.py`（删 `_ANONYMOUS_ID` 与匿名分支，无外部密钥且无密钥记录一律 401 `api_key_required`）、`app/startup.py`（删 `allows_open_noauth()`）、`app/runtime_management.py`（不再写 `config["allow_open_noauth"]`，只保留未配置密钥的启动提示）、`converter.py`（billing 只认 admin，去掉 `"anonymous"` 与相关注释）。
- 出厂配置与文档：`Dockerfile`（删 ENV）、`docker-compose.yml`（删 env）、`.env.example`、`README.md`/`README.zh-CN.md`、`docs/{advanced,clients,deployment}.md` + `.zh-CN`（改为「默认拒绝、无开关可恢复」；`CODEBUDDY2API_ALLOW_OPEN_NOAUTH` 只作为「已废弃忽略」保留在 deployment 变量表，便于老部署升级）。
- 接口小缺口：`app/admin_api.py` `GET /admin/logs` 增加聚合契约别名 `from`/`to`（epoch 秒 → `since`/`until`）、`account`（→`credential`）、`key`（→`api_key`），非法时间戳 400，超长 400；`app/settings.py` 每条设置项多返回 `sensitive`，消费方据此渲染只写字段而不回填。
- 测试：`tests/test_native_noauth.py` → `tests/test_native_fail_closed.py`（改名，CI 的 `tests/test_*.py` glob 不受影响）；`tests/test_api_keys.py`（无密钥必须 401，且设上退役开关也不放行）、`tests/test_runtime_endpoints.py`、`tests/test_admin_api.py`（日志别名转发契约、设置 `sensitive`）、`tests/test_audit_store.py`（`since`/`until`/`api_key` 窗口）、`tests/test_environment_config.py`、`benchmarks/bench_routing.py`（去掉废弃字段）。

## 验证（照实）
- `python -B tests/test_*.py` 逐文件跑：**116 / 116 文件全过**（含新 `test_native_fail_closed.py`）。
- `python -B scripts/check_version.py` → `version=1.6.1, prerelease=false, tag=v1.6.1`（未发版、未改 VERSION）。
- 变异验证（改一行→跑测试→还原）：把匿名分支塞回 `api_keys.authenticate`，`test_native_fail_closed.py` 立刻 12 处失败（`/v1/models` 200、`/v1/messages` 400 等），证明该测试真正守住 401。
- 真进程冒烟（临时目录，非仓库）：Dockerfile CMD 参数起 `converter.py`，`/v1/chat/completions`、`/v1/responses`、`/v1/messages`、`/v1/models` 在无密钥、占位 token、旧开关置 `true` 三种情形下均 401 `api_key_required`（Anthropic 信封为 `authentication_error`）。

## 真实凭证联调（共同规则 7）
源目录 `D:\My2KProjects\data\data_5E8ZP\data\codebuddy` 只读，复制 26 项到临时目录（6 个 `.info`、9 个 sqlite（含 `-wal`/`-shm`）、3 个 JSON；跳过 `.env` 不加载），`CODEBUDDY_AUTH_DIR` 指向副本、cwd 用空目录、面板密钥用临时值。
- 账号：`GET /admin/credentials` → **6 个账号全部加载且启用**（与 6 个 `.info` 一致），每条 49 个字段。
- 面板读到：`GET /admin/settings` revision 存在、49 个设置项；`/admin/models` **68 个模型**（来自 `model-catalog.json`）；`/admin/dashboard?days=7` 7 个时间桶；`/admin/keys` 0 条（该夹具无密钥）。
- SQLite 迁移层：副本 `control.sqlite3` 的 `state_imports` 有 9 条（`admin_auth_v1`/`catalog`/`catalog_probe`/`cooldowns`/`credits`/`model_blocks`/`sessions`/`trial`/`usage`），12 张表；**第二次启动账号仍 6、模型仍 68**（幂等，不重复导入）。
- 原目录未被改动：6 个 `.info` 的 sha256 前后完全一致；未写入任何凭证内容到报告/日志/夹具/git。
- 密钥生命周期（面板 `ensureUpstreamCredential()` 依赖，design 8.3）：`POST /admin/keys` 建普通密钥（明文只返回一次，列表不含明文）→ 新密钥 `/v1/models` 200、错密钥 401 → rotate 后旧值 401、新值 200、reveal 值与轮换值一致 → delete 后 401 `api_key_required`。全程只打本地网关，未调用真实上游推理。
- 日志：`kind=runtime` 取到真实行并成功跟随游标翻页；`from/to/account/key/status/model/search` 全部 200；`from=soon` 400。该夹具的请求明细已被清理（`kind=request` 0 行），故请求日志筛选只有单元契约测试覆盖。

## 未完成 / 风险（只记录，未改）
- `GET /admin/logs/{id}` 只返回请求明细，事件类（runtime/admin/credit）详情 404；事件行本身已内联完整 `details`，抽屉可直接用列表行渲染，如需独立详情接口属第二波。
- 用量：`/admin/dashboard?days&granularity` 只支持 1/7/30/90 天（小时粒度仅 1 天），无任意 `from/to`；`byKey` 是滚动 24h（`api_key_stats`），`byAccount` 为累计（`credential_stats`）。映射 design 的 `GET /api/usage` 时需按此降级。
- 密钥无「额度/请求数/token」限额字段，也没有「重置用量」动作 → 适配器应声明 `capabilities.keys.resetUsage=false` 且不暴露 quota 限制项；其余 `create/update/delete/reveal/rotate` 均支持（`reveal` 仅普通密钥）。
- 模型列表无服务端搜索/筛选（`GET /admin/models` 返回全量 68 条 + `revision`），搜索只能前端做；启停用 `PUT /admin/models/{id}` 带 `enabled`，支持 `models.toggle=true`。
- 设置项是扁平数组（`key/label/type/value/source/mode/locked/sensitive/choices/min/max`），**没有 groups**；分组需适配器按 key 自行归类。PATCH 带 `revision`（乐观锁，冲突 409）。
- `X-Platform-Request-Id` 透传与日志合并属第二波（implement.md 已列），本波未做。
- `archive/` 快照里仍有旧开关字样（AGENTS.md 声明其为历史快照，不改）；全仓库（含 archive）已无「开放模式」字样。
- 本仓库 `pyproject`/Node 版本无 SQLite 迁移需求（CodeBuddy 早已 SQLite），未动存储层。

## 需要他人处理
- CX-A 适配 CodeBuddy：日志筛选可用 `model/account/key/from/to/status/search/client_ip/type` + `limit(≤200)/cursor`，翻页用返回的 `next_cursor`；`kind` 取 `request|runtime|admin|credit`。密钥能力按上面第 3 条声明。
- CX-A 的 `ensureUpstreamCredential()` 在 CodeBuddy 可直接 `POST /admin/keys {name,type:"standard"}`，返回 `secret` 只用一次；渠道侧被删后重建同样可行。
- 调度者：本包未改 `VERSION`、未提交、未推送；`tests/test_native_noauth.py` 已改名，若 CI 或文档有硬编码文件名需同步。

# 包 D — codebuddy2api 核查报告

仓库 `D:\My2KProjects\codebuddy2api-main\codebuddy2api`（v1.7.0）。**未改任何代码**：核查后无"仍在运行时反复写文件且可套用现有 SQLite 模式"的部分；凭据入库触发 design.md §6.3 停止条件。

## 基线（改动前，全量）
`python -m pytest -q` → `14 failed, 2775 passed, 8 skipped, 5810 subtests passed in 303s`。
14 项失败全在 `tests/test_deployment.py`(12) 与 `tests/test_environment_config.py`(2)，原因是 Windows 默认 GBK 下 `Path.read_text()` 无 encoding 读中文文档报 `UnicodeDecodeError`，与存储无关，属既有环境失败。

## 核查：持久化写入清单

| 位置 | 写什么 | 频率 | 热路径 | 现状 |
|---|---|---|---|---|
| `credential_io.py:102` | `.info` 凭据（tmp+fsync+rename） | 导入/登录/删除/刷新 | 写否；但**每请求一次 `stat()`**（`_file_version`，metric `credential_stat_calls`） | 仍为文件，见下 |
| `credential_cooldowns.py:175` | 冷却快照 | 每次上游失败/恢复 | 是 | 已 SQLite `store.put("cooldowns")` |
| `credits.py:1062` | 积分账本 | 每次签到/查询 | 是 | 已 SQLite `store.put("credits")` |
| `credits.py:1214` | 模型目录缓存 | 每 6h | 否 | 已 SQLite `put_cache("catalog")` |
| `model_blocks.py:58` | 站点封禁 | 每次命中封禁 | 是 | 已 SQLite `put_cache("model_blocks")` |
| `admin_auth.py:348` | 管理会话 | 登录/登出/续期 | 是 | 已 SQLite `store.put("sessions")` |
| `trial_rewards.py:221` | 试用台账 | 每次试用 | 否 | 已 SQLite（`runtime_management.py:151`） |
| `usage_snapshots.py:213` / `catalog_probe.py:68` | 用量快照 / 探测缓存 | 每次刷新 | 是 | 已 SQLite |
| `media_store.py:159` | 图片/视频 blob | 每次生成 | 是 | 元数据在 `media.sqlite3`，blob 落文件（设计如此） |
| `audit_store.py` | 请求/事件日志 | 每请求 | 是 | 已是 SQLite WAL |
| `backups.py:66` / `updates.py` | 备份包 / 程序替换 | 定时·手动 / 仅更新 | 否 | 设计如此，备份明确排除 `.info` |

**判据**：运行时构造函数全部注入 `store`（`converter.py:660,662,7451,7452,7457,7459,7460`、`runtime_management.py:151`），`control.state.migrate(root)` 在 `runtime_management.py:114` 完成旧文件一次性导入。上表各模块的文件写入分支仅在 `store is None` 时可达（测试 / CLI 旧路径），非运行时热路径。故无可补项。

## 停止条件（凭据入库）：已触发，未改代码
- 影响面 **11 个源文件**（converter、admin_api、auth_oauth、backups、config_migration、credential_actions、credential_io、gateway_management、runtime_management、settings、trial_rewards）+ **33 个测试文件**，远超 §6.3 的"8 个文件"。
- 且会改变既有对外约定：`CODEBUDDY_AUTH_DIR`、`--auth-file`、`auth_dirs()` 多源种子、`find_auth_files()` 扫 `*.info`、管理端导入/删除接口、备份说明（明确不含凭据）。

## 方案（交调度者决定，本次未实施）
新增 `credentials` 表（identity PK / name / 加密 payload / updated_at）+ `state_imports` 同款清单；CredentialManager 改为库内唯一真源，`.info` 降级为导入/导出交换格式，`managed_auth_dir()` 仅用于导入目录与种子；每请求 `stat()` 换为内存版本号；`_refresh_locked` 只写该行。风险：凭据是唯一不可重建资产，迁移出错即丢账号 → 必须单事务 + `.bak` 保留 + 导入前后逐项比对测试。

## 遗留与风险
- 基线 14 项失败（GBK 编码）不在本包所有权（`app/**`、`tests/**` 内是测试读文档所致，属环境），未修。
- `.info` 凭据沿用明文文件，未新增加密；每请求一次 `stat()` 的成本未消除，属上述方案范围。
- `git status --porcelain`：本包无代码改动，仅未跟踪 AI 工具目录（未碰）。

# PI-2b · CI 修复与 1.3.1 发版 —— 报告（成功）

**根因**：1.3.0 起「无密钥即 401」，而 `scripts/ci-backend.sh` 冒烟仍用无密钥请求断言 503 → `test` 作业在「Verify backend」失败，`image` 被跳过，线上停在 1.2.1（失败运行：<https://github.com/azurekiln2333/zcode2api/actions/runs/42964227996>）。
**改动**（`scripts/ci-backend.sh`）：冒烟改为两段——①无任何密钥启动，断言 keyless 请求 `401` 且正文含「尚未配置 API 密钥」；②带 `GATEWAY_KEY` 启动，断言 keyless 仍 `401`、Bearer 请求返回原意的 `503` 且正文含「尚未纳管任何账号」；另补 `zcgw-oidc.mjs`/`zcgw-sso.mjs` 语法检查，停止服务后等端口释放。`scripts/ci-image.sh` 与 `.cnb.yml` 经核查无同类旧预期（前者只探 `/health`，后者只调用本脚本），未改。
**本地验证**：本机无 bash（WSL 无发行版）且无 Docker，按用户允许的「等价命令」以 PowerShell 逐步复刻同一脚本（同 `curl.exe` 调用与同一套断言）：`npm ci --omit=dev` → 12 个文件 `node --check` → `check-version` → `node --test tests/*.test.mjs` **127 用例 / 125 通过 / 0 失败 / 2 跳过**（既有 Chromium）→ 冒烟两段断言全过 → `/dashboard` 标题命中 → `web` 构建通过 → `CI backend OK`。原生 bash 语法另用 JS 解析器校验通过（`ci-image.sh` 的 `${VAR:-}` 报错是该解析器自身限制，文件未改动）。
**提交（conventional，无任何 AI 署名行）**：`7574be3 fix(ci): assert the default-deny 401 before the empty-pool smoke`、`cad6b0a test(gateway): cover the Anthropic entry point in the default-deny suite`（含此前的注释与断言两处小改）、`0ec6af9 chore: release 1.3.1`（4 个版本文件，`check-version` 通过）。
**推送顺序**：先推 `main` → 推送运行 <https://github.com/azurekiln2333/zcode2api/actions/runs/42978100194> **success**（等于用真实 CI 先验证脚本）→ 再打注解 tag `v1.3.1` 并推送。**`v1.3.0` 标签未移动/未强推**，仍指向 `161b2f9`。
**发版结果**：tag 运行 <https://github.com/azurekiln2333/zcode2api/actions/runs/42978209036> **success**，`test` 与 `image` 两个作业均 success；image 作业内「Build and push image」「Verify slim published runtime」「Create GitHub release」全部 success。
**产物**：GitHub Release `v1.3.1` 已发布（非 draft/预发布，含 `docker-compose.yml`、`docker-compose.build.yml`）；GHCR 匿名 token 拉取 manifest 实测 `v1.3.1` 与 `latest` 均 `HTTP 200`，同一 digest `sha256:6b8aa9084db7…1079` → 镜像已发布且公开可拉取。
**遗留**：无。工作树干净；`v1.3.0` 的失败运行保留为历史记录，不回填。

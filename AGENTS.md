# URA_EBot 工作规则

本目录是「Ebot 站点数据 + 种马推荐工具」的独立工作区，不隶属于 URA_Plugins。

## 目录

- `docs/` 长期文档：`设计与开发计划.md`（设计定稿）、`ARCHITECTURE.md`（代码结构与打包/更新流程）、`HANDOFF.md`（交接与未完成项）
- `src/` 最终版代码：构建脚本、CLI、页面源码（`stud_app.css/js`）、发布脚本 `release.cjs`、使用说明模板
- `dist/` 发布包：`stud_ranker.html` 与 `使用说明.txt`，由 `node src/release.cjs` 生成，不手改
- `temp/` 只放临时数据：`web/` 站点原始数据、`out/` 中间产物（`.br`、CSV、截图）与浏览器临时 profile

## 规则

1. 临时文件只放 `temp/`，不在仓库根或别处新建临时目录。
2. 数据来自第三方站点（Ebot），产物必须标注来源与版本（当前 `v0.11.357`）；站点结构变化时构建脚本要明确报错，不许静默降级。
3. `docs/设计与开发计划.md` 第 8 节「已确认决策」未经用户同意不得改动。
4. 改代码前先给方案、等用户拍板；一次只推进一个子问题。
5. 数据一律用构建脚本生成（`node src/release.cjs` 或 `node src/build_*.cjs`），不手工编辑或拼装 `.br`。打包必须抓站点最新数据：`release.cjs` 默认先 fetch；`--no-fetch` 只允许调试，不得用于发布。站点数据有更新导致结构变化时，先调整代码再打包，不许拿旧数据出包。
6. 删除文件前先列出完整路径，确认后再删。
7. 每次开始先读 `docs/HANDOFF.md`；阶段完成后同步更新它和进度记录。
8. 抓取站点需 node `fetch` + `NODE_TLS_REJECT_UNAUTHORIZED='0'`（站点证书链异常）；headless Chrome + CDP 已可用（2026-11-30 复查），但页面闭包取不到站点计算函数。
9. 文档用中文，写结论和数字，不写套话。
10. 现有测试可以运行（`node src/test_stud_page.cjs`、`node src/test_cache.cjs`），但不新增测试，除非用户明确要求。

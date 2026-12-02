# ARCHITECTURE — URA_EBot

> 描述代码结构、数据流、打包与更新方式。设计理由见 `设计与开发计划.md`，交接要点见 `HANDOFF.md`。

## 一句话

把 Ebot 站点（shadysidedev.cn）的种马评分数据离线化：抓站点 → 建两个 Brotli 数据包 → 生成一个自包含页面，玩家选自己的 `trained_chara.json` 就能排序推荐。

## 数据流

```
站点（stud.html / shot.html / database.html）
        │  node src/fetch_site.cjs
        ▼
temp/web/            spData(d1xxx.js) / spData2 / spFac / db_sim.json / manifest.json
        │  node src/build_course_factor.cjs   → temp/out/skill_course_factor.br   17-16 KB
        │  node src/build_champion_meeting.cjs → temp/out/skill_champion_meeting.br 54 KB
        ▼
        │  node src/make_stud_page.cjs（把两个 br + 因子名表 + 马娘名表内联）
        ▼
dist/stud_ranker.html   约 826 KB 单文件，双击可用
```

玩家侧：`dist/stud_ranker.html` + 自己的 `trained_chara.json`（小黑板 `PluginData/WinSaddleAnalyzer/` 下），页面内 FileReader 读入、浏览器里算分，不上传。

## 目录与职责

| 路径 | 职责 |
|---|---|
| `src/fetch_site.cjs` | 抓三个页面；从 stud.html 的 `<script src>` 动态认领 `EBD["spData"/"spData2"/"spFac"]`（脚本名带 hash，会随版本变），产出 `manifest.json` |
| `src/build_course_factor.cjs` | 读 manifest 指向的 spData + fac，生成档位包（5 条大赛赛道的 per.t/k/r、skills、gates、因子色） |
| `src/build_champion_meeting.cjs` | 抓/读 `db/<courseId>.js` 的预计算马身，生成马身包（`--fetch` 重抓） |
| `src/make_stud_page.cjs` | 把两份 br、因子名表、马娘名表内联进 HTML，输出 `dist/stud_ranker.html` 与按日期归档副本 `dist/stud_ranker_YYYYMMDD.html` |
| `src/stud_app.js` / `stud_app.css` | 页面逻辑与样式（生成时内联，不单独发布） |
| `src/run_stud_rank.cjs` | 命令行版：同样的评分逻辑，出控制台表 + CSV |
| `src/release.cjs` | 一键发布：默认先抓站点，然后两个 br → 页面 → 复制使用说明到 dist（`--no-fetch` 仅调试） |
| `src/fetch_page.cjs` / `inspect_lines.cjs` | 抓单页、打印源码行（逆向用） |
| `src/test_stud_page.cjs` / `test_cache.cjs` | CDP 验收：选文件、切赛道、胜鞍过滤、缓存恢复 |
| `src/verify_meeting_against_site.cjs` | 把 br 里的马身与站点技能页「期望马身」逐项比对 |
| `temp/web/` | 站点原始数据（页面、spData、spFac、db-*.js），不入库 |
| `temp/out/` | 两个 br、CSV、截图，不入库 |
| `dist/` | 发布产物，入库 |

## 两个数据包

- `skill_course_factor.br`：赛道 × 跑法 × 技能的**档位**（S/A/B/C/-；`-` 表示无效发动，不计分），附带 `seasons`（技能赛季，抓自 database.html 的 dbCore）。用于推荐分里的 `tier`、技能命中判定与季节过滤。
- `skill_champion_meeting.br`：赛道 × 跑法 × 技能的**期望马身 + 站点评分 + 浮动**。用于 `rel = clamp(马身/vRef, 0, 1.4)`。

两者都只含 `spData.up` 里的最近大赛赛道，meta 里写版本与来源 URL。

## 打包

```
node src/release.cjs            # 先抓站点最新数据（页面 + spData/spFac + 马身 JSONP）再重建 dist
node src/release.cjs --no-fetch # 仅调试：用 temp/web 现有数据，不得用于发布
```

发布包 = `dist/stud_ranker.html` + `dist/使用说明.txt`，无外部依赖、无网络请求。每次打包同时写一份按日期的归档副本 `dist/stud_ranker_YYYYMMDD.html`（同日多次打包覆盖当天），页面 `<title>` 与 `h1` 带打包时间。赛道范围由站点 `spData.up` 决定（当前 5 条当期大赛赛道），随站点更新自动跟随。

## 更新（站点改版时）

1. `node src/fetch_site.cjs` — 脚本名变了没关系，按 `EBD["key"]` 内容认领；找不到 spData/spData2/spFac 会硬失败退出。
2. 检查 `temp/web/manifest.json` 的 `version`；版本号变了要在说明与页面里同步。
3. `node src/release.cjs`（默认自动抓最新数据）重建 dist，`node src/test_stud_page.cjs` 验收。
4. 站点若改了 `db/<courseId>.js` 结构，`build_champion_meeting.cjs` 会因字段校验失败退出，不会静默降级。

## 已知边界

- 马身是站点预计算产物（JSONP），不是本仓算的；站点不更新的赛道就没有新数据。
- 蓝/红/遗传子的因子颜色是固定名单（`fetch_site.cjs` 的 `FIXED_FAC`），来自游戏名词；剧本/觉醒/比赛因子只取站点 spFac 里有的部分。
- 称号（nickname_id）没有本地表，输出不展示。
- 绿因子栏的固有因子不在 skills 457 表里，不计推荐分；绿技能白因子正常计分。
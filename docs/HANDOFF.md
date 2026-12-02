# HANDOFF — URA_EBot 交接

> 用途：新对话接管时先读本文，再看 `ARCHITECTURE.md`（代码结构）与《设计与开发计划.md》（设计定稿）。
> 状态：数据包、CLI、自包含页面完成；本仓只剩 P3 技能组导出未开始。

## 快速上手

```
node src/release.cjs            # 先抓站点 → 建两个 br → 生成 dist 页面（约 2 分钟；--no-fetch 仅调试）
node src/run_stud_rank.cjs --course nakayama-turf-2500 --style 1 --top 5
node src/test_stud_page.cjs     # CDP 验收页面（选文件、切赛道、胜鞍过滤）
node temp/rebuild_dist.cjs      # 缺 temp/web 与 F: 数据时：用 dist 内嵌数据 + 当前 src/css 重建页面（只换代码，不动数据）
```

## 现状（2026-12-01 重抓后）

- 站点 spData 仍是 v0.11.357，但脚本改名：`d176dxeoilzm.js`(spData) / `d1nvld2i6xa1.js`(spData2) / `d12q799oy5gv.js`(spFac)。抓取脚本按 `EBD["key"]` 认领，不写死文件名。
- 旧 `shot_data.json`（fac 892 条）不再需要：因子颜色来自 spFac 的 `f`（白/比赛/剧本/觉醒）+ `g`（绿）+ `FIXED_FAC`（蓝 5 / 红 10 / 遗传子 10）。
- 档位包 16 KB、马身包 54 KB；页面 826 KB（845,882 B）；302 匹 25–35 ms。
- 表头新增红/蓝因子筛选：各一个因子下拉 + 位置下拉（本体+祖辈 / 本体 / 祖辈），与最低胜鞍、比赛、跑法叠加；2026-12-01 加。
- 工具栏新增「评分口径」三档（本体+祖辈 / 只看本体 / 只看祖辈），只改推荐分取因子范围；2026-12-01 加。
- 工具栏新增「技能类别」9 类多选与「适性不计分」：取消类别则白因子不计分也不显示；勾选后红/遗传子不入分、红/青高亮取消；2026-12-01 加。
- 2026-12-02 重新打包：dist 同时有 `stud_ranker.html` 主文件与当日归档 `stud_ranker_20261202.html`，两份内容逐字节相同。
- `--fetch` 之前挂过，原因是 `require('undici')` 不可解析；现已改用全局 fetch + `NODE_TLS_REJECT_UNAUTHORIZED='0'`。

## 未完成（本仓）

**P3 技能组导出 HTML**：从 `trained_chara.json` 的 `skill_array` 取技能，映射站点技能（命中 97.5%），生成单文件 HTML + 一键复制 `localStorage['db-simpro-lib']` 命令；未命中 id 单列。设计见文档第 7 节。

> 插件侧（SkillTips 马身模式、数据包随插件发布）不归本仓，见各自项目。

## 坑（都踩过）

- 站点证书链异常：node 全局 fetch + `process.env.NODE_TLS_REJECT_UNAUTHORIZED='0'`；`require('undici')` 在本环境不可解析。
- 站点脚本名带 hash，随版本变；只查已知文件名会漏数据（11-30 的 stud.html 就比 12-01 少两个脚本）。
- `window.__dbc` 文件头是 `window.__dbc && window.__dbc(cid,{...})`，解析要取**最后一个** `window.__dbc(` 之后的逗号。
- 技能库 2080 条，但单赛道马身只有 1097 条（只给「开得出来」的技能）；其余按缺失处理。
- `per` 有 143 条 key，`SIM.crs` 只有 137 条真实赛道（多出 `love`、`jjc-*`）。
- 绿因子栏的固有因子不在 skills 457 里，不计推荐分；绿技能白因子正常计分。
- `trained_chara.json`：无称号表、无收藏表、`name` 全 null。
- PowerShell：`node -e "..."` 转义易炸，脚本写文件再跑；`Select-Object -First N` 会截断上游 node 进程。
- 在 DSH 沙箱（workspace-write）里跑 `node src/test_*.cjs`：Node 侧 `spawn` 带 `stdio:'pipe'` 会 EPERM（已改成 `ignore`），Chrome 因 mojo 命名管道被拒起不来；需一次性 `danger-full-access` 才能跑 CDP 验收。

## 接手第一步

1. 读 `ARCHITECTURE.md` 与《设计与开发计划.md》
2. `node src/release.cjs` 确认链路（应输出两个 selfcheck=OK 与 dist ready）
3. 接 P3；数据包更新直接 `node src/release.cjs --fetch`
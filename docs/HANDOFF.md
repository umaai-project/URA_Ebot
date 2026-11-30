# HANDOFF — URA_EBot 交接文档

> 生成时间：2026-11-30　用途：新对话接管本任务时先读这份，再读同目录《设计与开发计划.md》。
> 状态：P1 数据包与 P2（CLI + 网页）完成；P3 技能组导出待做；P5 依赖已完成的数据包。

## 1. 一句话

给 WinSaddleAnalyzer（URA 插件，殿堂马/相性）做两件事：按「最近大赛赛道 + 跑法」推荐本地种马、按因子质量给通用分；延伸做「技能马身收益」模式和「技能组导出」。数据来自 Ebot 站点（shadysidedev.cn，v0.11.357），全部离线解析。

## 2. 目录（2026-11-30 重构）

```
URA_EBot/
  docs/
    设计与开发计划.md        设计定稿（12 节，必读）
    HANDOFF.md               本文
  src/                       最终版代码，全部可执行脚本在这里
    release.cjs              一键发布：两个数据包 → 页面 → dist/（带 --fetch 先重抓）
    build_course_factor.cjs  构建 skill_course_factor.br
    build_champion_meeting.cjs  构建 skill_champion_meeting.br（--fetch 可重抓）
    make_stud_page.cjs       生成自包含页面
    stud_app.css / stud_app.js  页面样式与逻辑（生成时内联）
    run_stud_rank.cjs        种马推荐 CLI
    fetch_page.cjs           通用页面抓取（忽略证书）
    inspect_lines.cjs        打印指定行（看站点源码用）
    shoot_page.cjs           无头 Chrome 截图（SHOT_FIRST=1 只截首屏）
    test_stud_page.cjs       用 CDP 选文件 + 切赛道验收页面
    verify_meeting_against_site.cjs  浏览器核对马身数据
    使用说明.txt              发布包说明模板
  dist/                      发布包，由 release.cjs 生成，不手改
    stud_ranker.html         自包含页面约 830 KB
    使用说明.txt
  temp/                      只放临时数据与中间产物
    web/                     站点原始数据（d11 js、shot.html、db-<cid>.js 等）
    out/                     skill_course_factor.br / skill_champion_meeting.br / CSV / 截图
```

命令：

```
node src/release.cjs                 # 全量重建 dist（用已抓的站点数据）
node src/release.cjs --fetch         # 先重抓站点马身 JSONP 再重建
node src/run_stud_rank.cjs --course nakayama-turf-2500 --style 1 --top 20
node src/test_stud_page.cjs          # CDP 验收 dist 页面
```

## 3. 已完成

- 站点逆向：找到全部数据块并写明编码（spData.per 的 t/k/r、gates、fac、db_sim/db_skills）
- 本地映射链跑通：factor_id → factor_ids.br 名（带★）→ 去★ → fac 颜色 → 技能名 → skills 下标 → per 档位
- 实测：302 匹、45,020 条因子（含 7 面），unknown factor_id = **0**，技能因子 24,367 条
- `skill_course_factor.br`：5 条大赛赛道，JSON 67.8 KB → Brotli 17.2 KB
- `skill_champion_meeting.br`：5 赛道 × 4 跑法 × 1097 技能 = 21,940 格，含评分/马身/浮动，54 KB
- CLI：302 匹 27–35 ms，重复运行 CSV 一致；马身覆盖 23,365/24,367 = **95.9%**
- 网页：`dist/stud_ranker.html` 内嵌参考数据，选 trained_chara.json + 比赛 + 跑法即算（70–90 ms），换选择自动重算

## 4. 关键事实（可直接用，别重复逆向）

- 站点无 API，数据在 inline script；证书链异常，取数据：`process.env.NODE_TLS_REJECT_UNAUTHORIZED='0'` + node fetch
- 解析 JS 数据块：`const sb={console}; sb.self=sb; vm.createContext(sb); vm.runInContext(src,sb)` → `sb.EBD.spData`
- `per[course].t/k/r` 各 1828 字符 = 457 技能 × 4 跑法；档位字符 `S A B C -`；类别码 `a/m/l/e/s/r/x/g/o`
- 取档：`tier = per.t[i*4 + style]`，i = 技能在 `skills` 里的下标，style 0=逃 1=先 2=差 3=追
- 游戏 `running_style` 实测 1–4，映射站点 style 要 -1
- **马身不是运行时算的**：站点把每条赛道的「评分/期望马身/浮动」预计算成 JSONP `db/<courseId>.js`，内容 `window.__dbc(cid,{skillId:[评分4,马身4,浮动,空,类别]})`，36 进制（评分 /10、马身 /100），列序逃先差追
- 抽查 kyoto-turf-2200-outer 技能 200011：JSONP 0.56/0.58/0.56/0.55，技能页「期望马身」行一致
- 站点默认面板：速2200/力1700/根1200/智1600，耐力 = `SIM.ref[course]`；going 良、mood 0(绝好调)、dist S、grd A、corr max、pdm 开、env 关
- 技能组存在 `localStorage['db-simpro-lib']`：`{skills:[], groups:[{k,name,at,list:[{id,on,pre,lv,ov}]}]}`
- 种马评分模型源码在 `shot.html` 第 3285–3405 行（STUD_SCORE），CLI 与页面按其参数复刻
- `trained_chara.json`：`name` 302/302 全 null；`succession_chara_array` 固定 6 个（position_id 10/11/12 父系，20/21/22 母系）；无收藏表；无称号表

## 5. 已拍板决策（不要擅自改）

| 项 | 结论 |
|---|---|
| 面板 | 马身表与在线计算用站点默认面板；只有导出 JSON 附真实面板 |
| 版本 | 写进 BR 内 meta，文件名固定 |
| 马身回退 | 马身=0 → 评分兜底（一级马身、二级评分，两阶段求解） |
| 赛道范围 | 只含最近大赛赛道（当前 5 条），不含其他 |
| 随机技能 | 站点默认口径（17 时机平均） |
| 定位 | 评分+马娘名+育成日期三元组，不追求唯一 |
| 收藏 | 不做 |
| 技能组导出 | 只做本地 HTML，不做直接替换 |
| P4 路线 | 走路线 C：直接抓站点预计算 JSONP，不做引擎复现 |

## 6. 可以立即开工（无需等确认）

### P3 技能组导出 HTML
- 从 `trained_chara.json` 的 `skill_array`（`skill_id`/`level`）取技能，映射站点技能（命中 97.5%）
- 生成单文件 HTML：马娘名/评分/跑法/五维 + 技能列表 + 一键复制
  `localStorage.setItem('db-simpro-lib', JSON.stringify({skills:[],groups:[{k:'g<ts36>',name,at,list:[...]}]})); location.reload()`
- 未命中 id 单独列出

### P5 SkillTips 马身模式（依赖已完成的 P4）
- `SkillPlanning.cs` 的 `SkillScoring.Estimate` 抽成可插拔评分源，马身模式查表
- 属性分 `Database.StatusToPoint` 在马身模式剔除；回退两阶段
- 数据包随插件发布的路径仍未定（第 11 节）

## 7. 浏览器调用现状（2026-11-30 复查）

- headless Chrome 152 可正常启动，CDP（createTarget/attach/navigate/Runtime.evaluate）全通
- 页面闭包取不到：`dbSimPro` 是工厂函数，`soloOf` 在闭包内，body 上无事件监听器
- `DOM.setFileInputFiles` 可直接给 file input 塞文件并触发 change，页面验收就靠它
- 站点自己的实时模拟有 bug 的技能会报 `durationSeconds必须是非负有限数值`，所以用预计算表

## 8. 坑（都踩过）

- `web_fetch`/curl 因站点证书失败，必须 node fetch + 忽略校验
- `window.__dbc` 文件头是 `window.__dbc && window.__dbc(cid,{...})`，解析要取**最后一个** `window.__dbc(` 之后的逗号
- 站点技能库 2080 条，但单赛道马身只有 **1097** 条（只给「开得出来」的技能）；其余按缺失处理
- `per` 有 143 条 key，但 `SIM.crs` 只有 137 条真实赛道（多出 `love`、`jjc-*` 虚拟 key）
- green 因子是固有技能名，站点用 `inhIds`/spData2 另一套表；绿因子栏的固有因子无推荐分（不在 skills 457 里），绿技能白因子（春ウマ娘○ 等）正常计分
- `trained_chara.json` 的因子 id 可能已被昇華改写（ParentHorseId 那匹），比较前注意口径
- 称号表（nickname_id → 名）在工作区没有，输出不展示称号
- PowerShell 的 `node -e "..."` 容易踩转义坑，脚本一律写文件再跑；`Select-Object -First N` 会截断上游 node 进程

## 9. 接手第一步

1. 读 `docs/设计与开发计划.md`
2. 跑 `node src/release.cjs` 确认环境可用（应输出两个 selfcheck=OK 与 dist ready）
3. 跑 `node src/run_stud_rank.cjs --course nakayama-turf-2500 --style 1 --top 5`
4. 接 P3（技能组导出 HTML）或 P5（SkillTips 马身模式）
(function () {
  'use strict';
  var D = window.__STUD_DATA__;
  var P = D.param;
  var STYLES = ['逃', '先', '差', '追'];
  var STYLE_JP = ['逃げ', '先行', '差し', '追込'];
  var FCOLOR = { blue: '#4a93e0', red: '#e2566f', green: '#3aa65f', white: '#8b939c', scenario: '#7b6fd0', awake: '#f08a3c', race: '#c9a227', gene: '#2f9d9d', unknown: '#b0b6bd' };
  var FNAME = { blue: '蓝因子', red: '红因子', green: '绿因子', white: '白因子', scenario: '剧本因子', awake: '觉醒因子', race: '比赛因子', gene: '遗传子', unknown: '未识别' };
  var FROWS = [['blue', 'red', 'green'], ['scenario', 'race', 'awake'], ['white']];
  var STAR_GROUPS = { blue: 1, red: 1, green: 1, scenario: 1 };
  var FOLD_GROUPS = { white: 1, race: 1, awake: 1 };
  var CLS = P.cls;
  var RED_FACS = ['芝', 'ダート', '短距離', 'マイル', '中距離', '長距離', '逃げ', '先行', '差し', '追込'];
  var BLUE_FACS = ['スピード', 'スタミナ', 'パワー', '根性', '賢さ'];
  var SCOPES = [['both', '本体+祖辈'], ['self', '本体'], ['anc', '祖辈']];
  var SCOPE_NAME = { both: '本体+祖辈', self: '本体', anc: '祖辈' };
  var CATS = [['a', '加速'], ['s', '开局抢位'], ['m', '中盘速度'], ['l', '终盘前半'], ['e', '末脚'], ['r', '回复'], ['x', '回复·速度'], ['g', '绿（被动）'], ['o', '其他']];
  var CAT_NAME = {};
  CATS.forEach(function (c) { CAT_NAME[c[0]] = c[1]; });

  var skillIndex = new Map(), skillNames = new Map();
  D.skills.forEach(function (s, i) { skillIndex.set(s[1], i); skillNames.set(s[0], s[1]); });

  var FM = {};
  Object.keys(D.factorIds).forEach(function (id) {
    var name = D.factorIds[id];
    var base = String(name).replace(/★+$/, '');
    var star = (String(name).match(/★/g) || []).length;
    if (!star) { var n = Number(id) % 10; star = (n >= 1 && n <= 3) ? n : 1; }
    var color = D.factors[base] || D.factors[name] || 'unknown';
    var i = skillIndex.get(base);
    FM[id] = { base: base, star: star, color: color, skillId: i == null ? null : D.skills[i][0] };
  });

  var el = function (id) { return document.getElementById(id); };
  var state = { chara: null, cid: D.courses[0][0], style: 1, top: 20, minSaddle: 20, fRed: '', fBlue: '', redScope: 'both', blueScope: 'both', scoreScope: 'all', noApt: 0, cats: { a: 1, s: 1, m: 1, l: 1, e: 1, r: 1, x: 1, g: 1, o: 1 } };
  var catBoxes = [];

  function esc(s) { return String(s).replace(/[&<>"']/g, function (ch) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]; }); }
  function tierOf(sid, style) { var i = skillIndex.get(skillNames.get(sid)); if (i == null) return '-'; return D.per[state.cid].t[i * 4 + style]; }
  function bodyOf(sid, style) { var b = D.body[state.cid] && D.body[state.cid][style]; return b && typeof b[sid] === 'number' ? b[sid] : 0; }
  function scoreOf(sid, style) { var b = D.score[state.cid] && D.score[state.cid][style]; return b && typeof b[sid] === 'number' ? b[sid] : 0; }
  function p90(style) {
    var b = D.body[state.cid][style] || {};
    var arr = Object.keys(b).map(function (k) { return b[k]; }).sort(function (x, y) { return x - y; });
    return arr.length ? Math.max(0.5, arr[Math.floor(arr.length * 0.9)]) : 1.2;
  }
  function seasonOf(dateStr) {
    var m = /^(\d{4})-(\d{2})/.exec(String(dateStr || ''));
    if (!m) return '';
    var mo = Number(m[2]);
    return mo >= 3 && mo <= 5 ? '春' : mo >= 6 && mo <= 8 ? '夏' : mo >= 9 && mo <= 11 ? '秋' : '冬';
  }
  function courseSeason() {
    var list = D.upcoming || [];
    for (var i = 0; i < list.length; i++) if (list[i].courseId === state.cid) return seasonOf(list[i].raceDate);
    return '';
  }
  function seasonOfSkill(sid) { return (D.seasons || {})[sid] || ''; }
  function seasonOk(sid) { var s = seasonOfSkill(sid); return !s || !state.season || s === state.season; }
  function catOf(sid) {
    var i = skillIndex.get(skillNames.get(sid));
    if (i == null) return '';
    var k = D.per[state.cid].k;
    return k ? (k[i * 4 + state.style] || '') : '';
  }
  function catOn(sid) { var c = catOf(sid); return !c || !!state.cats[c]; }
  function dimsOf() {
    var m = /-(turf|dirt)-(\d+)/.exec(state.cid);
    var ground = m[1] === 'turf' ? '芝' : 'ダート';
    var d = Number(m[2]);
    var dist = d <= 1400 ? '短距離' : d <= 1800 ? 'マイル' : d <= 2400 ? '中距離' : '長距離';
    return [['场地', ground], ['距离', dist], ['跑法', STYLE_JP[state.style]]];
  }
  function roleOf(fi) { return fi === 0 ? 0 : fi % 3 === 0 ? 1 : fi % 3; }
  function faceW(fi) { return fi === 0 ? 1 : P.grand; }
  function starCoef(type, st) { return P.star[st - 1] * (P.rate[type] || P.rate.white)[st - 1] / P.rate.white[st - 1]; }
  function q1(fi, k, st) { return 1 - Math.pow(1 - Math.min(1, ((P.rate[k] || P.rate.white)[st - 1] / 100) * (P.mul[roleOf(fi)] + P.affPlus / 100)), P.events); }
  function disc(lv) { var L = Math.min(5, Math.max(0, lv)); var a = Math.floor(L), b = Math.min(5, a + 1); var hd = [0, 0.10, 0.20, 0.30, 0.35, 0.40]; return hd[a] + (hd[b] - hd[a]) * (L - a); }
  function hintFactor(src) {
    if (!src.length) return 1;
    var pAny = 1 - src.reduce(function (m, x) { return m * (1 - q1(x[0], x[1], x[2])); }, 1);
    var E = src.reduce(function (a, x) { return a + q1(x[0], x[1], x[2]) * x[2]; }, 0);
    var faces = new Set(src.map(function (x) { return x[0]; })).size;
    var baseLv = q1(0, 'white', 3) * 3, baseAny = q1(0, 'white', 3);
    var f = ((1 - P.anyW) * disc(E) / disc(baseLv) + P.anyW * pAny / Math.max(1e-6, baseAny)) * (1 + P.stackBonus * (faces - 1));
    return Math.max(0.2, f);
  }

  function factorHit(c, color, base, scope) {
    if (!base) return true;
    var faces = [c].concat(c.succession_chara_array || []);
    for (var i = 0; i < faces.length; i++) {
      if (scope === 'self' && i > 0) continue;
      if (scope === 'anc' && i === 0) continue;
      var arr = faces[i].factor_info_array || [];
      for (var j = 0; j < arr.length; j++) {
        var m = FM[arr[j].factor_id];
        if (m && m.color === color && m.base === base) return true;
      }
    }
    return false;
  }

  function scoreTrack(chara) {
    var raw = [chara].concat(chara.succession_chara_array || []);
    var faces = [], fis = [];
    raw.forEach(function (f, fi) {
      if (state.scoreScope === 'self' && fi > 0) return;
      if (state.scoreScope === 'anc' && fi === 0) return;
      faces.push(f); fis.push(fi);
    });
    var W = new Map();
    faces.forEach(function (f, k) {
      var fi = fis[k];
      (f.factor_info_array || []).forEach(function (it) {
        var meta = FM[it.factor_id];
        if (!meta || meta.skillId == null) return;
        if (!seasonOk(meta.skillId)) return;
        if (meta.color === 'white' && !catOn(meta.skillId)) return;
        var tier = tierOf(meta.skillId, state.style);
        var cat = CLS[tier];
        if (!cat) return;
        var e = W.get(meta.skillId) || { sid: meta.skillId, tier: tier, cat: cat, src: [] };
        e.src.push([fi, meta.color === 'green' ? 'green' : 'white', meta.star]);
        W.set(meta.skillId, e);
      });
    });
    var vRef = p90(state.style), white = 0, detail = [];
    W.forEach(function (e) {
      var v = bodyOf(e.sid, state.style);
      var rel = Math.max(0, Math.min(P.tierCap, v / vRef));
      if (rel < 1) rel = Math.pow(rel, P.lowExp);
      var pts = P.base[e.cat] * rel * hintFactor(e.src);
      white += pts;
      detail.push({ sid: e.sid, name: skillNames.get(e.sid), tier: e.tier, body: v, pts: pts });
    });
    var apt = 0, dimNames = new Set();
    if (!state.noApt) {
      var dims = dimsOf(), p3 = 1, aptDetail = [];
      dims.forEach(function (d) {
        var src = [];
        faces.forEach(function (f, k) {
          var fi = fis[k];
          (f.factor_info_array || []).forEach(function (it) {
            var meta = FM[it.factor_id];
            if (!meta) return;
            if (meta.color === 'red' && meta.base === d[1]) src.push([fi, 'red', meta.star]);
            else if (meta.color === 'gene' && meta.base === d[1] + 'の遺伝子') src.push([fi, 'gene', meta.star]);
          });
        });
        var prob = src.length ? 1 - src.reduce(function (a, x) { return a * (1 - q1(x[0], x[1], x[2])); }, 1) : 0;
        p3 *= prob;
        aptDetail.push({ dim: d[0], name: d[1], prob: prob, pts: 0 });
      });
      aptDetail.forEach(function (x) { x.pts = (P.aptW[x.dim] || 0) * x.prob + (P.apt3S * p3) / 3; });
      apt = aptDetail.reduce(function (a, x) { return a + x.pts; }, 0);
      dimNames = new Set(dims.map(function (d) { return d[1]; }));
    }
    detail.sort(function (a, b) { return scoreOf(b.sid, state.style) - scoreOf(a.sid, state.style) || b.body - a.body; });
    var hitSids = new Set(); W.forEach(function (v, k) { hitSids.add(k); });
    return { total: white + apt, white: white, apt: apt, detail: detail, hit: detail.length, hitSids: hitSids, dimNames: dimNames };
  }

  function collectFactors(chara, hitSids, dimNames) {
    var faces = [chara].concat(chara.succession_chara_array || []);
    var out = {};
    faces.forEach(function (f, fi) {
      (f.factor_info_array || []).forEach(function (it) {
        var meta = FM[it.factor_id];
        if (!meta) return;
        var cat = meta.skillId != null ? catOf(meta.skillId) : '';
        if (meta.color === 'white' && cat && !state.cats[cat]) return;
        var slot = fi === 0 ? 'self' : 'anc';
        var g = out[meta.color] || (out[meta.color] = { self: new Map(), anc: new Map() });
        var key = String(it.factor_id);
        if (!g[slot].has(key)) {
          var isRed = meta.color === 'red' && dimNames.has(meta.base);
          var isGene = meta.color === 'gene' && dimNames.has(String(meta.base).replace(/の遺伝子$/, ''));
          var okSeason = meta.skillId == null || seasonOk(meta.skillId);
          var tier = meta.skillId != null ? tierOf(meta.skillId, state.style) : (isRed || isGene ? 'apt' : '');
          var hit = okSeason && ((meta.skillId != null && hitSids.has(meta.skillId)) || isRed || isGene);
          var score = meta.skillId != null && okSeason ? scoreOf(meta.skillId, state.style) : 0;
          g[slot].set(key, { id: Number(it.factor_id), name: meta.base, star: meta.star, hit: hit, tier: tier, score: score, cat: cat });
        }
      });
    });
    return out;
  }

  function charaName(c) {
    var u = D.names[c.card_id];
    if (!u) return 'card' + c.card_id;
    var b = D.names[u.CharaId];
    return (b ? b.Name : String(u.CharaId)) + u.Name;
  }

  function fb(k, x) {
    return '<span class="fb f' + k + (x.hit ? ' hit hit' + (x.tier || 'X') : '') + '">' + esc(x.name) + (x.star > 0 ? '<i>' + '★'.repeat(x.star) + '</i>' : '') + '</span>';
  }
  function toArr(m) { var a = []; m.forEach(function (v) { a.push(v); }); a.sort(function (x, y) { return x.id - y.id; }); return a; }
  function fln(label, m, k) { return flnArr(label, toArr(m), k, false); }
  function flnArr(label, arr, k, dim) {
    return '<div class="fln"><span class="fw">' + label + '</span>' + arr.map(function (x) {
      var cls = 'fb f' + k + (dim ? ' off' : (x.hit ? ' hit hit' + (x.tier || 'X') : ''));
      return '<span class="' + cls + '">' + esc(x.name) + (x.star > 0 ? '<i>' + '★'.repeat(x.star) + '</i>' : '') + '</span>';
    }).join('') + '</div>';
  }
  function whiteCell(g) {
    var self = toArr(g.self), anc = toArr(g.anc);
    var on = function (x) { return x.hit && x.score > 0; };
    var selfOn = self.filter(on);
    var ancOn = anc.filter(on);
    var off = self.concat(anc).filter(function (x) { return !on(x); });
    var html = '<div class="grp gwhite"><div class="gl" style="--c:' + FCOLOR.white + '">白因子<b>' + (self.length + anc.length) + '</b></div>';
    if (selfOn.length) html += flnArr('本体', selfOn, 'white', false);
    if (ancOn.length) html += '<details class="fold"><summary>展开祖辈 ' + ancOn.length + ' 项</summary>' + flnArr('祖辈', ancOn, 'white', false) + '</details>';
    if (off.length) html += '<details class="fold dim"><summary>其余 ' + off.length + ' 个无关因子</summary>' + flnArr('', off, 'white', true) + '</details>';
    return html + '</div>';
  }
  function grpCell(k, g) {
    if (!g || (!g.self.size && !g.anc.size)) return '<div class="grp g' + k + ' empty"></div>';
    if (k === 'white') return whiteCell(g);
    var cnt;
    if (STAR_GROUPS[k]) {
      var s = 0; g.self.forEach(function (v) { s += v.star; }); g.anc.forEach(function (v) { s += v.star; });
      cnt = s + '★';
    } else {
      cnt = g.self.size + g.anc.size;
    }
    var selfRow = g.self.size ? fln('本体', g.self, k) : '';
    var ancRow = g.anc.size ? fln('祖辈', g.anc, k) : '';
    if (FOLD_GROUPS[k] && g.anc.size) {
      var n = g.anc.size;
      ancRow = '<details class="fold"><summary>展开祖辈 ' + n + ' 项</summary>' + fln('祖辈', g.anc, k) + '</details>';
      if (!g.self.size) selfRow = '<div class="fln"><span class="fw">本体</span><span style="color:#b0b6bd;font-size:10.5px">无</span></div>';
    }
    return '<div class="grp g' + k + '"><div class="gl" style="--c:' + FCOLOR[k] + '">' + FNAME[k] + '<b>' + cnt + '</b></div>' + selfRow + ancRow + '</div>';
  }

  function render(top) {
    var html = '';
    for (var i = 0; i < top.length; i++) {
      var c = top[i].c, r = top[i].r;
      var fac = collectFactors(c, r.hitSids, r.dimNames);
      var rowsHtml = FROWS.map(function (ks, ri) {
        return '<div class="frow r' + (ri + 1) + '">' + ks.map(function (k) { return grpCell(k, fac[k]); }).join('') + '</div>';
      }).join('');
      var saddles = (c.win_saddle_id_array || []).length;
      var full = charaName(c);
      var mm = /^(.*?)(\[.*\])$/.exec(full);
      var nmMain = mm ? mm[1] : full, nmSub = mm ? mm[2] : '';
      var dateStr = String(c.create_time || '').slice(0, 10);
      html += '<tr><td class="rk">' + (i + 1) + '</td><td class="pt">' + r.total.toFixed(1) + '</td><td class="nm"><b>' + esc(nmMain) + '</b>' + (nmSub ? '<small>' + esc(nmSub) + '</small>' : '') + '<em>' + esc(dateStr) + '</em></td><td class="rs">' + c.rank_score + '</td><td class="sa">' + saddles + '</td><td class="fc">' + rowsHtml + '</td></tr>';
    }
    el('tbody').innerHTML = html;
  }

  function computeAndRender() {
    if (!state.chara || !state.chara.length) {
      el('empty').style.display = 'block';
      el('tbody').innerHTML = '';
      return;
    }
    var t0 = performance.now();
    state.season = courseSeason();
    var pool = state.chara.filter(function (c) {
      if (state.minSaddle != null && (c.win_saddle_id_array || []).length < state.minSaddle) return false;
      if (!factorHit(c, 'red', state.fRed, state.redScope)) return false;
      if (!factorHit(c, 'blue', state.fBlue, state.blueScope)) return false;
      return true;
    });
    var rows = pool.map(function (c) { return { c: c, r: scoreTrack(c) }; });
    rows.sort(function (a, b) { return b.r.total - a.r.total || b.c.rank_score - a.c.rank_score; });
    var top = rows.slice(0, state.top);
    render(top);
    var conds = [];
    if (state.scoreScope !== 'all') conds.push('评分=' + (state.scoreScope === 'self' ? '只看本体' : '只看祖辈'));
    if (state.minSaddle != null) conds.push('胜鞍≥' + state.minSaddle);
    if (state.fRed) conds.push('红=' + state.fRed + '（' + SCOPE_NAME[state.redScope] + '）');
    if (state.fBlue) conds.push('蓝=' + state.fBlue + '（' + SCOPE_NAME[state.blueScope] + '）');
    if (CATS.some(function (c) { return !state.cats[c[0]]; })) conds.push('类别=' + catSummary());
    if (state.noApt) conds.push('适性不计分');
    var head = conds.length ? conds.join(' · ') + ' · ' : '';
    el('status').textContent = statusWithCache(head + '命中 ' + pool.length + '/' + state.chara.length + ' 匹 · ' + Math.round(performance.now() - t0) + ' ms · 显示前 ' + top.length + (state.season ? ' · ' + state.season + '季' : ''));
  }

  // ---- 上次选择文件的本地记忆（IndexedDB，file:// 下可用） ----
  var DB_NAME = 'stud-ranker-v1', STORE = 'chara', KEY = 'last';
  function idbOpen() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(STORE); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function cacheSave(name, text) {
    idbOpen().then(function (db) {
      var tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({ name: name, text: text, at: Date.now() }, KEY);
      tx.oncomplete = function () { db.close(); };
      tx.onerror = function () { db.close(); };
    }).catch(function () {});
  }
  function cacheLoad() {
    return idbOpen().then(function (db) {
      return new Promise(function (res) {
        var tx = db.transaction(STORE, 'readonly');
        var rq = tx.objectStore(STORE).get(KEY);
        rq.onsuccess = function () { var v = rq.result || null; db.close(); res(v); };
        rq.onerror = function () { db.close(); res(null); };
      });
    }).catch(function () { return null; });
  }
  function cacheClear() {
    idbOpen().then(function (db) {
      var tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(KEY);
      tx.oncomplete = function () { db.close(); };
      tx.onerror = function () { db.close(); };
    }).catch(function () {});
  }
  function fmtAt(ts) {
    try { var d = new Date(ts); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); } catch (e) { return ''; }
  }
  function statusWithCache(base) {
    if (!state.cacheName) return base;
    return base + ' · 上次文件 ' + state.cacheName + '（' + fmtAt(state.cacheAt) + '，选新文件可更新）';
  }
  function slimChara(arr) {
    return arr.map(function (c) {
      return {
        card_id: c.card_id,
        rank_score: c.rank_score,
        create_time: c.create_time,
        win_saddle_id_array: c.win_saddle_id_array || [],
        factor_info_array: (c.factor_info_array || []).map(function (f) { return { factor_id: f.factor_id }; }),
        succession_chara_array: (c.succession_chara_array || []).map(function (s) {
          return { card_id: s.card_id, factor_info_array: (s.factor_info_array || []).map(function (f) { return { factor_id: f.factor_id }; }) };
        })
      };
    });
  }
  function parseChara(text) {
    var obj = JSON.parse(text);
    var arr = Array.isArray(obj) ? obj : Object.values(obj);
    if (!arr.length || !arr[0] || !arr[0].factor_info_array) throw new Error('不是 trained_chara.json');
    return arr;
  }
  function boot() {
    cacheLoad().then(function (c) {
      if (!c || !c.text) return;
      try {
        state.chara = parseChara(c.text, c.name);
        state.cacheName = c.name;
        state.cacheAt = c.at;
        el('empty').style.display = 'none';
        if (el('forget')) el('forget').style.display = 'inline';
        computeAndRender();
      } catch (e) {
        cacheClear();
      }
    });
  }

  function fillFacSelect(id, list) {
    var all = document.createElement('option');
    all.value = ''; all.textContent = '不限';
    el(id).appendChild(all);
    list.forEach(function (name) {
      var o = document.createElement('option');
      o.value = name; o.textContent = name;
      el(id).appendChild(o);
    });
    el(id).value = '';
  }
  function fillScopeSelect(id, def) {
    SCOPES.forEach(function (s) {
      var o = document.createElement('option');
      o.value = s[0]; o.textContent = s[1];
      el(id).appendChild(o);
    });
    el(id).value = def;
  }

  function catSummary() {
    var on = [];
    CATS.forEach(function (c) { if (state.cats[c[0]]) on.push(c[1]); });
    if (on.length === CATS.length) return '全部';
    if (!on.length) return '无（白因子不计分）';
    if (on.length <= 2) return on.join('、');
    return on.length + '/' + CATS.length;
  }
  function updateCatSum() { el('catSum').textContent = '技能类别：' + catSummary(); }
  function setAllCats(v) {
    CATS.forEach(function (c) { state.cats[c[0]] = v ? 1 : 0; });
    catBoxes.forEach(function (cb) { cb.checked = !!v; });
    updateCatSum();
    computeAndRender();
  }

  function init() {
    D.courses.forEach(function (c) {
      var o = document.createElement('option');
      o.value = c[0]; o.textContent = c[1];
      el('course').appendChild(o);
    });
    STYLES.forEach(function (s, i) {
      var o = document.createElement('option');
      o.value = String(i); o.textContent = s;
      el('style').appendChild(o);
    });
    el('course').value = state.cid;
    el('style').value = String(state.style);
    el('scoreScope').value = state.scoreScope;
    fillFacSelect('fRed', RED_FACS);
    fillFacSelect('fBlue', BLUE_FACS);
    fillScopeSelect('fRedScope', state.redScope);
    fillScopeSelect('fBlueScope', state.blueScope);
    CATS.forEach(function (c) {
      var lab = document.createElement('label');
      var cb = document.createElement('input');
      cb.type = 'checkbox'; cb.value = c[0]; cb.checked = !!state.cats[c[0]];
      cb.setAttribute('data-cat', c[0]);
      catBoxes.push(cb);
      lab.appendChild(cb);
      lab.appendChild(document.createTextNode(c[1]));
      el('catbox').appendChild(lab);
    });
    el('catbox').addEventListener('change', function (e) {
      var t = e.target;
      if (!t || t.type !== 'checkbox') return;
      state.cats[t.value] = t.checked ? 1 : 0;
      updateCatSum();
      computeAndRender();
    });
    el('catAll').addEventListener('click', function () { setAllCats(true); });
    el('catNone').addEventListener('click', function () { setAllCats(false); });
    if (document.addEventListener) document.addEventListener('click', function (e) {
      var p = el('catp');
      if (p && p.open && !p.contains(e.target)) p.open = false;
    });
    updateCatSum();

    el('file').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        try {
          var arr = slimChara(parseChara(fr.result));
          state.chara = arr;
          state.cacheName = f.name;
          state.cacheAt = Date.now();
          cacheSave(f.name, JSON.stringify(arr));
          if (el('forget')) el('forget').style.display = 'inline';
          el('empty').style.display = 'none';
          computeAndRender();
        } catch (err) {
          el('status').textContent = '读取失败：' + err.message;
        }
      };
      fr.readAsText(f, 'utf-8');
    });

    el('course').addEventListener('change', function (e) { state.cid = e.target.value; computeAndRender(); });
    el('style').addEventListener('change', function (e) { state.style = Number(e.target.value); computeAndRender(); });
    el('top').addEventListener('change', function (e) {
      var v = parseInt(e.target.value, 10);
      state.top = (v > 0 && v <= 500) ? v : 20;
      e.target.value = state.top;
      computeAndRender();
    });
    el('minSaddle').addEventListener('change', function (e) {
      var raw = String(e.target.value).trim();
      state.minSaddle = raw === '' ? null : Math.max(0, parseInt(raw, 10) || 0);
      computeAndRender();
    });
    el('scoreScope').addEventListener('change', function (e) { state.scoreScope = e.target.value; computeAndRender(); });
    el('noApt').checked = !!state.noApt;
    el('noApt').addEventListener('change', function (e) { state.noApt = e.target.checked ? 1 : 0; computeAndRender(); });
    el('fRed').addEventListener('change', function (e) { state.fRed = e.target.value; computeAndRender(); });
    el('fBlue').addEventListener('change', function (e) { state.fBlue = e.target.value; computeAndRender(); });
    el('fRedScope').addEventListener('change', function (e) { state.redScope = e.target.value; computeAndRender(); });
    el('fBlueScope').addEventListener('change', function (e) { state.blueScope = e.target.value; computeAndRender(); });
    if (el('forget')) {
      el('forget').addEventListener('click', function (e) {
        e.preventDefault();
        cacheClear();
        state.cacheName = '';
        state.cacheAt = 0;
        this.style.display = 'none';
        el('status').textContent = '已清除上次文件记录';
      });
    }
  }

  init();
  boot();
})();
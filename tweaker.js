/* 枪火军团 GATEFRONT 本地改值器 (tweaker)
 * 依赖 index.html 里注入的钩子：
 *   window.__GF_PLAYER  —— 当前对局状态实例（bt 的实例）
 *   window.__GF_PROFILE —— 已加载的个人档（credits / known ...）
 *   window.__GF_TABLES  —— 数值表（caps = 属性上限 et，gear = 装备表 ...）
 *   window.__GF_SPEED   —— 主循环时间倍速（1 = 原速）
 * 所有覆盖保存在 localStorage 的 gf.tweak.v1 里，刷新后自动恢复。
 */
(function () {
  "use strict";
  if (window.__GF_TWEAK) return;

  var KEY = "gf.tweak.v1";
  var S = {
    open: false,
    god: !1,      // 无敌：把 hurt() 短路掉
    lockHp: !1,   // 锁血：每帧 hp = maxHP
    speed: 1,     // 游戏时间倍速（主循环里的 __GF_SPEED）
    item: "",     // 道具选择器当前选中的 id
    fields: {},   // 属性覆盖 {key: 数字字符串}
    caps: {}      // 上限覆盖 {key: 数字字符串}
  };

  try {
    var raw = localStorage.getItem(KEY);
    if (raw) {
      var saved = JSON.parse(raw);
      S.open = !!saved.open;
      S.god = !!saved.god;
      S.lockHp = !!saved.lockHp;
      S.speed = Number(saved.speed) > 0 ? Number(saved.speed) : 1;
      S.item = typeof saved.item === "string" ? saved.item : "";
      S.fields = saved.fields && typeof saved.fields === "object" ? saved.fields : {};
      S.caps = saved.caps && typeof saved.caps === "object" ? saved.caps : {};
    }
  } catch (e) {}

  var SLOT_NAMES = { gun: "主武器", troop: "士兵", ammo: "子弹", side: "副武器", suit: "装甲", pet: "召唤物" };

  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  }

  // ---- 覆盖组 ----------------------------------------------------------
  // [字段名, 标签, 步长, 说明]
  var STATS = [
    ["maxHP", "生命上限", 10],
    ["armor", "护甲层数", 1],
    ["rounds", "每发子弹数", 1],
    ["rate", "射速 %", 10],
    ["force", "威力 %", 50],
    ["reach", "射程加成", 1],
    ["effect", "弹射", 1],
    ["men", "士兵数", 1],
    ["squadPower", "军团威力 %", 50],
    ["squadRounds", "士兵弹量", 1],
    ["armyRank", "全军晋阶", 1],
    ["energy", "支援储能 0-100", 5],
    ["overdrive", "超频 秒", 1],
    ["supply", "空中支援", 1],
    ["companion", "召唤强化", 1],
    ["mount", "副武强化", 1],
    ["shell", "机甲强化", 1]
  ];
  var MULTS = [
    ["fireSpeed", "射速倍率", 0.1],
    ["critScale", "暴击倍率", 0.5],
    ["ammoBoost", "弹效倍率", 0.1],
    ["eliteDamage", "精英增伤倍率", 0.1]
  ];
  // caps 对应闭包里的 et 表
  var CAPS = [
    ["men", "士兵上限", 1, "24"],
    ["rounds", "子弹上限", 1, "6"],
    ["rate", "射速上限", 10, "240"],
    ["reach", "射程上限", 1, "12"],
    ["effect", "弹射上限", 1, "6"],
    ["armor", "护甲上限", 1, "6"],
    ["squadRounds", "士兵弹量上限", 1, "4"]
  ];

  var STYLE = [
    "#gf-tw{position:fixed;inset:0;z-index:2147483600;pointer-events:none;font:600 13px/1.45 'PingFang SC','Microsoft YaHei',system-ui,sans-serif;color:#dff4ff}",
    "#gf-tw *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}",
    "#gf-tw button,#gf-tw input{font:inherit;color:inherit}",
    "#gf-tw input{user-select:text;-webkit-user-select:text;touch-action:manipulation}",
    "#gf-tw-btn{position:fixed;left:10px;bottom:12px;width:44px;height:44px;border-radius:12px;border:1px solid #44ddff;background:rgba(6,22,44,.86);color:#44ddff;font-size:15px;font-weight:800;pointer-events:auto;backdrop-filter:blur(6px);box-shadow:0 0 12px rgba(68,221,255,.35)}",
    "#gf-tw-btn:active{background:#44ddff;color:#06162c}",
    "#gf-tw-panel{position:fixed;left:8px;bottom:62px;width:min(340px,94vw);max-height:64vh;display:flex;flex-direction:column;background:rgba(6,22,44,.95);border:1px solid rgba(68,221,255,.55);border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,.6);pointer-events:auto;overflow:hidden}",
    "#gf-tw-panel.gf-off{display:none}",
    ".gf-tw-head{display:flex;align-items:center;gap:6px;padding:7px 10px;background:linear-gradient(90deg,rgba(68,221,255,.18),rgba(68,221,255,0));border-bottom:1px solid rgba(68,221,255,.25);flex:0 0 auto}",
    ".gf-tw-head b{font-size:13px;color:#ffce38;letter-spacing:.5px}",
    ".gf-tw-head span{flex:1;font-size:11px;color:#8fc7e8;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".gf-tw-head button{width:26px;height:26px;border-radius:7px;border:1px solid rgba(68,221,255,.35);background:rgba(68,221,255,.1);color:#9fe6ff;font-size:15px;line-height:1}",
    ".gf-tw-body{overflow-y:auto;-webkit-overflow-scrolling:touch;padding:6px 10px 10px;flex:1 1 auto}",
    ".gf-tw-sec{margin:6px 0 10px}",
    ".gf-tw-title{font-size:12px;color:#ffce38;margin:4px 0;letter-spacing:.4px}",
    ".gf-tw-title small{color:#6f9ab5;font-weight:500;letter-spacing:0}",
    ".gf-tw-grid{display:grid;grid-template-columns:1fr 1fr;gap:5px 8px}",
    ".gf-tw-cell{display:flex;align-items:center;justify-content:space-between;gap:4px;background:rgba(68,221,255,.06);border:1px solid rgba(68,221,255,.12);border-radius:7px;padding:3px 5px}",
    ".gf-tw-cell span{font-size:11px;color:#b9e4f8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".gf-tw-cell input{width:56px;min-width:0;text-align:right;background:rgba(0,0,0,.35);border:1px solid rgba(68,221,255,.25);border-radius:5px;padding:2px 4px;font-size:12px;outline:none}",
    ".gf-tw-cell input:focus{border-color:#44ddff;box-shadow:0 0 0 2px rgba(68,221,255,.18)}",
    ".gf-tw-cell input::placeholder{color:#5c8098;font-weight:400}",
    ".gf-tw-flex{display:flex;flex-wrap:wrap;gap:6px;margin:5px 0}",
    ".gf-tw-flex button{flex:1 1 auto;min-width:66px;padding:6px 8px;border-radius:8px;border:1px solid rgba(68,221,255,.35);background:rgba(68,221,255,.1);color:#bff0ff;font-size:12px}",
    ".gf-tw-flex button:active{background:#44ddff;color:#06162c}",
    ".gf-tw-flex button.warn{border-color:rgba(255,120,90,.55);background:rgba(255,120,90,.12);color:#ffb5a0}",
    ".gf-tw-togs{display:flex;gap:14px;margin:4px 0 2px}",
    ".gf-tw-togs label{display:flex;align-items:center;gap:5px;font-size:12px;color:#c9ecff;user-select:none}",
    ".gf-tw-togs input{width:16px;height:16px;accent-color:#44ddff}",
    ".gf-tw-note{font-size:11px;color:#6f9ab5;font-weight:500;margin:3px 0 0}",
    ".gf-tw-credits{display:flex;gap:5px;align-items:center;margin-top:4px}",
    ".gf-tw-credits input{flex:1 1 80px;min-width:0;text-align:right;background:rgba(0,0,0,.35);border:1px solid rgba(68,221,255,.25);border-radius:6px;padding:4px 6px;font-size:12px;outline:none}",
    ".gf-tw-credits button{flex:0 0 auto;padding:5px 8px;border-radius:7px;border:1px solid rgba(255,206,56,.45);background:rgba(255,206,56,.12);color:#ffe08a;font-size:12px}",
    ".gf-tw-credits button:active{background:#ffce38;color:#06162c}"
    ,
    ".gf-tw-sel{display:flex;gap:5px;align-items:center;margin-top:4px}",
    ".gf-tw-sel select{flex:1 1 auto;min-width:0;background:rgba(0,0,0,.4);border:1px solid rgba(68,221,255,.3);border-radius:7px;padding:5px 6px;font-size:12px;color:#cfefff;outline:none}",
    ".gf-tw-sel select option,.gf-tw-sel select optgroup{background:#0a1c33;color:#dff4ff}",
    ".gf-tw-sel button{flex:0 0 auto;padding:5px 8px;border-radius:7px;border:1px solid rgba(68,221,255,.35);background:rgba(68,221,255,.1);color:#bff0ff;font-size:12px}",
    ".gf-tw-sel button:active{background:#44ddff;color:#06162c}",
    ".gf-tw-speed{display:flex;flex-wrap:wrap;gap:5px;margin:4px 0}",
    ".gf-tw-speed button{flex:1 1 auto;min-width:44px;padding:6px 4px;border-radius:8px;border:1px solid rgba(68,221,255,.35);background:rgba(68,221,255,.08);color:#bff0ff;font-size:12px}",
    ".gf-tw-speed button.on{background:#44ddff;color:#06162c;font-weight:800}",
    ".gf-tw-speed button:active{background:#44ddff;color:#06162c}"
  ].join("");

  var style = document.createElement("style");
  style.textContent = STYLE;
  (document.head || document.documentElement).appendChild(style);

  // ---- DOM ------------------------------------------------------------
  var root = document.createElement("div");
  root.id = "gf-tw";
  root.innerHTML =
    '<button id="gf-tw-btn" type="button" aria-label="改值器">改</button>' +
    '<div id="gf-tw-panel" class="gf-off">' +
      '<div class="gf-tw-head"><b>改值器</b><span id="gf-tw-stat">等待游戏…</span>' +
      '<button id="gf-tw-close" type="button" aria-label="关闭">×</button></div>' +
      '<div class="gf-tw-body">' +

        '<div class="gf-tw-sec">' +
          '<div class="gf-tw-title">快捷</div>' +
          '<div class="gf-tw-togs">' +
            '<label><input type="checkbox" id="gf-tw-god"> 无敌（不受伤）</label>' +
            '<label><input type="checkbox" id="gf-tw-lock"> 锁血（每帧回满）</label>' +
          '</div>' +
          '<div class="gf-tw-flex">' +
            '<button type="button" data-act="heal">满血</button>' +
            '<button type="button" data-act="energy">满能量</button>' +
            '<button type="button" data-act="armor">护甲 +10</button>' +
            '<button type="button" data-act="unlock">解锁全装备</button>' +
          '</div>' +
          '<div class="gf-tw-credits">' +
            '<span style="font-size:11px;color:#b9e4f8">金币</span>' +
            '<input id="gf-tw-credits" type="number" inputmode="numeric" placeholder="当前余额">' +
            '<button type="button" data-act="setcredits">设为</button>' +
            '<button type="button" data-act="addcredits">+100万</button>' +
          '</div>' +
        '</div>' +

        '<div class="gf-tw-sec" id="gf-tw-speed">' +
          '<div class="gf-tw-title">加速系统 <small>游戏内时间倍速</small></div>' +
          '<div class="gf-tw-speed" id="gf-tw-speedbtns"></div>' +
          '<div class="gf-tw-credits">' +
            '<span style="font-size:11px;color:#b9e4f8">自定义</span>' +
            '<input id="gf-tw-speedin" type="number" inputmode="decimal" step="0.5" min="0.1" max="10" placeholder="1">' +
          '</div>' +
          '<p class="gf-tw-note" id="gf-tw-speedtip">当前 1x</p>' +
        '</div>' +

        '<div class="gf-tw-sec" id="gf-tw-items">' +
          '<div class="gf-tw-title">道具选择 <small>选一个 → 装上 / 强化</small></div>' +
          '<div class="gf-tw-sel">' +
            '<select id="gf-tw-item"></select>' +
            '<button type="button" data-act="equip">装上</button>' +
            '<button type="button" data-act="levelup">强化+1</button>' +
          '</div>' +
          '<p class="gf-tw-note" id="gf-tw-itemtip">—</p>' +
        '</div>' +

        '<div class="gf-tw-sec" id="gf-tw-stats">' +
          '<div class="gf-tw-title">属性覆盖 <small>留空=不改</small></div>' +
          '<div class="gf-tw-grid"></div>' +
          '<div class="gf-tw-flex">' +
            '<button type="button" data-act="fill">填入当前值</button>' +
            '<button type="button" data-act="clear" class="warn">清空覆盖</button>' +
          '</div>' +
        '</div>' +

        '<div class="gf-tw-sec" id="gf-tw-mults">' +
          '<div class="gf-tw-title">倍率 <small>进阶，留空=不改</small></div>' +
          '<div class="gf-tw-grid"></div>' +
        '</div>' +

        '<div class="gf-tw-sec" id="gf-tw-caps">' +
          '<div class="gf-tw-title">属性上限 <small>抬高升级/获取的天花板</small></div>' +
          '<div class="gf-tw-grid"></div>' +
          '<div class="gf-tw-flex">' +
            '<button type="button" data-act="fillcaps">填入当前上限</button>' +
            '<button type="button" data-act="clearcaps" class="warn">恢复默认上限</button>' +
          '</div>' +
        '</div>' +

        '<p class="gf-tw-note">数据保存在本机浏览器；开新局后自动对新角色生效。无敌/锁血为即时开关。</p>' +
      '</div>' +
    '</div>';
  (document.body || document.documentElement).appendChild(root);

  var btn = root.querySelector("#gf-tw-btn");
  var panel = root.querySelector("#gf-tw-panel");
  var statEl = root.querySelector("#gf-tw-stat");
  var godEl = root.querySelector("#gf-tw-god");
  var lockEl = root.querySelector("#gf-tw-lock");
  var credEl = root.querySelector("#gf-tw-credits");
  var statsGrid = root.querySelector("#gf-tw-stats .gf-tw-grid");
  var multsGrid = root.querySelector("#gf-tw-mults .gf-tw-grid");
  var capsGrid = root.querySelector("#gf-tw-caps .gf-tw-grid");
  var speedBtns = root.querySelector("#gf-tw-speedbtns");
  var speedIn = root.querySelector("#gf-tw-speedin");
  var speedTip = root.querySelector("#gf-tw-speedtip");
  var itemSel = root.querySelector("#gf-tw-item");
  var itemTip = root.querySelector("#gf-tw-itemtip");

  function makeCell(parent, key, label, step, placeholder, store) {
    var cell = document.createElement("label");
    cell.className = "gf-tw-cell";
    var span = document.createElement("span");
    span.textContent = label;
    var input = document.createElement("input");
    input.type = "number";
    input.inputMode = "decimal";
    input.step = String(step);
    input.placeholder = placeholder || "—";
    input.dataset.key = key;
    var cur = store[key];
    if (cur !== undefined && cur !== null && cur !== "") input.value = String(cur);
    input.addEventListener("input", function () {
      if (input.value === "") delete store[key];
      else store[key] = input.value;
      persist();
    });
    cell.appendChild(span);
    cell.appendChild(input);
    parent.appendChild(cell);
    return input;
  }

  var statInputs = {};
  STATS.forEach(function (d) { statInputs[d[0]] = makeCell(statsGrid, d[0], d[1], d[2], "—", S.fields); });
  MULTS.forEach(function (d) { makeCell(multsGrid, d[0], d[1], d[2], "—", S.fields); });
  var capInputs = {};
  CAPS.forEach(function (d) { capInputs[d[0]] = makeCell(capsGrid, d[0], d[1], d[2], "默认 " + d[3], S.caps); });

  // ---- 加速系统 --------------------------------------------------------
  var SPEED_STEPS = [1, 2, 3, 5, 8];
  function clampSpeed(v) {
    v = Number(v);
    if (!isFinite(v) || v <= 0) v = 1;
    return Math.round(Math.max(0.1, Math.min(10, v)) * 100) / 100;
  }
  function setSpeed(v) {
    S.speed = clampSpeed(v);
    window.__GF_SPEED = S.speed;
    persist();
    syncSpeedUI();
  }
  function syncSpeedUI() {
    Array.prototype.forEach.call(speedBtns.querySelectorAll("button"), function (b) {
      b.classList.toggle("on", Number(b.dataset.speed) === S.speed);
    });
    if (document.activeElement !== speedIn) speedIn.value = String(S.speed);
    speedTip.textContent = "当前 " + S.speed + "x · 时间倍速（拉太高会卡，8x 已很吃力）";
  }
  SPEED_STEPS.forEach(function (n) {
    var b = document.createElement("button");
    b.type = "button";
    b.dataset.speed = String(n);
    b.textContent = n + "x";
    b.addEventListener("click", function () { setSpeed(n); });
    speedBtns.appendChild(b);
  });
  speedIn.addEventListener("change", function () { setSpeed(speedIn.value); });
  window.__GF_SPEED = S.speed;

  // ---- 道具选择 --------------------------------------------------------
  function buildItemSelect() {
    var T = window.__GF_TABLES;
    if (!T || !T.gearList || itemSel.options.length) return;
    var order = T.slots || ["gun", "troop", "ammo", "side", "suit", "pet"];
    var bySlot = {};
    T.gearList.forEach(function (g) { (bySlot[g.slot] = bySlot[g.slot] || []).push(g); });
    order.forEach(function (slot) {
      var list = bySlot[slot];
      if (!list || !list.length) return;
      var og = document.createElement("optgroup");
      og.label = SLOT_NAMES[slot] || slot;
      list.forEach(function (g) {
        var o = document.createElement("option");
        o.value = g.id;
        o.textContent = g.name + " · " + g.id;
        og.appendChild(o);
      });
      itemSel.appendChild(og);
    });
    if (S.item) itemSel.value = S.item;
    if (!itemSel.value && itemSel.options.length) itemSel.value = itemSel.options[0].value;
    S.item = itemSel.value || "";
  }
  function currentGear() {
    var T = window.__GF_TABLES;
    return T && T.gearById && itemSel.value ? T.gearById[itemSel.value] : null;
  }
  function refreshItemTip() {
    var g = currentGear();
    if (!g) { itemTip.textContent = "—"; return; }
    var p = window.__GF_PLAYER;
    var lv = p && typeof p.rank === "function" ? p.rank(g.id) : 0;
    var cur = p && p.load ? p.load[g.slot] === g.id : false;
    itemTip.textContent = (SLOT_NAMES[g.slot] || g.slot) + " · " + g.name + "（" + g.id + "）· " + g.note +
      (p ? " · 等级 " + lv + (cur ? " · 已装备" : "") : "");
  }
  function equipGear(p, gear) {
    var slot = gear.slot, id = gear.id;
    if (!p.kit) p.kit = {};
    if (!p.kit[id]) p.kit[id] = 1;
    if (!p.gearLevel) p.gearLevel = {};
    if (!p.gearLevel[slot]) p.gearLevel[slot] = 1;
    p.load[slot] = id;
    if (p.known && p.known.add) p.known.add(id);
    if (slot === "side" && typeof p.lineup === "function") {
      p.sideTeam = p.lineup("side").filter(function (x) { return x !== id; }).reverse();
      p.sideReady = p.sideTurn = 0;
    }
    if (slot === "pet" && typeof p.lineup === "function") {
      p.petTeam = p.lineup("pet").filter(function (x) { return x !== id; });
      p.petReady = p.petTurn = 0;
    }
    if (typeof p.recalc === "function") p.recalc(id);
  }
  itemSel.addEventListener("change", function () {
    S.item = itemSel.value;
    persist();
    refreshItemTip();
  });
  buildItemSelect();
  refreshItemTip();

  // ---- UI 状态 --------------------------------------------------------
  function syncUI() {
    panel.classList.toggle("gf-off", !S.open);
    godEl.checked = S.god;
    lockEl.checked = S.lockHp;
    syncSpeedUI();
    refreshItemTip();
  }
  btn.addEventListener("click", function () { S.open = !S.open; syncUI(); persist(); });
  root.querySelector("#gf-tw-close").addEventListener("click", function () { S.open = !1; syncUI(); persist(); });
  godEl.addEventListener("change", function () { S.god = godEl.checked; persist(); });
  lockEl.addEventListener("change", function () { S.lockHp = lockEl.checked; persist(); });

  // ---- 覆盖逻辑 --------------------------------------------------------
  var hookedProto = null;
  function hookProto(p) {
    var proto = Object.getPrototypeOf(p);
    if (!proto || hookedProto === proto || typeof proto.hurt !== "function") return;
    hookedProto = proto;
    var orig = proto.hurt;
    proto.hurt = function () {
      if (S.god) return;
      return orig.apply(this, arguments);
    };
  }

  function applyPlayer(p) {
    var f = S.fields;
    for (var k in f) {
      if (!Object.prototype.hasOwnProperty.call(f, k)) continue;
      var rawv = f[k];
      if (rawv === "" || rawv === null || rawv === undefined) continue;
      var n = Number(rawv);
      if (!isFinite(n)) continue;
      if (k === "men") {
        p.setMen(Math.max(1, Math.round(n) + 1));
      } else if (k === "energy") {
        p.energy = Math.max(0, Math.min(100, n));
      } else if (k === "armor") {
        p.armor = Math.max(0, Math.round(n));
      } else if (k === "overdrive") {
        p.overdrive = Math.max(0, n);
      } else {
        p[k] = n;
      }
    }
    if (S.lockHp) p.hp = p.maxHP;
  }

  function applyCaps() {
    var T = window.__GF_TABLES;
    if (!T || !T.caps) return;
    for (var k in S.caps) {
      if (!Object.prototype.hasOwnProperty.call(S.caps, k)) continue;
      var rawv = S.caps[k];
      if (rawv === "" || rawv === null || rawv === undefined) continue;
      var n = Number(rawv);
      if (isFinite(n) && n >= 0) T.caps[k] = n;
    }
  }

  // ---- 快捷动作 --------------------------------------------------------
  function doAct(act) {
    var p = window.__GF_PLAYER;
    var prof = window.__GF_PROFILE;
    var T = window.__GF_TABLES;
    if (act === "heal" && p) { p.hp = p.maxHP; }
    else if (act === "energy" && p) { p.energy = 100; }
    else if (act === "armor" && p) { p.armor = Math.round(p.armor + 10); }
    else if (act === "unlock") {
      var ids = (T && T.gearList ? T.gearList : []).map(function (g) { return g.id; });
      if (p && p.known) ids.forEach(function (id) { try { p.known.add(id); } catch (e) {} });
      if (prof) {
        prof.known = prof.known || [];
        ids.forEach(function (id) { if (prof.known.indexOf(id) < 0) prof.known.push(id); });
        saveProfile(prof);
      }
    } else if (act === "setcredits") {
      var v = Number(credEl.value);
      if (isFinite(v) && v >= 0 && prof) { prof.credits = Math.round(v); saveProfile(prof); }
    } else if (act === "addcredits") {
      if (prof) { prof.credits = (Number(prof.credits) || 0) + 1000000; saveProfile(prof); }
    } else if (act === "fill" && p) {
      STATS.forEach(function (d) {
        var k = d[0], v;
        if (k === "men") v = p.soldiers;
        else v = p[k];
        if (typeof v === "number" && isFinite(v)) {
          statInputs[k].value = String(Math.round(v * 100) / 100);
          S.fields[k] = statInputs[k].value;
        }
      });
      persist();
    } else if (act === "clear") {
      Object.keys(S.fields).forEach(function (k) { delete S.fields[k]; });
      Array.prototype.forEach.call(statsGrid.querySelectorAll("input"), function (i) { i.value = ""; });
      Array.prototype.forEach.call(multsGrid.querySelectorAll("input"), function (i) { i.value = ""; });
      persist();
    } else if (act === "fillcaps" && T && T.caps) {
      CAPS.forEach(function (d) {
        var v = T.caps[d[0]];
        if (typeof v === "number" && isFinite(v)) {
          capInputs[d[0]].value = String(v);
          S.caps[d[0]] = String(v);
        }
      });
      persist();
    } else if (act === "clearcaps" && T && T.caps) {
      Object.keys(S.caps).forEach(function (k) { delete S.caps[k]; });
      CAPS.forEach(function (d) { capInputs[d[0]].value = ""; });
      persist();
      // 直接恢复内置默认，无需刷新
      var D = { men: 24, rounds: 6, rate: 240, reach: 12, effect: 6, armor: 6, squadRounds: 4 };
      Object.keys(D).forEach(function (k) { T.caps[k] = D[k]; });
    } else if ((act === "equip" || act === "levelup") && p) {
      var gear = currentGear();
      if (gear) {
        if (act === "equip") equipGear(p, gear);
        else if (typeof p.upgrade === "function") p.upgrade(gear);
        refreshItemTip();
      }
    }
  }

  root.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest("button[data-act]") : null;
    if (b) doAct(b.dataset.act);
  });

  function saveProfile(prof) {
    // 就地改 localStorage 里的 credits / known，避免覆盖其它字段
    try {
      var rawp = localStorage.getItem("gatefront.endless.3");
      var obj = rawp ? JSON.parse(rawp) : null;
      if (!obj || typeof obj !== "object") obj = {};
      obj.credits = prof.credits;
      if (typeof prof.earned === "number") obj.earned = Math.max(Number(obj.earned) || 0, prof.earned);
      if (Array.isArray(prof.known)) obj.known = prof.known;
      localStorage.setItem("gatefront.endless.3", JSON.stringify(obj));
    } catch (e) {}
  }

  // ---- 主循环 ----------------------------------------------------------
  var frames = 0;
  function tick() {
    var p = window.__GF_PLAYER;
    window.__GF_SPEED = S.speed;
    if (p) {
      try {
        hookProto(p);
        applyPlayer(p);
        applyCaps();
      } catch (e) {}
      if (++frames % 24 === 0) {
        statEl.textContent = "第" + p.round + "轮 · 血 " + Math.ceil(p.hp) + "/" + Math.ceil(p.maxHP) +
          " · 兵 " + p.soldiers + " · 威力 " + p.force + "%";
        if (document.activeElement !== credEl && window.__GF_PROFILE) {
          credEl.placeholder = "当前 " + window.__GF_PROFILE.credits;
        }
      }
    }
    requestAnimationFrame(tick);
  }

  function applyNow() {
    var p = window.__GF_PLAYER;
    window.__GF_SPEED = S.speed;
    if (!p) return;
    try {
      hookProto(p);
      applyPlayer(p);
      applyCaps();
    } catch (e) {}
  }

  syncUI();
  window.__GF_TWEAK = {
    state: S,
    doAct: doAct,
    applyNow: applyNow,
    player: function () { return window.__GF_PLAYER; },
    profile: function () { return window.__GF_PROFILE; },
    tables: function () { return window.__GF_TABLES; }
  };
  requestAnimationFrame(tick);
  // 兜底：后台标签页/被节流的 rAF 下也能持续覆盖
  setInterval(applyNow, 80);
})();

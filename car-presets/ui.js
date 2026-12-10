// My Car Presets - game window part. Runs in the game page, like the game's own renderer/app.js.
// Adds a "Presets" tab for your own car: up to 8 presets (decal, wheels, boost, antenna, topper, finishes,
// engine audio, trail, goal explosion, anthem, with paints), one of them equipped for your career matches.
// RLC Hub Addon Manager turns everything here off for saves that did not pick this addon.
(function () {
  "use strict";
  var ID = "car-presets";
  var TAB = "presets";
  var SHOWN = 250; // items listed at once in a picker

  var SLOT_NAME = {
    decal: "Decal", wheels: "Wheels", boost: "Rocket boost", antenna: "Antenna", topper: "Topper",
    finish: "Paint finish", accent: "Accent finish", engine: "Engine audio", trail: "Trail",
    goal: "Goal explosion", anthem: "Player anthem"
  };
  var PAINTS = ["No paint", "Crimson", "Lime", "Black", "Sky Blue", "Cobalt", "Burnt Sienna", "Forest Green", "Purple", "Pink",
    "Orange", "Grey", "Titanium White", "Saffron", "Gold", "Rose Gold", "White Gold", "Onyx", "Platinum"];

  // Rocket League's paint swatches, close enough for a preview.
  var PAINT_HEX = ["", "#c3242b", "#8fd12b", "#141414", "#5cc3f0", "#3d55c8", "#7c3f1e", "#2f6e2c", "#7f35c9", "#ef6cc4",
    "#f28a1d", "#80858c", "#f5f5f5", "#f3d43a", "#c9a23a", "#dba393", "#ece0b8", "#2a2a2c", "#cfd4d8"];

  var team = "blue";     // team being edited: blue (also orange unless changed) or orange
  var cat = null;        // { slots, order, maxPresets, names: {list: {id: name}} }
  var catLoading = false;
  var catError = false;
  var shown = null;      // preset shown in the editor (index); null = the equipped one
  var pick = null;       // slot whose item list is open
  var query = "";
  var busy = false;

  function on() { return typeof window.__hubPlusOn !== "function" || window.__hubPlusOn(ID); }
  function career() { return (S && S.career) || null; }
  // In a career the presets come with the game's snapshot. In Kick Off (no career) they come from this addon's own
  // calls, kept here because the game's snapshots there don't carry them.
  var koCP = null;
  function cpData() { return (S && S.carPresets) || (!career() ? koCP : null); }
  function took(snap) {
    if (!snap) return;
    S = snap;
    if (!career() && snap.carPresets) koCP = snap.carPresets;
  }
  function inKO() { return !career() && typeof preStep !== "undefined" && preStep === KO_STEP; }
  function showing() { return (tab === TAB && !!career()) || inKO(); }
  var KO_STEP = "ko-car";
  function data() { var c = cpData(); return (c && c.locker) || null; }
  function ownBody() { var c = cpData(); return (c && c.ownBody) || 0; }
  function fold(s) {
    s = String(s == null ? "" : s).toLowerCase();
    try { s = s.normalize("NFD").replace(/[̀-ͯ]/g, ""); } catch (e) { /* old engine */ }
    return s;
  }
  function slotInfo(key) { return cat ? cat.order.filter(function (o) { return o.key === key; })[0] : null; }
  function nameOf(list, id) { return (cat && cat.names[list] && cat.names[list][id]) || ("#" + id); }
  function current() {
    var d = data();
    if (!d) return null;
    var i = shown == null ? d.active : shown;
    if (i < 0 || i >= d.presets.length) i = d.active;
    return { index: i, preset: d.presets[i] };
  }

  // The window keeps the shape the game's Locker uses; main.js checks it again (normalize).
  // Items worn on a team: orange = blue items with the orange-only changes (id 0 = "Your own" on orange).
  function worn(p, t) {
    if (t !== "orange" || !p.orange) return p.items;
    var out = {};
    Object.keys(p.items).forEach(function (k) { out[k] = p.items[k]; });
    Object.keys(p.orange).forEach(function (k) {
      if (p.orange[k].id) out[k] = p.orange[k]; else delete out[k];
    });
    return out;
  }
  function setOrange(p, k, v) {
    var o = p.orange || {};
    var b = p.items[k];
    if (!v) delete o[k];
    else if (v.id === 0 ? !b : b && b.id === v.id && (b.paint || 0) === (v.paint || 0)) delete o[k];
    else o[k] = { id: v.id, paint: v.paint || 0 };
    p.orange = Object.keys(o).length ? o : null;
  }
  function orangeOnly(p, k) { return team === "orange" && !!(p.orange && p.orange[k]); }
  function raw() {
    var d = data();
    return {
      on: d.on, clubKit: d.clubKit, title: d.title || null, active: d.active,
      presets: d.presets.map(function (p) {
        var items = {};
        Object.keys(p.items || {}).forEach(function (k) { items[k] = { id: p.items[k].id, paint: p.items[k].paint || 0 }; });
        var orange = null;
        if (p.orange) {
          orange = {};
          Object.keys(p.orange).forEach(function (k) { orange[k] = { id: p.orange[k].id || 0, paint: p.orange[k].paint || 0 }; });
        }
        return { name: p.name, items: items, orange: orange, colors: p.colors ? JSON.parse(JSON.stringify(p.colors)) : null };
      })
    };
  }
  async function save(change, toast) {
    if (busy || !data()) return;
    busy = true;
    var next = raw();
    change(next);
    var res = await hubPlus.call(ID, "save", next);
    busy = false;
    if (res.ok) {
      took(res.snapshot);
      render();
      if (toast) showToast(toast);
    } else {
      render();
      showToast(res.error || tl("Could not save."), "error");
    }
  }

  async function loadCat() {
    if (cat || catLoading) return;
    catLoading = true;
    try {
      var res = await hubPlus.call(ID, "info");
      if (!res.ok || !res.result) throw new Error(res.error || "info");
      var r = res.result;
      var names = {};
      Object.keys(r.slots || {}).forEach(function (list) {
        names[list] = {};
        r.slots[list].forEach(function (it) { names[list][it[0]] = it[1]; });
        r.slots[list] = r.slots[list].slice().sort(function (a, b) { return String(a[1]).localeCompare(String(b[1])); });
      });
      cat = { slots: r.slots, order: r.order, maxPresets: r.maxPresets || 8, names: names, palette: r.palette || { blue: [], orange: [], secondary: [] } };
    } catch (e) {
      catError = true;
      showToast(tl("Could not load the item list."), "error");
    }
    catLoading = false;
    if (showing()) render();
  }

  // ---- colours: Rocket League's swatch grids (team primary 10 x 7, accent 15 x 7) ----
  var COLOR_ROWS = [
    { key: "blue", team: "blue", label: "Primary colour", list: "blue", cols: 10 },
    { key: "accent", team: "blue", label: "Accent colour", list: "secondary", cols: 15 },
    { key: "orange", team: "orange", label: "Primary colour", list: "orange", cols: 10 },
    { key: "accentOrange", team: "orange", label: "Accent colour", list: "secondary", cols: 15 }
  ];
  function teamRows(t) { return COLOR_ROWS.filter(function (r) { return r.team === t; }); }
  var colorPick = null; // which colour grid is open
  function rgb(c) { return c ? "rgb(" + c[0] + "," + c[1] + "," + c[2] + ")" : "transparent"; }
  function colorIndex(p, key) { // the orange accent is the blue one unless changed
    var c = p && p.colors;
    if (!c) return null;
    if (key === "accentOrange" && c.accentOrange == null) return c.accent == null ? null : c.accent;
    return c[key] == null ? null : c[key];
  }
  function colorOf(p, key) {
    var row = COLOR_ROWS.filter(function (r) { return r.key === key; })[0];
    var v = colorIndex(p, key);
    return v == null || !cat ? null : (cat.palette[row.list] || [])[v] || null;
  }
  function chip(c, title) {
    return '<i class="cp-chip' + (c ? "" : " cp-chip-own") + '" style="background:' + rgb(c) + '" title="' + esc(title || "") + '"></i>';
  }
  function colorRowsHtml(p) {
    return teamRows(team).map(function (r) {
      var c = colorOf(p, r.key);
      var inherited = r.key === "accentOrange" && (!p.colors || p.colors.accentOrange == null);
      var own = r.key === "accentOrange" ? p.colors && p.colors.accentOrange != null : p.colors && p.colors[r.key] != null;
      return '<tr class="' + (colorPick === r.key ? "on" : "") + '"><td class="l locker-slot">' + esc(tl(r.label)) + "</td>" +
        '<td class="l">' + (c ? chip(c) + " <b>" + esc(tl("Swatch {n}", { n: colorIndex(p, r.key) + 1 })) + "</b>" +
          (inherited ? ' <span class="locker-own">' + esc(tl("same as blue")) + "</span>" : r.key === "accentOrange" ? ' <span class="cp-only">' + esc(tl("orange only")) + "</span>" : "")
          : '<span class="locker-own">' + esc(tl("Your own")) + "</span>") + "</td>" +
        '<td class="l"></td><td class="r locker-btns"><button type="button" class="btn ghost sm" data-action="cp-color-open" data-key="' + r.key + '">' + esc(tl("Change")) + "</button>" +
        (own ? '<button type="button" class="btn ghost sm" data-action="cp-color-clear" data-key="' + r.key + '">' + esc(r.key === "accentOrange" ? tl("Same as blue") : tl("Clear")) + "</button>" : "") + "</td></tr>" +
        (colorPick === r.key ? '<tr class="cp-grid-row"><td colspan="4">' + gridHtml(p, r) + "</td></tr>" : "");
    }).join("") +
      (p.colors && colorIndex(p, team === "orange" ? "accentOrange" : "accent") != null && colorIndex(p, team) == null
        ? '<tr><td colspan="4" class="locker-hint">' + esc(tl("An accent colour only shows with a primary colour: pick one here, or keep your own in BakkesMod's item mod.")) + "</td></tr>" : "");
  }
  function gridHtml(p, r) {
    var list = cat.palette[r.list] || [];
    var cur = colorIndex(p, r.key);
    return '<div class="cp-grid" style="grid-template-columns:repeat(' + r.cols + ',1fr)">' + list.map(function (c, i) {
      return '<button type="button" class="cp-sw' + (cur === i ? " on" : "") + '" style="background:' + rgb(c) + '" data-action="cp-color-set" data-key="' + r.key + '" data-i="' + i + '" title="' + esc(tl("Swatch {n}", { n: i + 1 })) + '"></button>';
    }).join("") + "</div>" +
      '<div class="cp-credit">' + esc(tl("The swatches of Rocket League's colour picker, as RLBot lists them (RLBotGUI, MIT license). Shades can differ a little in game.")) + "</div>";
  }

  // ---- item picker ----
  function listFor(key) {
    var info = slotInfo(key);
    var list = (info && cat.slots[info.list]) || [];
    if (key === "decal") {
      var body = ownBody();
      list = list.filter(function (d) { return !d[2] || (body && d[2] === body); });
    }
    if (query) {
      var q = fold(query);
      list = list.filter(function (it) { return fold(it[1]).indexOf(q) >= 0; });
    }
    return list;
  }
  function resultsHtml() {
    var c = current();
    if (!pick || !c) return "";
    var item = worn(c.preset, team)[pick];
    var list = listFor(pick);
    var rows = list.slice(0, SHOWN).map(function (it) {
      return '<button type="button" class="locker-item' + (item && item.id === it[0] ? " on" : "") + '" data-action="cp-choose" data-id="' + it[0] + '">' + esc(it[1]) + "</button>";
    }).join("");
    var more = list.length > SHOWN ? '<div class="locker-more">' + esc(tl("{n} more - type to narrow the list", { n: list.length - SHOWN })) + "</div>" : "";
    return rows ? rows + more : '<div class="locker-more">' + esc(tl("Nothing matches.")) + "</div>";
  }
  function pickerHtml() {
    if (!pick) return "";
    var hint = "";
    if (pick === "decal") {
      hint = ownBody()
        ? tl("Decals for the {body}, and the ones that fit every car.", { body: nameOf("body", ownBody()) })
        : tl("Play a career match and the tab learns which car you drive, and offers its own decals. Until then: the ones that fit every car.");
    }
    return '<div class="locker-pick"><div class="locker-pick-head"><b>' + esc(tl(SLOT_NAME[pick] || pick)) + "</b>" +
      '<input type="text" class="sf-text locker-q" id="cp-q" value="' + esc(query) + '" placeholder="' + esc(tl("Search")) + '" autocomplete="off" spellcheck="false">' +
      '<button type="button" class="btn ghost sm" data-action="cp-close">' + esc(tl("Done")) + "</button></div>" +
      (hint ? '<div class="locker-hint">' + esc(hint) + "</div>" : "") +
      '<div class="locker-results" id="cp-results">' + resultsHtml() + "</div></div>";
  }

  // ---- preview: pictures of what the preset puts on ----
  function swatch(paint) {
    if (!paint) return "";
    return '<i class="cp-swatch" style="background:' + PAINT_HEX[paint] + '" title="' + esc(tl(PAINTS[paint] || "")) + '"></i>' +
      '<span class="cp-paintname">' + esc(tl(PAINTS[paint] || "")) + "</span>";
  }
  // ---- which paints an item comes in (RL Garage, through main.js) ----
  var paintCache = {};  // key -> { paintable, missing } | false (unknown) ; missing = not asked yet
  var paintAsking = false;
  function paintKey(slot, name) { return slot + "|" + name + (slot === "decal" ? "|" + ownBody() : ""); }
  function paintRule(slot, name) { return paintCache[paintKey(slot, name)] || null; }
  // The paint actually shown for an item: none when it can't be painted, or doesn't come in that paint.
  function shownPaint(o, it) {
    if (!o.paint || !it || !it.paint) return 0;
    var r = paintRule(o.key, it.name || nameOf(o.list, it.id));
    if (r && (r.paintable === false || r.missing.indexOf(it.paint) >= 0)) return 0;
    return it.paint;
  }
  async function askPaints() {
    if (paintAsking || !picsOn() || tab !== TAB || !cat) return;
    var c = current();
    if (!c) return;
    var items = worn(c.preset, team);
    var need = [];
    cat.order.forEach(function (o) {
      var it = items[o.key];
      if (!o.paint || !it) return;
      var nm = it.name || nameOf(o.list, it.id);
      var k = paintKey(o.key, nm);
      if (!(k in paintCache) && !need.some(function (w) { return w.key === k; })) need.push({ key: k, slot: o.key, name: nm });
    });
    if (!need.length) return;
    paintAsking = true;
    var res = null;
    try { res = await hubPlus.call(ID, "paints", { items: need }); } catch (e) { res = null; }
    paintAsking = false;
    var got = (res && res.ok && res.result && res.result.paints) || {};
    var changed = false;
    need.forEach(function (w) {
      var v = got[w.key];
      paintCache[w.key] = v && typeof v.paintable === "boolean" ? { paintable: v.paintable, missing: v.missing || [] } : false;
      if (paintCache[w.key]) changed = true;
    });
    if (changed && tab === TAB) render();
    askPaints();
  }

  // ---- item pictures (RL Garage, through main.js) ----
  var picCache = {};   // key -> data URL | false (none) ; missing = not asked yet
  var picAsking = false;
  function picsOn() { var c = cpData(); return !!(c && c.pictures); }
  function picKey(slot, name, paint) { return slot + "|" + name + "|" + (paint || 0) + ((slot === "decal" || slot === "body") ? "|" + ownBody() : ""); }
  function wanted() {
    var c = current();
    if (!c || !cat) return [];
    var out = [];
    if (ownBody()) out.push({ slot: "body", name: nameOf("body", ownBody()), paint: 0 });
    var items = worn(c.preset, team);
    cat.order.forEach(function (o) {
      var it = items[o.key];
      if (it) out.push({ slot: o.key, name: it.name || nameOf(o.list, it.id), paint: shownPaint(o, it) });
    });
    out.forEach(function (w) { w.key = picKey(w.slot, w.name, w.paint); });
    return out;
  }
  function picHtml(key) {
    var v = picCache[key];
    if (v) return '<img src="' + v + '" alt="">';
    if (v === false) return '<span class="cp-nopic">' + esc(tl("No picture")) + "</span>";
    return '<span class="cp-nopic cp-loading">' + esc(tl("Loading...")) + "</span>";
  }
  async function askPictures() {
    if (picAsking || !picsOn() || tab !== TAB) return;
    var need = wanted().filter(function (w) { return !(w.key in picCache); });
    if (!need.length) return;
    picAsking = true;
    var res = null;
    try { res = await hubPlus.call(ID, "pictures", { items: need }); } catch (e) { res = null; }
    picAsking = false;
    var pics = (res && res.ok && res.result && res.result.pics) || {};
    need.forEach(function (w) { picCache[w.key] = pics[w.key] || false; });
    // Fill the tiles in place (no full redraw), then ask for anything still missing (another preset shown meanwhile).
    need.forEach(function (w) {
      var el = document.querySelector('[data-cp-pic="' + (window.CSS && CSS.escape ? CSS.escape(w.key) : w.key) + '"]');
      if (el) el.innerHTML = picHtml(w.key);
    });
    askPictures();
  }
  function tileHtml2(label, name, key, paint) {
    return '<div class="cp-tile"><div class="cp-pic" data-cp-pic="' + esc(key) + '">' + picHtml(key) + "</div>" +
      '<div class="cp-tk">' + esc(label) + '</div><div class="cp-tv">' + esc(name) + "</div>" +
      (paint ? '<div class="cp-tp">' + swatch(paint) + "</div>" : "") + "</div>";
  }


  function previewHtml(d, p) {
    var body = ownBody();
    var sheet;
    if (picsOn()) {
      var tiles = [];
      tiles.push(body ? tileHtml2(tl("Body"), nameOf("body", body), picKey("body", nameOf("body", body), 0), 0)
        : '<div class="cp-tile"><div class="cp-pic"><span class="cp-nopic">?</span></div><div class="cp-tk">' + esc(tl("Body")) + '</div><div class="cp-tv">' + esc(tl("Your garage car")) + "</div></div>");
      var own = [];
      cat.order.forEach(function (o) {
        var it = worn(p, team)[o.key];
        if (!it) { own.push(tl(SLOT_NAME[o.key] || o.key)); return; }
        var nm = it.name || nameOf(o.list, it.id);
        var pt = shownPaint(o, it);
        tiles.push(tileHtml2(tl(SLOT_NAME[o.key] || o.key), nm, picKey(o.key, nm, pt), pt));
      });
      if (p.colors) {
        tiles.push('<div class="cp-tile"><div class="cp-pic cp-colors">' + teamRows(team).map(function (r) {
          return '<span class="cp-colorband" style="background:' + rgb(colorOf(p, r.key)) + '">' + (colorOf(p, r.key) ? "" : esc(tl("Your own"))) + "</span>";
        }).join("") + '</div><div class="cp-tk">' + esc(tl("Colours")) + '</div><div class="cp-tv">' + esc(tl("Primary / Accent")) + "</div></div>");
      }
      sheet = '<div class="cp-tiles">' + tiles.join("") + "</div>" +
        (own.length ? '<div class="cp-ownlist">' + esc(tl("Your own")) + ": " + esc(own.join(", ")) + "</div>" : "") +
        '<div class="cp-credit">' + esc(tl("Item pictures: RL Garage (rocket-league.com). Painted pictures when RL Garage has them.")) + "</div>";
    } else {
      sheet = '<div class="cp-line"><span class="cp-k">' + esc(tl("Body")) + '</span><span class="cp-v">' + esc(body ? nameOf("body", body) : tl("Your garage car")) + "</span></div>" +
        cat.order.map(function (o) {
          var it = worn(p, team)[o.key];
          return '<div class="cp-line' + (it ? "" : " cp-own") + '"><span class="cp-k">' + esc(tl(SLOT_NAME[o.key] || o.key)) + "</span>" +
            '<span class="cp-v">' + (it ? esc(it.name || nameOf(o.list, it.id)) + (shownPaint(o, it) ? " " + swatch(shownPaint(o, it)) : "") : esc(tl("Your own"))) + "</span></div>";
        }).join("") +
        '<div class="cp-line' + (p.colors ? "" : " cp-own") + '"><span class="cp-k">' + esc(tl("Colours")) + '</span><span class="cp-v">' +
        (p.colors ? teamRows(team).map(function (r) { return chip(colorOf(p, r.key), tl(r.label)); }).join("") : esc(tl("Your own"))) + "</span></div>";
    }
    return '<div class="cp-preview">' +
      '<div class="cp-sheet"><div class="cp-sheet-head"><div class="cp-sheet-title">' + esc(p.name) + (c_equipped(d, p) && (!inKO() || d.on) ? ' <span class="cp-equipped">&#9733; ' + esc(inKO() ? tl("Worn in Kick Off") : tl("Equipped")) + "</span>" : "") +
        ' <span class="cp-team-badge cp-team-' + team + '">' + esc(tl(team === "blue" ? "Blue team" : "Orange team")) + "</span></div>" +
      '<label class="cp-check cp-small"><input type="checkbox" data-cp-pics' + (picsOn() ? " checked" : "") + "> " + esc(tl("Item pictures")) + "</label></div>" +
      sheet + "</div></div>";
  }
  function c_equipped(d, p) { return d.presets[d.active] === p; }

  // ---- pro looks (RLCareerProPresets by Matiyo, read from the Pro presets addon) ----
  var pro = null;        // { q, list, inCareer, missing, loading, pick: { key, name, looks }, pickLoading }
  var proTimer = null;
  async function proSearch() {
    if (!pro) return;
    var q = pro.q;
    pro.loading = true;
    var res = null;
    try { res = await hubPlus.call(ID, "pros", { q: q }); } catch (e) { res = null; }
    if (!pro || pro.q !== q) return;
    pro.loading = false;
    var r = res && res.ok ? res.result : null;
    pro.list = r ? r.list : [];
    pro.matiyo = !!(r && r.matiyo);
    pro.inCareer = !!(r && r.inCareer);
    var box = document.getElementById("cp-pro-list");
    if (box) box.innerHTML = proListHtml(); else render();
  }
  async function proOpen(key) {
    pro.pick = null;
    pro.pickLoading = key;
    render();
    var res = null;
    try { res = await hubPlus.call(ID, "pro", { key: key }); } catch (e) { res = null; }
    if (!pro || pro.pickLoading !== key) return;
    pro.pickLoading = null;
    pro.pick = res && res.ok ? { key: key, name: res.result.name, looks: res.result.looks } : null;
    if (!pro.pick) showToast(tl("Could not load the item list."), "error");
    render();
  }
  function proListHtml() {
    if (!pro || pro.loading && !pro.list) return '<div class="locker-more">' + esc(tl("Loading...")) + "</div>";
    if (!pro.list.length) return '<div class="locker-more">' + esc(pro.inCareer ? tl("No pro of this career has looks. Search any pro by name.") : tl("Nothing matches.")) + "</div>";
    return (pro.inCareer ? '<div class="locker-hint">' + esc(tl("Pros in this career. Search any pro by name.")) + "</div>" : "") +
      '<div class="cp-pro-names">' + pro.list.map(function (p) {
        return '<button type="button" class="locker-item' + (pro.pick && pro.pick.key === p.key ? " on" : "") + '" data-action="cp-pro" data-key="' + esc(p.key) + '">' +
          esc(p.name) + ' <span class="cp-pro-n">' + p.looks + "</span>" +
          (p.replays ? "" : ' <span class="cp-pro-tag" title="' + esc(tl("Only RLCS car designs: no colours.")) + '">' + esc(tl("designs only")) + "</span>") + "</button>";
      }).join("") + "</div>";
  }
  function proLooksHtml() {
    if (!pro) return "";
    if (pro.pickLoading) return '<div class="locker-more">' + esc(tl("Loading...")) + "</div>";
    if (!pro.pick) return "";
    var bodyNow = ownBody() ? nameOf("body", ownBody()) : "";
    var full = data().presets.length >= cat.maxPresets;
    return '<div class="cp-pro-head"><b>' + esc(pro.pick.name) + "</b> " + esc(tl("{n} looks, most used first", { n: pro.pick.looks.length })) + "</div>" +
      '<div class="cp-pro-looks">' + pro.pick.looks.map(function (l) {
        var names = cat.order.filter(function (o) { return l.items[o.key]; }).map(function (o) {
          var it = l.items[o.key];
          return '<div class="cp-line"><span class="cp-k">' + esc(tl(SLOT_NAME[o.key] || o.key)) + '</span><span class="cp-v">' + esc(it.name) + (o.paint ? " " + swatch(it.paint) : "") + "</span></div>";
        }).join("");
        if (l.colors) names += '<div class="cp-line"><span class="cp-k">' + esc(tl("Colours")) + '</span><span class="cp-v">' +
          teamRows("blue").map(function (r) { return chip(colorOf(l, r.key), tl("Blue team") + ": " + tl(r.label)); }).join("") + " / " +
          teamRows("orange").map(function (r) { return chip(colorOf(l, r.key), tl("Orange team") + ": " + tl(r.label)); }).join("") + "</span></div>";
        if (!l.colors) names += '<div class="cp-line cp-own"><span class="cp-k">' + esc(tl("Colours")) + '</span><span class="cp-v">' +
          esc(tl("No colours in this look: yours are kept")) + "</span></div>";
        if (l.orange) names += '<div class="cp-line"><span class="cp-k">' + esc(tl("Orange team")) + '</span><span class="cp-v">' +
          esc(Object.keys(l.orange).map(function (k) { return tl(SLOT_NAME[k] || k) + ": " + (l.orange[k].id ? l.orange[k].name : tl("Your own")); }).join(", ")) + "</span></div>";
        var other = l.body && bodyNow && l.body !== bodyNow && l.items.decal;
        return '<div class="cp-pro-look"><div class="cp-pro-title">' + esc(l.look || l.body) + "</div>" +
          '<div class="cp-note2">' + esc(tl("Body: {body}", { body: l.body || "?" })) +
          " &middot; " + esc(l.source === "replays" ? tl("seen in {n} replays", { n: l.replays }) : tl("RLCS car design")) + (l.posted ? " &middot; " + esc(l.posted) : "") + "</div>" +
          names +
          (other ? '<div class="cp-warn">' + esc(tl("Made for the {body}: its decal only shows on that car.", { body: l.body })) + "</div>" : "") +
          '<button type="button" class="btn sm" data-action="cp-pro-add" data-key="' + esc(pro.pick.key) + '" data-id="' + esc(l.id) + '"' + (full ? " disabled" : "") + ">" +
          esc(full ? tl("You have the most presets already.") : tl("Add as a preset")) + "</button></div>";
      }).join("") + "</div>";
  }
  function proPanelHtml() {
    if (!pro) return "";
    return '<div class="locker-pick cp-pro"><div class="locker-pick-head"><b>' + esc(tl("Pro presets")) + "</b>" +
      '<input type="text" class="sf-text locker-q" id="cp-proq" value="' + esc(pro.q) + '" placeholder="' + esc(tl("Find a pro")) + '" autocomplete="off" spellcheck="false">' +
      '<button type="button" class="btn ghost sm" data-action="cp-pro-close">' + esc(tl("Done")) + "</button></div>" +
      '<div id="cp-pro-list">' + proListHtml() + "</div>" + proLooksHtml() +
      '<div class="cp-credit">' + esc(tl("Pro looks: RLCareerProPresets by Matiyo (MIT license), read from replays, and the game's own RLCS car designs.")) +
      (pro.matiyo ? "" : " " + esc(tl("Install Matiyo's Pro presets addon for more looks, read from replays."))) + "</div></div>";
  }

  // ---- the tab ----
  function presetsHtml() {
    var d = data();
    if (!d) return fifaPanelHtml({ title: esc(tl("Presets")), body: '<div class="panel-note">' + esc(tl("Could not load the item list.")) + "</div>" });
    if (!cat) {
      if (!catError) loadCat();
      return fifaPanelHtml({ title: esc(tl("Presets")), body: '<div class="panel-note">' + esc(catError ? tl("Could not load the item list.") : tl("Loading every item...")) + "</div>" });
    }
    var c = current();
    var p = c.preset;
    var equipped = c.index === d.active;

    var tabs = d.presets.map(function (x, i) {
      return '<button class="ptab' + (i === c.index ? " active" : "") + '" data-action="cp-show" data-i="' + i + '">' +
        (i === d.active ? "&#9733; " : "") + esc(x.name) + "</button>";
    }).join("") + (d.presets.length < cat.maxPresets ? '<button class="ptab" data-action="cp-new" title="' + esc(tl("A new preset")) + '">+</button>' : "") +
      '<button class="ptab cp-pro-tab' + (pro ? " active" : "") + '" data-action="cp-pro-open"><span class="cp-pro-star">&#9733;</span> ' + esc(tl("From a pro")) + "</button>";

    var items = worn(p, team);
    var rows = cat.order.map(function (o) {
      var it = items[o.key];
      var only = orangeOnly(p, o.key);
      var rule = it && o.paint ? paintRule(o.key, it.name || nameOf(o.list, it.id)) : null;
      var paint = !(o.paint && it) ? ""
        : rule && rule.paintable === false ? '<span class="cp-nopaint">' + esc(tl("Can't be painted")) + "</span>"
        : '<select class="sf-select locker-paint" data-cp-paint="' + o.key + '">' + PAINTS.map(function (n, i) {
          if (rule && i > 0 && rule.missing.indexOf(i) >= 0 && (it.paint || 0) !== i) return "";   // doesn't come in it
          return '<option value="' + i + '"' + ((it.paint || 0) === i ? " selected" : "") + ">" + esc(tl(n)) + "</option>";
        }).join("") + "</select>";
      return '<tr class="' + (pick === o.key ? "on" : "") + '"><td class="l locker-slot">' + esc(tl(SLOT_NAME[o.key] || o.key)) + "</td>" +
        '<td class="l">' + (it ? "<b>" + esc(it.name || nameOf(o.list, it.id)) + "</b>" : '<span class="locker-own">' + esc(tl("Your own")) + "</span>") +
        (only ? ' <span class="cp-only">' + esc(tl("orange only")) + "</span>" : "") + "</td>" +
        '<td class="l">' + paint + "</td>" +
        '<td class="r locker-btns"><button type="button" class="btn ghost sm" data-action="cp-open" data-slot="' + o.key + '">' + esc(tl("Change")) + "</button>" +
        (it ? '<button type="button" class="btn ghost sm" data-action="cp-clear" data-slot="' + o.key + '">' + esc(tl("Clear")) + "</button>" : "") +
        (only ? '<button type="button" class="btn ghost sm" data-action="cp-same" data-slot="' + o.key + '">' + esc(tl("Same as blue")) + "</button>" : "") +
        "</td></tr>";
    }).join("");

    var picked = Object.keys(items).length;
    var diffs = p.orange ? Object.keys(p.orange).length : 0;
    var teamTabs = '<div class="ptabs cp-team-tabs">' + ["blue", "orange"].map(function (t) {
      return '<button class="ptab cp-team-' + t + (team === t ? " active" : "") + '" data-action="cp-team" data-team="' + t + '">' +
        esc(tl(t === "blue" ? "Blue team" : "Orange team")) + (t === "orange" && diffs ? ' <span class="cp-only">' + diffs + "</span>" : "") + "</button>";
    }).join("") + '<span class="cp-team-hint">' + esc(team === "blue"
      ? tl("Also worn on the orange team, except what you change there.")
      : tl("What you wear on the orange team. Changes here are for the orange team only.")) + "</span></div>";
    var head = '<div class="locker-name">' +
      '<input type="text" class="sf-text" id="cp-name" maxlength="32" value="' + esc(p.name) + '" aria-label="' + esc(tl("Preset name")) + '">' +
      (equipped && (!inKO() || d.on)
        ? '<span class="cp-equipped">&#9733; ' + esc(inKO() ? tl("Worn in Kick Off") : tl("Equipped")) + "</span>"
        : '<button type="button" class="btn sm" data-action="cp-equip">' + esc(inKO() ? tl("Wear it in Kick Off") : tl("Equip this preset")) + "</button>") +
      '<button type="button" class="btn ghost sm" data-action="cp-copy">' + esc(tl("Duplicate")) + "</button>" +
      (d.presets.length > 1 ? '<button type="button" class="btn sm cp-delete" data-action="cp-del">' + esc(tl("Delete this preset")) + "</button>" : "") +
      "</div>";

    var options = inKO() ? "" : '<div class="cp-options">' +
      '<label class="cp-check"><input type="checkbox" data-cp-opt="on"' + (d.on ? " checked" : "") + "> " + esc(tl("Use my equipped preset in career matches")) + "</label>" +
      '<label class="cp-check"><input type="checkbox" data-cp-opt="clubKit"' + (d.clubKit ? " checked" : "") + "> " + esc(tl("Wear my club's colours and decal")) + "</label>" +
      "</div>";

    return fifaPanelHtml({
      title: esc(tl("Presets")),
      subtitle: statLineHtml([
        inKO() && !d.on ? { v: esc(tl("Your garage look")), k: tl("In Kick Off") } : { v: esc(d.presets[d.active].name), k: inKO() ? tl("Worn in Kick Off") : tl("Equipped") },
        { v: picked + "/" + cat.order.length, k: tl("Slots picked") },
        { v: d.on ? esc(tl("On")) : esc(tl("Off")), k: inKO() ? tl("In Kick Off") : tl("In career matches"), tone: d.on ? "" : "warn" }
      ]),
      body: '<div class="ptabs locker-tabs">' + tabs + "</div>" + proPanelHtml() + previewHtml(d, p) + head + options + pickerHtml() +
        '<div class="locker-hint locker-body">' + esc(ownBody()
          ? (inKO() ? tl("Body: {body}, the car in your Rocket League garage. Kick Off keeps that body, so change it in the garage.", { body: nameOf("body", ownBody()) })
            : tl("Body: {body}, the car in your Rocket League garage. Career matches keep that body, so change it in the garage.", { body: nameOf("body", ownBody()) }))
          : (inKO() ? tl("Body: the car in your Rocket League garage. Kick Off keeps that body, so change it in the garage.")
            : tl("Body: the car in your Rocket League garage. Career matches keep that body, so change it in the garage."))) + "</div>" +
        teamTabs + '<table class="std locker-table"><tbody>' + rows + colorRowsHtml(p) + "</tbody></table>" +
        '<div class="panel-note">' + esc(inKO()
          ? tl("Only you see it, and only in Kick Off games you play (not the ones you watch): the game's plugin puts the preset on with BakkesMod's item mod for each game and gives you your own car back after. A slot left on Your own keeps what you already drive.")
          : d.on
          ? tl("Only you see it, and only in career matches: the game's plugin puts your equipped preset on with BakkesMod's item mod for each game and gives you your own car back after. A slot left on Your own keeps what you already drive.")
          : tl("Off: career matches leave your car as it is.")) + "</div>"
    });
  }

  var css = document.createElement("style");
  css.textContent =
    ".cp-scroll{height:100%;overflow-y:auto;overscroll-behavior:contain;scrollbar-gutter:stable;padding-right:4px}" +
    // Fixed colours: the Delete button stays red and "From a pro" stays gold whatever theme or menu colours are on.
    ".btn.cp-delete,.btn.cp-delete:not(.primary):not(.ghost){background:#c62733!important;border-color:#c62733!important;color:#fff!important;box-shadow:none!important}" +
    ".btn.cp-delete:hover,.btn.cp-delete:not(.primary):not(.ghost):hover{background:#a81f2a!important;border-color:#a81f2a!important;color:#fff!important}" +
    ".cp-equipped{font-weight:600;padding:4px 8px;white-space:nowrap}" +
    ".cp-options{display:flex;flex-wrap:wrap;gap:6px 18px;margin:8px 0}" +
    ".cp-check{display:flex;align-items:center;gap:6px;cursor:pointer}" +
    ".cp-sheet{border-radius:10px;background:rgba(255,255,255,.04);padding:10px 12px}" +
    ".cp-sheet-title{font-weight:700;font-size:1.05em;margin-bottom:6px}" +
    ".cp-line{display:flex;justify-content:space-between;gap:10px;padding:3px 0;border-bottom:1px solid rgba(255,255,255,.06)}" +
    ".cp-line:last-child{border-bottom:0}" +
    ".cp-k{opacity:.65;white-space:nowrap}" +
    ".cp-v{text-align:right;font-weight:600;display:flex;align-items:center;justify-content:flex-end;gap:5px;flex-wrap:wrap}" +
    ".cp-own .cp-v{font-weight:400;opacity:.5}" +
    ".cp-swatch{display:inline-block;width:11px;height:11px;border-radius:50%;border:1px solid rgba(255,255,255,.35)}" +
    ".cp-paintname{font-weight:400;font-size:.85em;opacity:.75}" +
      ".cp-nopaint{font-size:.85em;opacity:.65;font-style:italic}" +
      ".cp-series{display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap;margin:10px 0 12px;font-weight:600}" +
      ".cp-series label{display:inline-flex;align-items:center;gap:10px;margin:0}" +
      ".cp-series select{min-width:180px;width:auto}" +
      ".cp-series-note{font-size:.85em;font-weight:400;opacity:.7}" +
    ".cp-sheet-head{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}" +
    ".cp-sheet-head .cp-sheet-title{margin:0}" +
    ".cp-small{font-size:.8em;opacity:.8}" +
    ".cp-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px}" +
    ".cp-tile{background:rgba(0,0,0,.18);border-radius:8px;padding:6px;text-align:center;min-width:0}" +
    ".cp-pic{aspect-ratio:1/1;display:flex;align-items:center;justify-content:center;border-radius:6px;background:rgba(255,255,255,.04);overflow:hidden}" +
    ".cp-pic img{width:100%;height:100%;object-fit:contain}" +
    ".cp-nopic{font-size:.75em;opacity:.45;padding:4px}" +
    ".cp-loading{animation:cpPulse 1.2s ease-in-out infinite}" +
    "@keyframes cpPulse{50%{opacity:.15}}" +
    ".cp-tk{font-size:.72em;opacity:.6;margin-top:5px;text-transform:uppercase;letter-spacing:.03em}" +
    ".cp-tv{font-weight:600;font-size:.85em;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
    ".cp-tp{display:flex;justify-content:center;align-items:center;gap:4px;margin-top:2px}" +
    ".cp-ownlist{font-size:.8em;opacity:.55;margin-top:8px}" +
    ".ptab.cp-pro-tab{margin-left:auto;background:linear-gradient(180deg,#f7d774,#d4a017)!important;border-color:#b8860b!important;color:#1a1300!important;font-weight:700;opacity:1!important}" +
    ".ptab.cp-pro-tab:hover{background:linear-gradient(180deg,#ffe28a,#e0ad1f)!important;border-color:#c8960f!important;color:#000!important}" +
    ".ptab.cp-pro-tab.active{background:linear-gradient(180deg,#e0b43a,#b8860b)!important;border-color:#8a6508!important;color:#000!important;box-shadow:0 0 0 2px rgba(247,215,116,.35)!important}" +
    ".cp-pro-star{color:#000!important}" +
    ".cp-pro{margin:10px 0}" +
    ".cp-pro-names{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;max-height:150px;overflow:auto}" +
    ".cp-pro-names .locker-item{width:auto}" +
    ".cp-pro-tag{font-size:.7em;opacity:.65;border:1px solid rgba(255,255,255,.3);border-radius:999px;padding:0 5px;margin-left:4px}" +
    ".cp-pro-n{opacity:.5;font-size:.8em;margin-left:4px}" +
    ".cp-pro-head{margin:12px 0 6px}" +
    ".cp-pro-looks{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}" +
    ".cp-pro-look{background:rgba(0,0,0,.18);border-radius:8px;padding:10px;display:flex;flex-direction:column;gap:2px}" +
    ".cp-pro-look .btn{margin-top:8px;align-self:flex-start}" +
    ".cp-pro-title{font-weight:700}" +
    ".cp-note2{font-size:.78em;opacity:.6;margin-bottom:4px}" +
    ".cp-warn{font-size:.78em;color:var(--red,#ff8f98);margin-top:4px}" +
    ".cp-chip{display:inline-block;width:16px;height:16px;border-radius:4px;border:1px solid rgba(255,255,255,.35);vertical-align:middle;margin-right:3px}" +
    ".cp-chip-own{background:repeating-linear-gradient(45deg,rgba(255,255,255,.15) 0 3px,transparent 3px 6px)!important}" +
    ".cp-grid-row td{padding-top:0}" +
    ".cp-grid{display:grid;gap:3px;max-width:520px;margin:4px 0 8px}" +
    ".cp-sw{aspect-ratio:1/1;border:2px solid transparent;border-radius:4px;cursor:pointer;padding:0;min-width:0}" +
    ".cp-sw:hover{border-color:rgba(255,255,255,.6)}" +
    ".cp-sw.on{border-color:#fff;box-shadow:0 0 0 2px rgba(0,0,0,.6) inset}" +
    ".cp-colors{flex-direction:column;align-items:stretch;justify-content:stretch;gap:3px;padding:6px}" +
    ".cp-colorband{flex:1;border-radius:4px;font-size:.65em;display:flex;align-items:center;justify-content:center;opacity:.9}" +
    ".cp-team-tabs{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin:12px 0 6px}" +
    ".cp-team-hint{font-size:.8em;opacity:.6;margin-left:6px}" +
    ".ptab.cp-team-blue.active{background:#2a6fd6;border-color:#2a6fd6;color:#fff}" +
    ".ptab.cp-team-orange.active{background:#e8731c;border-color:#e8731c;color:#fff}" +
    ".cp-team-badge{font-size:.7em;font-weight:600;padding:2px 7px;border-radius:999px;color:#fff;vertical-align:middle}" +
    ".cp-team-badge.cp-team-blue{background:#2a6fd6}.cp-team-badge.cp-team-orange{background:#e8731c}" +
    ".cp-only{font-size:.72em;font-weight:600;padding:1px 6px;border-radius:999px;background:#e8731c;color:#fff;vertical-align:middle}" +
    ".cp-credit{font-size:.72em;opacity:.45;margin-top:6px}" +
    ".cp-ko-wrap{width:min(92vw,1500px);display:flex;flex-direction:column;max-height:calc(100vh - 110px)}" +
    ".cp-ko-box{flex:1;min-height:0;max-height:calc(100vh - 170px);color:var(--text)}" +
    ".cp-ko-use{background:var(--panel-2);color:var(--text);border-radius:10px;padding:12px 14px;margin-bottom:10px}" +
    ".cp-ko-k{font-weight:800;text-transform:uppercase;letter-spacing:.05em;margin-bottom:8px}" +
    ".cp-ko-chips{display:flex;flex-wrap:wrap;gap:8px}" +
    ".cp-ko-chip{border:2px solid transparent;border-radius:999px;padding:7px 16px;font:inherit;font-weight:700;cursor:pointer;" +
      "background:var(--raise,rgba(127,127,127,.15));color:var(--raise-ink,inherit)}" +
    ".cp-ko-chip:hover{border-color:var(--accent)}" +
    ".cp-ko-chip.on{background:var(--accent);color:var(--accent-ink,#fff);border-color:var(--accent)}" +
    ".cp-ko-src{margin-top:10px;font-size:.85em;opacity:.8;display:flex;align-items:center;gap:10px;flex-wrap:wrap}" +

    "";
  document.head.appendChild(css);

  // ---- add the tab (before Setup) ----
  var origTopbar = topbarHtml;
  topbarHtml = function () {
    var html = origTopbar.apply(this, arguments);
    if (!career() || html.indexOf('data-tab="' + TAB + '"') >= 0) return html;
    var btn = '<button class="' + (tab === TAB ? "active" : "") + '" data-action="tab" data-tab="' + TAB + '">' + esc(tl("Presets")) + "</button>";
    var at = html.search(/<button class="[^"]*" data-action="tab" data-tab="setup">/);
    return at < 0 ? html : html.slice(0, at) + btn + html.slice(at);
  };
  // The game's content area does not scroll (its screens fit the window), so this tab scrolls in its own box.
  // tabInnerHtml runs before the page is redrawn: keep where the box was, and put it back after (placeCar3d below).
  var keepScroll = 0;
  var origInner = tabInnerHtml;
  tabInnerHtml = function () {
    if (tab === TAB && career()) {
      var box = document.querySelector && document.querySelector(".cp-scroll");
      keepScroll = box ? box.scrollTop : 0;
      try { return '<div class="cp-scroll">' + presetsHtml() + "</div>"; } catch (e) { console.error("[car-presets]", e); }
    }
    return origInner.apply(this, arguments);
  };
  function restoreScroll() {
    var box = document.querySelector && document.querySelector(".cp-scroll");
    if (box && keepScroll) box.scrollTop = keepScroll;
  }

  // The game calls placeCar3d() at the end of each render: on our tab, put the scroll back and load pictures.
  if (typeof placeCar3d === "function") {
    var origPlace = placeCar3d;
    placeCar3d = function () {
      if (showing()) {
        restoreScroll();
        setTimeout(askPictures, 0);
        setTimeout(askPaints, 0);
      }
      return origPlace.apply(this, arguments);
    };
  }

  // ---- follow the car in your garage ----
  // The hub learns your car when a game loads. While this tab is open, ask every few seconds and redraw
  // as soon as it changes (not while you are typing in a box, so nothing you type is lost).
  var bodyAsking = false, bodyWaiting = 0;
  function typing() {
    var a = document.activeElement;
    return !!(a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.tagName === "SELECT"));
  }
  async function checkBody() {
    if (bodyAsking || busy || !showing() || !cpData()) return;
    if (document.hidden) return;
    if (bodyWaiting && typing()) return;
    var now = bodyWaiting;
    if (!now) {
      bodyAsking = true;
      var res = null;
      try { res = await hubPlus.call(ID, "body"); } catch (e) { res = null; }
      bodyAsking = false;
      if (!res || !res.ok || !res.result) return;
      now = Number(res.result.body) || 0;
      if (now === ownBody()) return;
    }
    if (typing()) { bodyWaiting = now; return; }
    bodyWaiting = 0;
    if (!showing() || !cpData()) return;
    cpData().ownBody = now;
    render();
  }
  setInterval(checkBody, 3000);

  // ---- clicks ----
  document.addEventListener("click", function (ev) {
    var el = ev.target.closest && ev.target.closest("[data-action]");
    if (!el || !on()) return;
    var a = el.dataset.action;
    if (a === "cp-ko-open") { ev.preventDefault(); ev.stopPropagation(); koOpen(); return; }
    if (a === "cp-ko-reset") { ev.preventDefault(); ev.stopPropagation(); koReset(); return; }
    if (a.indexOf("cp-") !== 0 || !data()) return;
    ev.preventDefault();
    ev.stopPropagation();
    var c = current();
    var i = c.index;

    if (a === "cp-pro-open") {
      if (pro) { pro = null; render(); return; }
      pro = { q: "", list: null, loading: true, pick: null };
      render();
      proSearch();
      setTimeout(function () { var q = document.getElementById("cp-proq"); if (q) q.focus(); }, 0);
      return;
    }
    if (a === "cp-pro-close") { pro = null; render(); return; }
    if (a === "cp-pro") { if (pro) proOpen(el.dataset.key); return; }
    if (a === "cp-pro-add") {
      if (busy) return;
      busy = true;
      hubPlus.call(ID, "addPro", { key: el.dataset.key, id: el.dataset.id }).then(function (res) {
        busy = false;
        if (res.ok) {
          took(res.snapshot);
          shown = res.result && res.result.index != null ? res.result.index : data().presets.length - 1;
          pro = null;
          pick = null;
          keepScroll = 0;
          render();
          showToast(tl("Added as a preset. Equip it to use it in your matches."));
        } else {
          showToast(res.error || tl("Could not save."), "error");
        }
      });
      return;
    }
    if (a === "cp-show") { shown = Number(el.dataset.i); pick = null; colorPick = null; query = ""; render(); return; }
    if (a === "cp-open") {
      pick = pick === el.dataset.slot ? null : el.dataset.slot;
      query = "";
      render();
      setTimeout(function () { var q = document.getElementById("cp-q"); if (q) q.focus(); }, 0);
      return;
    }
    if (a === "cp-close") { pick = null; query = ""; render(); return; }
    if (a === "cp-choose") {
      var key = pick;
      var id = Number(el.dataset.id);
      pick = null;
      query = "";
      save(function (d) {
        var p = d.presets[i];
        if (team === "orange") {
          var old = worn(p, "orange")[key];
          setOrange(p, key, { id: id, paint: old ? old.paint || 0 : 0 });
        } else {
          var prev = p.items[key];
          p.items[key] = { id: id, paint: prev ? prev.paint || 0 : 0 };
          setOrange(p, key, p.orange && p.orange[key]); // drop an orange change that is now the same
        }
      });
      return;
    }
    if (a === "cp-team") { team = el.dataset.team === "orange" ? "orange" : "blue"; pick = null; colorPick = null; render(); return; }
    if (a === "cp-same") { var sk = el.dataset.slot; save(function (d) { setOrange(d.presets[i], sk, null); }); return; }
    if (a === "cp-color-open") { colorPick = colorPick === el.dataset.key ? null : el.dataset.key; pick = null; render(); return; }
    if (a === "cp-color-set" || a === "cp-color-clear") {
      var ck = el.dataset.key;
      var cv = a === "cp-color-set" ? Number(el.dataset.i) : null;
      if (a === "cp-color-set") colorPick = null;
      save(function (d) {
        var c = d.presets[i].colors || {};
        if (cv == null) delete c[ck]; else c[ck] = cv;
        if (c.accentOrange != null && c.accentOrange === c.accent) delete c.accentOrange;
        d.presets[i].colors = Object.keys(c).filter(function (k) { return c[k] != null; }).length ? c : null;
      });
      return;
    }
    if (a === "cp-clear") {
      var k = el.dataset.slot;
      save(function (d) {
        var p = d.presets[i];
        if (team === "orange") setOrange(p, k, { id: 0, paint: 0 });
        else { delete p.items[k]; setOrange(p, k, p.orange && p.orange[k]); }
      });
      return;
    }
    if (a === "cp-equip") {
      if (inKO()) { save(function (d) { d.on = true; d.active = i; }, tl("Worn in Kick Off: {name}.", { name: c.preset.name })); return; }
      save(function (d) { d.active = i; }, tl("Equipped: {name}.", { name: c.preset.name }));
      return;
    }
    if (a === "cp-ko-use") {
      var ui = Number(el.dataset.i);
      if (ui < 0) { save(function (d) { d.on = false; }, tl("Kick Off: your garage look.")); return; }
      shown = ui;
      save(function (d) { d.on = true; d.active = ui; }, tl("Worn in Kick Off: {name}.", { name: data().presets[ui].name }));
      return;
    }
    if (a === "cp-new") {
      var n = data().presets.length;
      shown = n;
      save(function (d) { d.presets.push({ name: tl("Car {n}", { n: n + 1 }), items: {} }); });
      return;
    }
    if (a === "cp-copy") {
      if (data().presets.length >= cat.maxPresets) { showToast(tl("You have the most presets already."), "error"); return; }
      shown = data().presets.length;
      save(function (d) {
        var src = d.presets[i];
        d.presets.push({ name: (src.name + " 2").slice(0, 32), items: JSON.parse(JSON.stringify(src.items)),
          orange: src.orange ? JSON.parse(JSON.stringify(src.orange)) : null, colors: src.colors ? JSON.parse(JSON.stringify(src.colors)) : null });
      });
      return;
    }
    if (a === "cp-del") {
      shown = null;
      pick = null;
      save(function (d) {
        d.presets.splice(i, 1);
        if (d.active === i) d.active = 0;
        else if (d.active > i) d.active -= 1;
      });
    }
  }, true);

  // ---- paints, name and options ----
  document.addEventListener("change", function (ev) {
    var el = ev.target;
    if (!on() || !el || !el.dataset || !data()) return;
    var i = current().index;
    if (el.hasAttribute && el.hasAttribute("data-cp-pics")) {
      var onNow = !!el.checked;
      hubPlus.call(ID, "setPictures", { on: onNow }).then(function (r) { if (r.ok && r.snapshot) took(r.snapshot); render(); });
      return;
    }
    if (el.dataset.cpPaint) {
      var key = el.dataset.cpPaint;
      var v = Number(el.value) || 0;
      save(function (d) {
        var p = d.presets[i];
        if (team === "orange") {
          var cur = worn(p, "orange")[key];
          if (cur) setOrange(p, key, { id: cur.id, paint: v });
        } else if (p.items[key]) {
          p.items[key].paint = v;
          setOrange(p, key, p.orange && p.orange[key]);
        }
      });
    } else if (el.dataset.cpOpt) {
      var opt = el.dataset.cpOpt;
      var val = !!el.checked;
      save(function (d) { d[opt] = val; });
    } else if (el.id === "cp-name") {
      var name = String(el.value || "").trim().slice(0, 32);
      if (!name) { render(); return; }
      save(function (d) { d.presets[i].name = name; });
    }
  });

  // ---- search box: only the list is redrawn, so the box keeps the focus ----
  document.addEventListener("input", function (ev) {
    var el = ev.target;
    if (!on() || !el) return;
    if (el.id === "cp-proq" && pro) {
      pro.q = el.value;
      if (proTimer) clearTimeout(proTimer);
      proTimer = setTimeout(proSearch, 250);
      return;
    }
    if (el.id !== "cp-q") return;
    query = el.value;
    var box = document.getElementById("cp-results");
    if (box) box.innerHTML = resultsHtml();
  });


  // ---- Kick Off (RL Career Hub 0.2.0-beta.38): a "My car" tile in its match menu, and a screen of its own ----
  // Kick Off has no save: its presets are the ones of the last career you loaded with this addon, or Kick Off's own
  // copy once you change one here (main.js keeps them in a file). What you pick is worn only in Kick Off games you play.
  var koLoading = false;
  async function koLoad() {
    if (koLoading) return;
    koLoading = true;
    var res = null;
    try { res = await hubPlus.call(ID, "kickoff", {}); } catch (e) { res = null; }
    koLoading = false;
    if (res && res.ok && res.snapshot) took(res.snapshot);
    else showToast((res && res.error) || tl("Could not load your presets."), "error");
    if (inKO()) render();
  }
  function koOpen() {
    shown = null; pick = null; team = "blue";
    try { if (typeof koGo === "function") koGo(KO_STEP); else { preStep = KO_STEP; render(); } } catch (e) { console.error("[car-presets]", e); }
    koLoad();
  }
  async function koReset() {
    if (busy) return;
    busy = true;
    var res = null;
    try { res = await hubPlus.call(ID, "koReset", {}); } catch (e) { res = null; }
    busy = false;
    shown = null;
    if (res && res.ok) { took(res.snapshot); showToast(tl("Kick Off uses your last career's presets again.")); }
    else showToast((res && res.error) || tl("Could not save."), "error");
    render();
  }
  var CAR_ICON = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M14 60l7-17c2-5 6-8 11-8h30c5 0 9 2 12 6l9 13 6 2c3 1 5 4 5 7v6c0 2-2 4-4 4h-6a11 11 0 0 1-22 0H38a11 11 0 0 1-22 0h-3c-2 0-4-2-4-4v-6c0-3 2-6 5-7z" fill="currentColor"/>' +
    '<circle cx="27" cy="73" r="6" fill="var(--panel-2)"/><circle cx="73" cy="73" r="6" fill="var(--panel-2)"/><path d="M36 43h22v11H30z" fill="var(--panel-2)" opacity=".55"/></svg>';
  function koScreenHtml() {
    var c = cpData(), d = data();
    var info = c && c.kickoff;
    var body;
    if (!d) {
      if (!koLoading && !koCP) setTimeout(koLoad, 0);
      body = '<div class="panel-note">' + esc(tl("Loading your presets...")) + "</div>";
    } else {
      var chips = '<button type="button" class="cp-ko-chip' + (!d.on ? " on" : "") + '" data-action="cp-ko-use" data-i="-1">' + esc(tl("Your garage look")) + "</button>" +
        d.presets.map(function (p, i) {
          return '<button type="button" class="cp-ko-chip' + (d.on && d.active === i ? " on" : "") + '" data-action="cp-ko-use" data-i="' + i + '">' + esc(p.name) + "</button>";
        }).join("");
      var src = !info || (!info.own && !info.last)
        ? tl("You have no career presets yet: these are Kick Off's own.")
        : info.own
        ? tl("Kick Off's own presets: you changed them here. Your careers are not changed.")
        : info.club
        ? tl("The presets of your last career ({club}). Change one here and Kick Off gets its own copy: your careers are not changed.", { club: info.club })
        : tl("The presets of your last career. Change one here and Kick Off gets its own copy: your careers are not changed.");
      body = '<div class="cp-ko-use"><div class="cp-ko-k">' + esc(tl("The car you drive in Kick Off")) + '</div><div class="cp-ko-chips">' + chips + "</div>" +
        '<div class="cp-ko-src">' + esc(src) + (info && info.own && info.last
          ? ' <button type="button" class="btn ghost sm" data-action="cp-ko-reset">' + esc(tl("Use my last career's presets again")) + "</button>" : "") + "</div></div>" +
        presetsHtml();
    }
    var crumb = typeof koCrumb === "function" ? koCrumb(esc(tl("My car")))
      : '<div class="pm-crumb"><span class="pm-crumb-a">' + esc(tl("Kick Off")) + "</span></div>";
    var back = typeof preBackHtml === "function" ? preBackHtml("ko-menu") : "";
    return '<div class="pm ko cp-ko"><div class="ko-wrap cp-ko-wrap">' + crumb + '<div class="cp-scroll cp-ko-box">' + body + "</div></div>" +
      '<div class="pre-keys">' + back + "</div></div>";
  }
  try {
    if (typeof KO_STEPS !== "undefined" && Array.isArray(KO_STEPS) && KO_STEPS.indexOf(KO_STEP) < 0) KO_STEPS.push(KO_STEP);
  } catch (e) { /* the game has no Kick Off */ }
  if (typeof koHtml === "function") {
    var origKoHtml = koHtml;
    koHtml = function () {
      if (preStep === KO_STEP && !career()) {
        try {
          if (typeof koInit === "function") koInit();
          var box = document.querySelector && document.querySelector(".cp-ko-box");
          keepScroll = box ? box.scrollTop : 0;
          return koScreenHtml() + (typeof koOverlayHtml === "function" ? koOverlayHtml() : "");
        } catch (e) { console.error("[car-presets]", e); }
      }
      return origKoHtml.apply(this, arguments);
    };
  }
  if (typeof koMenuHtml === "function" && typeof mpTileHtml === "function") {
    var origKoMenu = koMenuHtml;
    koMenuHtml = function () {
      var html = origKoMenu.apply(this, arguments);
      try {
        if (html.indexOf('data-action="cp-ko-open"') >= 0) return html;
        var tile = mpTileHtml({ label: tl("My car"), icon: CAR_ICON, action: "cp-ko-open" });
        var at = html.indexOf('<button class="mp-tile" data-action="ko-teams"');
        return at < 0 ? html : html.slice(0, at) + tile + html.slice(at);
      } catch (e) { console.error("[car-presets]", e); return html; }
    };
  }
  if (typeof koAfterRender === "function") {
    var origKoAfter = koAfterRender;
    koAfterRender = function () {
      var out = origKoAfter.apply(this, arguments);
      if (inKO()) {
        restoreScroll();
        var box = document.querySelector(".cp-ko-box");
        if (box && keepScroll) box.scrollTop = keepScroll;
        setTimeout(askPictures, 0);
        setTimeout(askPaints, 0);
      }
      return out;
    };
  }
  // Esc on this screen: back to Kick Off's match menu (not while a box or list is open).
  document.addEventListener("keydown", function (ev) {
    if (ev.key !== "Escape" || !inKO() || !on()) return;
    if (pick || colorPick || pro) { pick = null; colorPick = null; pro = null; ev.preventDefault(); ev.stopImmediatePropagation(); render(); return; }
    if (typing()) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    if (typeof koGo === "function") koGo("ko-menu"); else { preStep = "ko-menu"; render(); }
  }, true);

  // ---- switching preset during a series: a picker on the match screen ----
  // The hub's tabs are closed while a series is played; the car is put on again before each game, so a preset
  // picked here is worn from the next game that loads.
  function seriesFixture() {
    var c = career();
    if (!c || c.pendingMatch == null) return null;
    var f = (c.fixtures || []).find(function (x) { return x.id === c.pendingMatch; });
    return f && !f.spectating ? f : null;
  }
  if (typeof matchExitHtml === "function") {
    var origMatchExit = matchExitHtml;
    matchExitHtml = function () {
      var html = origMatchExit.apply(this, arguments);
      try {
        var d = data();
        if (!on() || !d || !d.on || !d.presets || d.presets.length < 2 || !seriesFixture()) return html;
        if (html.indexOf('<div class="ml-actions">') < 0) return html;
        var pick = '<div class="cp-series"><label>' + esc(tl("Car preset")) + ' <select class="sf-select" data-cp-series="1"' + (busy ? " disabled" : "") + ">" +
          d.presets.map(function (p, i) {
            return '<option value="' + i + '"' + (i === d.active ? " selected" : "") + ">" + esc(p.name) + "</option>";
          }).join("") + "</select></label>" +
          '<span class="cp-series-note">' + esc(tl("Worn from the next game that loads.")) + "</span></div>";
        return html.replace('<div class="ml-actions">', pick + '<div class="ml-actions">');
      } catch (e) {
        console.error("[car-presets]", e);
        return html;
      }
    };
  }
  document.addEventListener("change", function (ev) {
    var el = ev.target;
    if (!el || !el.dataset || !el.dataset.cpSeries || !on() || !data()) return;
    var i = Number(el.value);
    var d = data();
    if (!(i >= 0 && i < d.presets.length) || i === d.active) return;
    var name = d.presets[i].name;
    save(function (n) { n.active = i; }, tl("{name} will be worn from the next game.", { name: name }));
  });
})();

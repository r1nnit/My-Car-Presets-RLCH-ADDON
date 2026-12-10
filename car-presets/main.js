// My Car Presets - main process part (runs once when RLC Hub Addon Manager starts).
// Your own car presets: kept in hub.data(state).locker, and the equipped one is put on your car for each
// career match by the game's own BakkesMod plugin (locker.txt + "rlcareer_locker", the same way the
// game's Locker does it; that Locker is switched off in 0.2.0-beta.35).
// Bots, pro presets and other addons are not touched. Everything replaced here only runs for saves
// that picked this addon.
// Kick Off (RL Career Hub 0.2.0-beta.38) has no save, and RLC Hub Addon Manager runs no addon there. Its presets are
// kept in a file of their own (car-presets-kickoff.json, next to the saves): the presets of the last career you loaded,
// or Kick Off's own copy once you change them there. Your careers are never changed from Kick Off.
const fs = require("fs");
const path = require("path");

module.exports = function (hub) {
  const electron = hub.electron || require("electron");
  // ---- the game's own pieces (read, never changed) ----
  function game(name) {
    try { return hub.get("main", name); } catch (e) { return undefined; }
  }
  let lockerMod;
  function locker() {
    if (lockerMod !== undefined) return lockerMod;
    lockerMod = game("locker") || null;
    if (!lockerMod) {
      try { lockerMod = hub.module(/[\\/]setup[\\/]locker\.js$/) || null; } catch (e) { lockerMod = null; }
    }
    if (!lockerMod) hub.log("the game's locker module was not found: presets can't be put on your car");
    return lockerMod;
  }

  // ---- where the presets are: the career's save, or the Kick Off file (see "Kick Off" below) ----
  const isCareer = (state) => !!state && typeof state === "object" && !state.kickoff &&
    Array.isArray(state.teams) && Array.isArray(state.players);
  let koCur = null;   // Kick Off's presets while one of its calls or one of its games uses them
  function holder(state) {
    if (isCareer(state)) return hub.data(state);
    return koCur || koHolder();   // koCur is set only for the length of a Kick Off call or game
  }

  // ---- data in the save: { on, clubKit, active, presets: [{ name, items: { slot: { id, paint } } }] } ----
  function mine(state) {
    const d = holder(state);
    const lk = locker();
    if (!lk) return d.locker || { on: true, clubKit: false, active: 0, presets: [{ name: "Car 1", items: {} }] };
    d.locker = lk.normalize(d.locker); // fills a save that never had this addon, drops unknown items
    return d.locker;
  }

  // The code the plugin puts on your car: the equipped preset, your own item mod for the slots left empty.
  // ---- colours: Rocket League's swatches (colors.json, from RLBotGUI by the RLBot Community, MIT) ----
  // A preset's colours are swatch numbers: { blue, orange } = primary colour on each team,
  // accent = accent colour on blue (and on orange unless accentOrange is set), accentOrange = accent on orange.
  // The game's preset format has no colours, so they are kept beside it: hub.data(state).colors[i] for preset i.
  let palette = null;
  function colorsTable() {
    if (!palette) {
      try { palette = JSON.parse(fs.readFileSync(path.join(hub.dir, "colors.json"), "utf8")); } catch (e) { palette = { blue: [], orange: [], secondary: [] }; }
    }
    return palette;
  }
  function cleanColors(c) {
    if (!c || typeof c !== "object") return null;
    const t = colorsTable();
    const out = {};
    const ok = (v, list) => Number.isInteger(Number(v)) && v !== null && v !== "" && Number(v) >= 0 && Number(v) < list.length;
    if (ok(c.blue, t.blue)) out.blue = Number(c.blue);
    if (ok(c.orange, t.orange)) out.orange = Number(c.orange);
    if (ok(c.accent, t.secondary)) out.accent = Number(c.accent);
    if (ok(c.accentOrange, t.secondary)) out.accentOrange = Number(c.accentOrange);
    return Object.keys(out).length ? out : null;
  }
  // Items that are different on the orange team: { slot: { id, paint } }, id 0 = "Your own" on orange.
  function cleanOrange(o) {
    const lk = locker();
    if (!o || typeof o !== "object" || !lk) return null;
    const out = {};
    for (const s of lk.SLOTS) {
      const v = o[s.key];
      if (!v) continue;
      const id = Number(v.id) || 0;
      if (id === 0) { out[s.key] = { id: 0, paint: 0 }; continue; }
      if (!lk.itemIn(s.list, id)) continue;
      out[s.key] = { id, paint: s.paint ? Math.max(0, Math.min(18, Number(v.paint) || 0)) : 0 };
    }
    return Object.keys(out).length ? out : null;
  }
  function orangeOf(state) {
    const d = holder(state);
    if (!Array.isArray(d.orange)) d.orange = [];
    return d.orange;
  }
  // The preset as worn on the orange team.
  function onOrange(data, ov) {
    if (!ov) return data;
    const copy = JSON.parse(JSON.stringify(data));
    const p = copy.presets[copy.active];
    for (const k of Object.keys(ov)) {
      if (ov[k].id) p.items[k] = { id: ov[k].id, paint: ov[k].paint || 0 };
      else delete p.items[k];
    }
    return copy;
  }
  function colorsOf(state) {
    const d = holder(state);
    if (!Array.isArray(d.colors)) d.colors = [];
    return d.colors;
  }

  // The code the plugin puts on your car: the equipped preset, your own item mod for the slots left empty,
  // its colours on each team (or the club's when wearing the club kit).
  function codeFor(state, match) {
    const lk = locker();
    if (!lk || !state || !match || match.spectating) return "";
    const data = mine(state);
    if (!data.on) return "";
    let own = null;
    try { const f = game("ownItemModCode"); own = lk.decode(typeof f === "function" ? f() : ""); } catch (e) { own = null; }
    let kit = null;
    try { const f = game("lockerKitFor"); kit = typeof f === "function" ? f(match, data) : null; } catch (e) { kit = null; }
    let body = 0;
    try { const f = game("drivenBody"); body = typeof f === "function" ? f() : 0; } catch (e) { body = 0; }
    const cols = colorsOf(state)[data.active] || null;
    const ov = orangeOf(state)[data.active] || null;
    if (typeof lk.encode !== "function" || (!cols && !ov) || (kit && !ov)) return lk.codeFor(data, own, kit, body);
    // Each team gets its own items and colours. Your own colours stay for what the preset leaves on "Your own".
    const t = colorsTable();
    const kitFor = (side) => {
      if (kit) return kit;
      if (!cols) return null;
      const ownCols = own && own[side] && own[side].colors;
      const acc = side === "orange" && cols.accentOrange != null ? cols.accentOrange : cols.accent;
      const primary = cols[side] != null ? t[side][cols[side]] : ownCols ? ownCols.primary : null;
      const secondary = acc != null ? t.secondary[acc] : ownCols ? ownCols.secondary : [229, 229, 229];
      return primary ? { decalId: 0, primary, secondary } : null;
    };
    const blue = lk.decode(lk.codeFor(data, own, kitFor("blue"), body));
    const orange = lk.decode(lk.codeFor(onOrange(data, ov), own, kitFor("orange"), body));
    const b = blue && blue.blue;
    const o = orange && (orange.orange || orange.blue);
    if (!b && !o) return "";
    // A team the preset leaves alone keeps your own item mod setup for that team.
    const empty = { items: {}, colors: null, wheelTeam: 0 };
    const ownB = (own && own.blue) || empty;
    const ownO = (own && (own.orange || own.blue)) || empty;
    if (JSON.stringify(b) === JSON.stringify(o)) return lk.encode({ blue: b });
    return lk.encode({ blue: b || ownB, orange: o || ownO });
  }

  // ---- changing presets during a series ----
  // The game refuses every hub call while a series is being played. The car is put on again before each game of a
  // series (exportLocker), so this addon's own calls are let through: a preset equipped after game 1 is worn from
  // game 2. Every other addon is still refused during a match, as before. The gate is shared with Sim the Rest
  // (1.1.4 and later): each addon adds the calls it needs to hp.__matchAllow, and only one gate is put up.
  const MATCH_CALLS = ["info", "save", "paints", "pictures", "setPictures", "pros", "pro", "addPro"];
  try {
    const safe = game("MATCH_SAFE");
    const hp = global.__hubPlus;
    if (safe && typeof safe.has === "function" && hp && typeof hp.runAction === "function") {
      hp.__matchAllow = hp.__matchAllow || new Set();
      MATCH_CALLS.forEach((a) => hp.__matchAllow.add("car-presets:" + a));
      if (!hp.__matchGate && hp.__simRestGate) {
        hub.log("Sim the Rest 1.1.3 or older holds the match lock: update it to change presets during a series");
      } else if (!hp.__matchGate) {
        // An older Sim the Rest loaded after this keeps its own calls working through this gate.
        hp.__matchAllow.add("sim-rest:finish");
        hp.__matchAllow.add("sim-rest:peek");
        const realHas = safe.has;
        safe.has = function (channel) {
          return channel === "hubplus-call" || realHas.call(this, channel);
        };
        const run = hp.runAction;
        hp.runAction = function (id, action) {
          const state = game("state");
          if (state && state.pendingMatch != null && !hp.__matchAllow.has(id + ":" + action)) {
            const locked = game("MATCH_LOCKED"), snap = game("snapshot");
            return Object.assign({ ok: false, error: typeof locked === "function" ? locked() : "A match is in progress.", locked: true },
              typeof snap === "function" ? snap() : {});
          }
          return run.apply(this, arguments);
        };
        hp.__matchGate = true;
        hp.__simRestGate = true;   // so an older Sim the Rest doesn't put a second gate over this one
      }
    } else {
      hub.log("the match lock was not found: presets can only be changed between series");
    }
  } catch (e) {
    hub.log("match lock: " + (e && e.message));
  }

  // ---- before each career game: write locker.txt (the game writes an empty one while its Locker is off) ----
  try {
    hub.replace("main", "exportLocker", (prev) => function (match) {
      const result = prev.apply(this, arguments);
      try {
        if (game("LOCKER_READY")) return result; // the game's own Locker is back on: let it work
        const state = hub.state();
        const fileOf = game("bmDataFile");
        const file = typeof fileOf === "function" ? fileOf("locker.txt") : null;
        if (!file || !state || !match) return result;
        let code = "";
        try { code = codeFor(state, match); } catch (e) { hub.log("code not made: " + e.message); code = ""; }
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, code + "\n", "utf8");
        if (code) hub.log("your preset is ready for this game");
      } catch (e) {
        hub.log("locker.txt: " + (e && e.message));
      }
      return result;
    });
  } catch (e) {
    hub.log("could not wrap exportLocker: " + (e && e.message));
  }

  // ---- just before the game loads: ask the plugin to put it on (the game skips this while its Locker is off) ----
  try {
    hub.replace("main", "lockerBeforeLoad", (prev) => async function () {
      if (game("LOCKER_READY")) return prev.apply(this, arguments);
      const state = hub.state();
      if (!state || !mine(state).on) return false;
      const send = game("rconSend");
      if (typeof send !== "function") return false;
      try {
        await send(["rcon_refresh_allowed", "rlcareer_locker"], 3000);
        return true;
      } catch (e) {
        hub.log("plugin not reached before the load: " + (e.code || e.message));
        return false;
      }
    });
  } catch (e) {
    hub.log("could not wrap lockerBeforeLoad: " + (e && e.message));
  }

  // ---- training drills (player careers) ----
  // The game only asks its plugin for the Locker car before career games. Drills are started by the hub in
  // their own way, so the equipped preset is armed here too: locker.txt is written when the drill starts, and
  // "rlcareer_locker" is sent once BakkesMod answers in the training game (again after the drill restarts the
  // course). The plugin then gives your own car settings back when the training game ends, like after a match.
  let drillsWrapped = null;
  let drillWatch = null;
  function drillTraining(state) {
    const data = mine(state);
    if (!data.on || game("LOCKER_READY")) return false;
    const fileOf = game("bmDataFile");
    const file = typeof fileOf === "function" ? fileOf("locker.txt") : null;
    if (!file) return false;
    // A home game for your club, so "Wear my club's colours and decal" works in training too.
    const match = { id: "training", homeId: state.userTeamId, awayId: null, training: true };
    let code = "";
    try { code = codeFor(state, match); } catch (e) { hub.log("training code not made: " + e.message); code = ""; }
    if (!code) return false;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, code + "\n", "utf8");
    return true;
  }
  function watchDrill(drills) {
    if (drillWatch) clearInterval(drillWatch);
    const started = Date.now();
    let round = 0, sentRound = -1, lastPhase = null, busy = false;
    const me = setInterval(async () => {
      let st = null;
      try { st = drills.status(); } catch (e) { st = null; }
      const done = !st || !st.running || Date.now() - started > 30 * 60 * 1000;
      if (done) { clearInterval(me); if (drillWatch === me) drillWatch = null; return; }
      const phase = st.phase;
      if (phase === "loading" && lastPhase && lastPhase !== "loading" && lastPhase !== "launching") round++; // course restarted
      lastPhase = phase;
      if (busy || sentRound === round || (phase !== "launching" && phase !== "loading")) return;
      const send = game("rconSend");
      if (typeof send !== "function") return;
      busy = true;
      try {
        await send(["rcon_refresh_allowed", "rlcareer_locker"], 2500);
        sentRound = round;
        hub.log(round ? "your preset is back on after the course restart" : "your preset is on for training");
      } catch (e) { /* BakkesMod not in the game yet: try again next second */ }
      busy = false;
    }, 1000);
    if (me.unref) me.unref();
    drillWatch = me;
  }
  function wrapDrills() {
    let drills = null;
    try { drills = game("drills"); } catch (e) { drills = null; }
    if (!drills || drillsWrapped === drills || typeof drills.start !== "function" || typeof drills.status !== "function") return;
    drillsWrapped = drills;
    try {
      hub.wrap(drills, () => {
        const orig = drills.start;
        drills.start = function () {
          let busy = false;
          try { busy = !!drills.status().running; } catch (e) { busy = false; }
          const out = orig.apply(this, arguments);
          try {
            const state = hub.state();
            if (!busy && state && drillTraining(state)) watchDrill(drills);   // not when a drill was already running
          } catch (e) { hub.log("training: " + (e && e.message)); }
          return out;
        };
      });
    } catch (e) {
      hub.log("could not wrap the drills: " + (e && e.message));
    }
  }
  wrapDrills();

  // ---- data for the game window ----
  // The window's view of a set of presets (used for careers and for Kick Off).
  function viewOf(state) {
    const lk = locker();
    let body = 0;
    try { const f = game("drivenBody"); body = typeof f === "function" ? f() : 0; } catch (e) { body = 0; }
    const view = lk ? lk.view(mine(state)) : null;
    if (view) {
      const cols = colorsOf(state);
      const ors = orangeOf(state);
      view.presets.forEach((p, i) => {
        p.colors = cols[i] || null;
        const ov = ors[i];
        if (ov) {
          p.orange = {};
          for (const k of Object.keys(ov)) {
            const info = lk.SLOT_BY_KEY[k];
            const it = ov[k].id && info ? lk.itemIn(info.list, ov[k].id) : null;
            p.orange[k] = { id: ov[k].id, paint: ov[k].paint || 0, name: it ? it[1] : "" };
          }
        } else p.orange = null;
      });
    }
    return { locker: view, ownBody: body || 0, pictures: holder(state).pictures !== false };
  }
  hub.onSnapshot((snap, state) => {
    try { koRemember(state); } catch (e) { hub.log("kick off: " + (e && e.message)); }
    wrapDrills();   // the drills are made once the game has started: wrap them as soon as they exist
    snap.carPresets = viewOf(state);
  });

  // ---- Kick Off ----
  // Kick Off has no save, and RLC Hub Addon Manager runs no addon in it (on purpose). So this part keeps its own file:
  //   last: the presets of the last career you loaded with this addon (copied each time that career is shown),
  //   own:  Kick Off's own copy, made the first time you change a preset in Kick Off (your careers are not changed),
  //   use:  what the car you drive wears in Kick Off: { on: false } = your garage look, or the preset { active }.
  // Kick Off's screens call this addon's actions with no career loaded; they are answered here from that file.
  const actions = {};
  function act(name, fn) { actions[name] = fn; hub.action(name, fn); }
  function koFile() { return path.join(electron.app.getPath("userData"), "car-presets-kickoff.json"); }
  let koData = null;
  function koStore() {
    if (koData) return koData;
    try { koData = JSON.parse(fs.readFileSync(koFile(), "utf8")); } catch (e) { koData = null; }
    if (!koData || typeof koData !== "object") koData = {};
    return koData;
  }
  function koWrite() {
    try { fs.writeFileSync(koFile(), JSON.stringify(koData || {}), "utf8"); } catch (e) { hub.log("kick off file: " + (e && e.message)); }
  }
  const copyOf = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
  // The presets part of a set (not what is worn): to tell Kick Off's copy from the last career's.
  function sigOf(x) {
    if (!x || !x.locker) return "";
    const n = (x.locker.presets || []).length;
    const pad = (a) => { const o = (Array.isArray(a) ? a : []).slice(0, n); while (o.length < n) o.push(null); return o.map((v) => v || null); };
    return JSON.stringify({ p: x.locker.presets || [], t: x.locker.title || null, c: pad(x.colors), o: pad(x.orange) });
  }
  // Kick Off's presets as one set, shaped like a save's: { locker, colors, orange, pictures }.
  function koHolder() {
    const lk = locker();
    const st = koStore();
    const src = st.own || st.last || null;
    const h = {
      locker: src && src.locker ? copyOf(src.locker) : null,
      colors: copyOf((src && src.colors) || []),
      orange: copyOf((src && src.orange) || []),
      pictures: st.pictures !== false
    };
    if (lk) h.locker = lk.normalize(h.locker);
    else if (!h.locker) h.locker = { on: false, clubKit: false, active: 0, presets: [{ name: "Car 1", items: {} }] };
    const use = st.use || {};
    h.locker.on = !!use.on;
    h.locker.clubKit = false;   // Kick Off has its own Kits screen; your car wears the preset's own colours
    const n = h.locker.presets.length;
    h.locker.active = Number.isInteger(use.active) && use.active >= 0 && use.active < n ? use.active : 0;
    return h;
  }
  // After a Kick Off call: what is worn goes to "use"; presets that differ from the last career's become Kick Off's own.
  function koSave(h) {
    const st = koStore();
    st.use = { on: !!h.locker.on, active: h.locker.active || 0 };
    st.pictures = h.pictures !== false;
    const set = { locker: Object.assign(copyOf(h.locker), { on: true, active: 0 }), colors: copyOf(h.colors || []), orange: copyOf(h.orange || []) };
    const base = st.own || st.last || null;
    if (sigOf(set) !== sigOf(base)) st.own = set;
    koWrite();
  }
  // Each time a career with this addon is shown: its presets become "the last career's".
  let koLastSig = null;
  function koRemember(state) {
    if (!isCareer(state)) return;
    const d = hub.data(state);
    if (!d.locker) return;
    const set = { locker: Object.assign(copyOf(d.locker), { on: true, active: 0 }), colors: copyOf(d.colors || []), orange: copyOf(d.orange || []) };
    let club = "";
    try { const t = hub.engine.teamById(state, state.userTeamId); club = t ? t.name : ""; } catch (e) { club = ""; }
    const sig = sigOf(set) + "|" + club;
    if (sig === koLastSig) return;
    koLastSig = sig;
    const st = koStore();
    const was = st.last ? sigOf(st.last) + "|" + (st.last.club || "") : null;
    if (was === sig) return;
    st.last = Object.assign(set, { club, at: Date.now() });
    koWrite();
  }
  function koView() {
    const st = koStore();
    const v = viewOf(null);
    v.kickoff = { own: !!st.own, last: !!st.last, club: (st.last && st.last.club) || "" };
    return v;
  }
  act("kickoff", () => ({ done: true }));   // Kick Off's screen opening: just answers with its presets
  act("koReset", () => {                   // back to the last career's presets (Kick Off's own copy is dropped)
    const st = koStore();
    st.own = null;
    koWrite();
    koCur = koHolder();
    return { done: true };
  });

  // Let this addon's calls through when no career is loaded (Kick Off): answered from Kick Off's file.
  try {
    const hp = global.__hubPlus;
    if (hp && typeof hp.runAction === "function" && !hp.__carPresetsKickoff) {
      const run = hp.runAction;
      hp.runAction = async function (id, action, payload) {
        if (id !== "car-presets" || isCareer(game("state"))) return run.apply(this, arguments);
        const fn = actions[action];
        if (!fn) return { ok: false, error: "unknown action " + id + "/" + action };
        koCur = koHolder();
        try {
          const result = await fn(payload, null);
          if (result && result.save === false) return { ok: true, result, snapshot: null };
          koSave(koCur);
          const snapFn = game("snapshot");
          const snap = typeof snapFn === "function" ? snapFn() : {};
          snap.carPresets = koView();
          return { ok: true, result, snapshot: snap };
        } catch (e) {
          hub.log("kick off " + action + ": " + (e && e.stack || e));
          return { ok: false, error: String((e && e.message) || e) };
        } finally {
          koCur = null;
        }
      };
      hp.__carPresetsKickoff = true;
    } else if (!hp || typeof hp.runAction !== "function") {
      hub.log("Kick Off: the addon calls were not found, its My car screen can't save");
    }
  } catch (e) {
    hub.log("kick off calls: " + (e && e.message));
  }

  // Before each Kick Off game: put the preset on the car you drive (not when you watch: the game marks that game
  // "spectating", and codeFor leaves it alone). hub.set, because the Manager runs no addon in Kick Off.
  try {
    const prevExport = game("exportLocker");
    if (typeof prevExport === "function") {
      hub.set("main", "exportLocker", function (match) {
        const state = game("state");
        const result = prevExport.apply(this, arguments);
        if (!state || !state.kickoff || game("LOCKER_READY") || !match) return result;
        try {
          const fileOf = game("bmDataFile");
          const file = typeof fileOf === "function" ? fileOf("locker.txt") : null;
          if (!file) return result;
          koCur = koHolder();
          let code = "";
          try { code = codeFor(state, match); } catch (e) { hub.log("kick off code not made: " + e.message); code = ""; }
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, code + "\n", "utf8");
          if (code) hub.log("Kick Off: your preset is ready for this game");
        } catch (e) {
          hub.log("kick off locker.txt: " + (e && e.message));
        } finally {
          koCur = null;
        }
        return result;
      });
    }
    const prevLoad = game("lockerBeforeLoad");
    if (typeof prevLoad === "function") {
      hub.set("main", "lockerBeforeLoad", async function () {
        const state = game("state");
        if (!state || !state.kickoff || game("LOCKER_READY")) return prevLoad.apply(this, arguments);
        const use = koStore().use;
        if (!use || !use.on) return false;
        const send = game("rconSend");
        if (typeof send !== "function") return false;
        try {
          await send(["rcon_refresh_allowed", "rlcareer_locker"], 3000);
          return true;
        } catch (e) {
          hub.log("Kick Off: plugin not reached before the load: " + (e.code || e.message));
          return false;
        }
      });
    }
  } catch (e) {
    hub.log("could not set up Kick Off: " + (e && e.message));
  }

  // ---- actions the game window calls ----
  // Item list (read only).
  act("info", () => {
    const lk = locker();
    if (!lk) throw new Error("The game's item list was not found.");
    return {
      save: false,
      slots: lk.items(),
      order: lk.SLOTS.map((s) => ({ key: s.key, list: s.list, paint: s.paint })),
      maxPresets: lk.MAX_PRESETS,
      palette: colorsTable()
    };
  });

  // Save the whole set of presets (the window sends it back after each change).
  act("save", (payload, state) => {
    const lk = locker();
    if (!lk) throw new Error("The game's item list was not found.");
    const list = payload && Array.isArray(payload.presets) ? payload.presets : [];
    const cols = list.map((p) => cleanColors(p && p.colors));
    const ors = list.map((p) => cleanOrange(p && p.orange));
    const data = lk.normalize(payload);
    const h = holder(state);
    h.locker = data;
    h.colors = cols.slice(0, data.presets.length);
    h.orange = ors.slice(0, data.presets.length);
    return { done: true };
  });

  // ---- item pictures from RL Garage (rocket-league.com), only when the player turns them on ----
  // RL Garage blocks plain downloads, so its list pages are read in a hidden browser window (its own session).
  // A list is kept for a week; pictures are kept on disk. Only the pictures a preset shows are downloaded.
  const RLG = "https://rocket-league.com";
  const CATS = {
    body: "bodies", decal: "decals", wheels: "wheels", boost: "boosts", antenna: "antennas", topper: "toppers",
    finish: "paints", accent: "paints", engine: "engines", trail: "trails", goal: "explosions", anthem: "anthems"
  };
  const PAINT_FILE = ["", "Crimson", "Lime", "Black", "SkyBlue", "Cobalt", "BurntSienna", "ForestGreen", "Purple", "Pink",
    "Orange", "Grey", "TitaniumWhite", "Saffron", "Gold", "RoseGold", "WhiteGold", "Onyx", "Platinum"];
  const LIST_DAYS = 7;

  function cacheDir(sub) {
    const dir = path.join(electron.app.getPath("userData"), "car-presets-pictures", sub || "");
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }
  function rlgSession() { return electron.session.fromPartition("persist:car-presets-rlg"); }
  // RL Garage's address names: "007's Aston Martin DB5" -> 007s-aston-martin-db5, "Dark Fire G+G" -> dark-fire-gg.
  // The game stores some accented letters broken (U+FFFD): they become a "?" wildcard, matched against the list.
  function slug(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/\ufffd/g, "qxq").replace(/[\u2019'`.+!\[\]]/g, "").replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  function nameKeys(name, bodyName) {
    const n = String(name || "");
    const prefix = n.match(/^\s*\(([^)]*)\)\s*(.*)$/); // "(Alpha Reward) Gold Rush" -> gold-rush-alpha-reward
    const raw = [n, n.replace(/^\s*\([^)]*\)\s*/, ""), n.replace(/\([^)]*\)/g, ""), prefix ? prefix[2] + " " + prefix[1] : "",
      n.replace(/&/g, " "), n.replace(/\s+(G|P|W|Y|N)\+?(G|P|W|M|B|N)$/i, "")];
    if (bodyName && n.toLowerCase().indexOf(String(bodyName).toLowerCase() + " ") === 0) raw.push(n.slice(String(bodyName).length + 1));
    const keys = raw.map(slug);
    return keys.filter((k, i) => k && keys.indexOf(k) === i);
  }
  function wild(key) { // qxq -> one letter or none; a year added at the end is fine too
    return new RegExp("^" + key.replace(/qxq/g, "[a-z]?") + "(-(19|20)\\d\\d)?$");
  }

  // One hidden window at a time.
  let queue = Promise.resolve();
  function oneAtATime(fn) {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  }
  const lists = {};
  function readList(cat) {
    if (lists[cat]) return Promise.resolve(lists[cat]);
    const file = path.join(cacheDir("lists"), cat + ".json");
    try {
      const j = JSON.parse(fs.readFileSync(file, "utf8"));
      if (j && Array.isArray(j.items) && Date.now() - j.at < LIST_DAYS * 864e5) return Promise.resolve(lists[cat] = indexList(cat, j.items));
    } catch (e) { /* not cached yet */ }
    return oneAtATime(async () => {
      if (lists[cat]) return lists[cat];
      const win = new electron.BrowserWindow({
        show: false, width: 1280, height: 900,
        webPreferences: { partition: "persist:car-presets-rlg", contextIsolation: true, nodeIntegration: false, sandbox: true }
      });
      try {
        win.webContents.setAudioMuted(true);
        win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
        await win.loadURL(RLG + "/items/" + cat);
        let items = [];
        for (let i = 0; i < 40 && !items.length; i++) { // a "checking your browser" page can come first
          items = await win.webContents.executeJavaScript(
            "Array.from(document.querySelectorAll('a.rlg-items-item')).map(function(a){var i=a.querySelector('img.rlg-item__itemimage');" +
            "return i?[a.getAttribute('href'),i.getAttribute('src')||i.getAttribute('data-src')||'',i.alt||'']:null}).filter(Boolean)", true);
          if (!items.length) await new Promise((r) => setTimeout(r, 500));
        }
        if (!items.length) throw new Error("RL Garage list " + cat + " is empty");
        fs.writeFileSync(path.join(cacheDir("lists"), cat + ".json"), JSON.stringify({ at: Date.now(), items }), "utf8");
        hub.log("RL Garage " + cat + ": " + items.length + " items");
        return (lists[cat] = indexList(cat, items));
      } finally {
        if (!win.isDestroyed()) win.destroy();
      }
    });
  }
  function indexList(cat, items) {
    const bySlug = {};
    const byPath = {};
    const all = [];
    for (const [href, src] of items) {
      if (!href || !src) continue;
      const parts = href.split("/").filter(Boolean); // items, cat, [folder], slug
      const last = parts[parts.length - 1];
      const entry = { last, href, src: src.startsWith("http") ? src : RLG + src };
      if (!bySlug[last]) { bySlug[last] = entry; all.push(last); }
      if (parts.length > 3) byPath[parts[2] + "/" + last] = entry;
    }
    return { bySlug, byPath, all };
  }
  function findItem(list, slot, name, bodyName) {
    const keys = nameKeys(name, slot === "decal" ? bodyName : "");
    const folders = slot === "decal" ? [slug(bodyName), "blackmarket", "global"].filter(Boolean) : [];
    for (const k of keys) {
      for (const f of folders) if (list.byPath[f + "/" + k]) return list.byPath[f + "/" + k];
      if (k.indexOf("qxq") < 0 && list.bySlug[k]) return list.bySlug[k];
    }
    for (const k of keys) { // broken letters, or a year RL Garage added
      const re = wild(k);
      if (slot === "decal") {
        for (const f of folders) {
          const hit = Object.keys(list.byPath).find((p) => p.indexOf(f + "/") === 0 && re.test(p.slice(f.length + 1)));
          if (hit) return list.byPath[hit];
        }
      }
      const last = list.all.find((x) => re.test(x));
      if (last) return list.bySlug[last];
    }
    return null;
  }

  async function download(url) {
    const file = path.join(cacheDir("img"), require("crypto").createHash("sha1").update(url).digest("hex") + ".png");
    if (fs.existsSync(file)) {
      const buf = fs.readFileSync(file);
      return buf.length ? buf : null; // an empty file = known missing
    }
    let buf = null;
    try {
      const ses = rlgSession();
      const res = ses.fetch ? await ses.fetch(url) : await electron.net.fetch(url, { session: ses });
      const type = String(res.headers.get("content-type") || "");
      if (res.ok && type.indexOf("image") === 0) buf = Buffer.from(await res.arrayBuffer());
      else if (res.status !== 404) return null; // try again another time
    } catch (e) {
      return null;
    }
    fs.writeFileSync(file, buf || Buffer.alloc(0));
    return buf;
  }
  async function picture(slot, name, paint, bodyName) {
    const cat = CATS[slot];
    if (!cat || !name) return null;
    const list = await readList(cat);
    const hit = findItem(list, slot, name, bodyName);
    if (!hit) return null;
    let buf = null;
    if (paint > 0 && PAINT_FILE[paint]) {
      buf = await download(RLG + "/content/media/items/avatar/220px/" + hit.last + "/" + hit.last + "-" + PAINT_FILE[paint] + ".png");
    }
    if (!buf) buf = await download(hit.src);
    return buf ? "data:image/png;base64," + buf.toString("base64") : null;
  }

  // ---- which paints an item comes in (RL Garage item page, "Paintable" row) ----
  // { paintable: false } for an item that can't be painted (like the Alpha Boost), { paintable: true, missing: [paint
  // numbers it doesn't come in] } otherwise, null when it can't be told (then every paint is offered, as before).
  const PAINT_DAYS = 30;
  let paintStore = null;
  function paintFile() { return path.join(cacheDir("lists"), "paints.json"); }
  function paintMemo() {
    if (!paintStore) {
      try { paintStore = JSON.parse(fs.readFileSync(paintFile(), "utf8")) || {}; } catch (e) { paintStore = {}; }
    }
    return paintStore;
  }
  const paintKeyOf = (name) => String(name || "").toLowerCase().replace(/[^a-z]/g, "");
  function readPaintable(text) {
    const t = String(text || "").trim();
    if (/^no\b/i.test(t)) return { paintable: false, missing: [] };
    if (!/^yes\b/i.test(t)) return null;
    const missing = [];
    const m = t.match(/missing\s*:?\s*(.*)$/i);
    if (m) {
      for (const part of m[1].split(/,|\band\b/)) {
        const i = PAINT_FILE.findIndex((f, n) => n > 0 && paintKeyOf(f) === paintKeyOf(part));
        if (i > 0 && missing.indexOf(i) < 0) missing.push(i);
      }
    }
    return { paintable: true, missing };
  }
  function paintInfo(slot, name, bodyName) {
    const cat = CATS[slot];
    if (!cat || !name) return Promise.resolve(null);
    return readList(cat).then((list) => {
      const hit = findItem(list, slot, name, bodyName);
      if (!hit || !hit.href) return null;
      const memo = paintMemo();
      const known = memo[hit.href];
      if (known && Date.now() - known.at < PAINT_DAYS * 864e5) return known.info;
      return oneAtATime(async () => {
        const again = paintMemo()[hit.href];
        if (again && Date.now() - again.at < PAINT_DAYS * 864e5) return again.info;
        const win = new electron.BrowserWindow({
          show: false, width: 1280, height: 900,
          webPreferences: { partition: "persist:car-presets-rlg", contextIsolation: true, nodeIntegration: false, sandbox: true }
        });
        try {
          win.webContents.setAudioMuted(true);
          win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
          await win.loadURL(RLG + hit.href);
          let row = null;
          for (let i = 0; i < 30 && row === null; i++) { // a "checking your browser" page can come first
            row = await win.webContents.executeJavaScript(
              "(function(){var b=document.body?document.body.innerText:'';var m=b.match(/(^|\\n)[ \\t]*Paintable[\\s:|]*((?:Yes|No)\\b[^\\n]*)/i);return m?m[2]:null})()", true);
            if (row === null) await new Promise((r) => setTimeout(r, 400));
          }
          const info = readPaintable(row);
          if (info) {
            paintMemo()[hit.href] = { at: Date.now(), info };
            fs.writeFileSync(paintFile(), JSON.stringify(paintMemo()), "utf8");
          }
          return info;
        } finally {
          if (!win.isDestroyed()) win.destroy();
        }
      });
    });
  }
  // Paint info for the items of a preset. items: [{ key, slot, name }]
  // The car in your garage, as the game's plugin last saw it (my_body.txt, written when a game loads).
  // The Presets tab asks for it every few seconds, so the page follows a car change without waiting for a save.
  act("body", () => {
    let body = 0;
    try { const f = game("drivenBody"); body = typeof f === "function" ? f() : 0; } catch (e) { body = 0; }
    return { save: false, body: body || 0 };
  });

  act("paints", async (payload, state) => {
    if (holder(state).pictures === false) return { save: false, paints: {} };
    const lk = locker();
    let bodyName = "";
    try {
      const f = game("drivenBody");
      const body = typeof f === "function" ? f() : 0;
      const b = body && lk ? (lk.items().body || []).find((x) => x[0] === body) : null;
      bodyName = b ? b[1] : "";
    } catch (e) { bodyName = ""; }
    const out = {};
    const items = Array.isArray(payload && payload.items) ? payload.items.slice(0, 12) : [];
    for (const it of items) {
      try {
        out[it.key] = await paintInfo(String(it.slot), String(it.name || ""), bodyName);
      } catch (e) {
        hub.log("paints " + it.slot + " " + it.name + ": " + (e && e.message));
        out[it.key] = null;
      }
    }
    return { save: false, paints: out };
  });

  // Pictures for the items of a preset (read only). items: [{ key, slot, name, paint }]
  act("pictures", async (payload, state) => {
    if (holder(state).pictures === false) return { save: false, pics: {} };
    const lk = locker();
    let bodyName = "";
    try {
      const f = game("drivenBody");
      const body = typeof f === "function" ? f() : 0;
      const b = body && lk ? (lk.items().body || []).find((x) => x[0] === body) : null;
      bodyName = b ? b[1] : "";
    } catch (e) { bodyName = ""; }
    const out = {};
    const items = Array.isArray(payload && payload.items) ? payload.items.slice(0, 16) : [];
    for (const it of items) {
      try {
        out[it.key] = await picture(String(it.slot), String(it.name || ""), Number(it.paint) || 0, bodyName);
      } catch (e) {
        hub.log("picture " + it.slot + " " + it.name + ": " + (e && e.message));
        out[it.key] = null;
      }
    }
    return { save: false, pics: out };
  });

  act("setPictures", (payload, state) => {
    holder(state).pictures = !!(payload && payload.on);
    return { done: true };
  });

  // ---- pro looks, from two sources ----
  // 1. RLCareerProPresets by Matiyo (MIT), read where it is in the installed "Pro presets" addon
  //    (addons\pro-presets\liveries.json): nothing of it is copied or changed, and that addon does not have
  //    to be on in the save. Built from replays.
  // 2. The game's own pro presets (data/presets.json, through its presets module), built from RLCS car designs.
  // The body finish is in customFinishId in replay data and in paintFinishId in the game's data
  // (the Pro presets addon swaps them the same way).
  const PRO_MAP = [ // their fields -> this tab's slots
    ["decal", "decalId", "decalPaintId"], ["wheels", "wheelsId", "wheelsPaintId"], ["boost", "boostId", "boostPaintId"],
    ["antenna", "antennaId", "antennaPaintId"], ["topper", "topperId", "topperPaintId"],
    ["engine", "engineAudioId", null], ["trail", "trailsId", "trailsPaintId"],
    ["goal", "goalExplosionId", "goalExplosionPaintId"]
  ];
  function proFile() { return path.join(hub.dir, "..", "pro-presets", "liveries.json"); }
  function fold(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  }
  let proData = null;
  function pros() {
    if (proData) return proData;
    const all = {};
    const add = (key, name, list, source) => {
      if (!Array.isArray(list) || !list.length) return;
      const k = fold(key || name);
      if (!all[k]) all[k] = { name: name || key, looks: [] };
      for (const x of list) all[k].looks.push(Object.assign({}, x, { source, uid: source + ":" + x.id }));
    };
    try {
      const j = JSON.parse(fs.readFileSync(proFile(), "utf8"));
      for (const [k, v] of Object.entries((j && j.players) || {})) add(k, v.name, v.presets, "replays");
    } catch (e) { /* addon not installed */ }
    try {
      const pm = game("presets");
      const players = pm && typeof pm.players === "function" ? pm.players() : {};
      for (const [k, v] of Object.entries(players || {})) add(k, v.name, v.presets, "hub");
    } catch (e) { /* none */ }
    proData = all;
    return all;
  }
  function lookItems(side, source) {
    const lk = locker();
    const items = {};
    const map = PRO_MAP.concat(source === "replays"
      ? [["finish", "customFinishId", null], ["accent", "paintFinishId", null]]
      : [["finish", "paintFinishId", null], ["accent", "customFinishId", null]]);
    for (const [slot, key, paintKey] of map) {
      const id = Number(side && side[key]) || 0;
      if (!id) continue;
      const info = lk ? lk.SLOT_BY_KEY[slot] : null;
      const it = info ? lk.itemIn(info.list, id) : null;
      if (!it) continue;
      const paint = paintKey && info.paint ? Math.max(0, Math.min(18, Number(side[paintKey]) || 0)) : 0;
      items[slot] = { id, paint, name: it[1] };
    }
    return items;
  }

  // A pro look on both teams: blue items, what is different on orange, and colours.
  function proLook(x) {
    const blue = lookItems(x.blue || x.orange, x.source);
    const orange = lookItems(x.orange || x.blue, x.source);
    const diff = {};
    const slots = new Set(Object.keys(blue).concat(Object.keys(orange)));
    for (const k of slots) {
      const b = blue[k], o = orange[k];
      if (!o) diff[k] = { id: 0, paint: 0, name: "" };
      else if (!b || b.id !== o.id || (b.paint || 0) !== (o.paint || 0)) diff[k] = o;
    }
    const sideCols = (side) => side ? { team: side.teamColorId, accent: side.customColorId } : {};
    const bc = sideCols(x.blue), oc = sideCols(x.orange);
    const colors = cleanColors({
      blue: bc.team, orange: oc.team,
      accent: bc.accent != null ? bc.accent : oc.accent,
      accentOrange: oc.accent != null && oc.accent !== bc.accent ? oc.accent : undefined
    });
    return { items: blue, orange: Object.keys(diff).length ? diff : null, colors };
  }

  // Search the pros (read only). An empty search lists the pros of this career.
  act("pros", (payload, state) => {
    const all = pros();
    const q = fold(payload && payload.q);
    let keys;
    if (q) {
      keys = Object.keys(all).filter((k) => k.indexOf(q) >= 0 || fold(all[k].name).indexOf(q) >= 0)
        .sort((a, b) => (a.indexOf(q) === 0 ? 0 : 1) - (b.indexOf(q) === 0 ? 0 : 1) || a.localeCompare(b));
    } else {
      const inCareer = new Set(((state && state.players) || []).map((p) => fold(p.name)));
      keys = Object.keys(all).filter((k) => inCareer.has(k)).sort();
    }
    return {
      save: false,
      inCareer: !q,
      matiyo: fs.existsSync(proFile()),
      total: Object.keys(all).length,
      list: keys.slice(0, 60).map((k) => ({
        key: k, name: all[k].name || k, looks: all[k].looks.length,
        replays: all[k].looks.filter((x) => x.source === "replays").length
      }))
    };
  });

  // One pro's looks: replay looks most used first, then the game's RLCS designs, newest first (read only).
  act("pro", (payload) => {
    const p = pros()[String(payload && payload.key)];
    if (!p) throw new Error("Pro not found.");
    const replays = p.looks.filter((x) => x.source === "replays").slice(0, 12);
    const designs = p.looks.filter((x) => x.source === "hub").slice(0, 12);
    return {
      save: false,
      name: p.name,
      looks: replays.concat(designs).map((x) => ({
        id: x.uid, source: x.source, look: x.look || "", body: x.body || "", posted: x.posted || "", replays: x.replays || 0,
        ...proLook(x)
      }))
    };
  });

  // Add one of a pro's looks as a new preset of yours.
  act("addPro", (payload, state) => {
    const lk = locker();
    if (!lk) throw new Error("The game's item list was not found.");
    const p = pros()[String(payload && payload.key)];
    const x = p && p.looks.find((y) => y.uid === (payload && payload.id));
    if (!x) throw new Error("Look not found.");
    const data = mine(state);
    if (data.presets.length >= lk.MAX_PRESETS) throw new Error("You have the most presets already.");
    const look = proLook(x);
    const items = {};
    for (const k of Object.keys(look.items)) items[k] = { id: look.items[k].id, paint: look.items[k].paint };
    data.presets.push({ name: String((p.name || payload.key) + " " + (x.body || "")).trim().slice(0, 32), items });
    holder(state).locker = lk.normalize(data);
    const index = holder(state).locker.presets.length - 1;
    const cols = colorsOf(state);
    const ors = orangeOf(state);
    while (cols.length < index) cols.push(null);
    while (ors.length < index) ors.push(null);
    cols[index] = look.colors;
    ors[index] = cleanOrange(look.orange);
    return { done: true, index };
  });

  // Shots of goal explosions saved by version 2.4.0 are not used any more: remove them.
  try {
    const old = path.join(electron.app.getPath("userData"), "car-presets-pictures", "shots");
    if (fs.existsSync(old)) fs.rmSync(old, { recursive: true, force: true });
  } catch (e) { /* nothing to remove */ }

  hub.log("ready");
};

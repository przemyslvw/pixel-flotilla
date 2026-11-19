// pixel-flotilla: a strip of space under the terminals where every agent is a pixel ship.
// Each agent gets a random hull when it first shows up (cruiser, interceptor, shuttle,
// frigate, hauler, manta, scout, lancer; all seen from above),
// painted in its agent's color (Claude orange, Codex green, Kimi white with blue, agy in the Antigravity gradient, others cream),
// different from the others' while there are enough. A Claude agent with the hook keeps it for its
// whole session (a new session, also after /clear, draws again); others keep it per terminal.
// The draw is saved with setShared, so it survives mod reloads and Herdr restarts.
// working: patrols; blocked: holds with a red "!"; done: at the home planet with a gold "?";
// idle: docked. Click a ship to show its agent.
// Claude Code agents with the pixel-flotilla hook (integrations/claude-code in the repo) act out
// what they do: think, scan (read), build (edit), run (bash), test, web, compact; plus subagent escorts.
// The effects live in the strip, not on the hull: see fx.js.
// Labels are English, or Polish when the system language is Polish (FLOTILLA_LANG=en|pl forces one).
// Layout props {"demo": true} show a made-up fleet in every state, for screenshots.

import { View, div, image } from "gpui-kit";
import { emit, particle, GO } from "./fx.js";
import { agents, run, theme, checking, readTextFile, home, exec, props, shared, setShared } from "herdr";

const ART = "mods/pixel-flotilla/art";
const H = 108; // the strip's height, matches the layout block and band.png
const TICK = 2600; // how often working ships pick a new spot (ms); also their flight time
const EDGE = 90; // keeps the widest hull and its label inside the strip's right edge
const POLL = 1000; // activity files, only while a Claude agent works
const FRESH = 15 * 60 * 1000; // older activity is ignored
const HULL_KEY = "pixel-flotilla.hulls"; // shared: { "s:<session>" | "t:<terminal>": { kind, seen } }
const HULL_KEEP = 3 * 24 * 3600 * 1000; // forget a draw nobody has shown for this long

const HULLS = [
  { kind: "claude", w: 54, h: 27, flame: { w: 9, h: 9 } }, // cruiser
  { kind: "kimi", w: 48, h: 21, flame: { w: 9, h: 9 } }, // interceptor
  { kind: "other", w: 36, h: 15, flame: { w: 6, h: 9 } }, // shuttle
  // flame.art: whose flame sprite it borrows (art/flame-<art>-<n>.png), default its own kind
  { kind: "frigate", w: 57, h: 27, flame: { w: 9, h: 9, art: "claude" } }, // twin booms
  { kind: "hauler", w: 57, h: 21, flame: { w: 9, h: 9, art: "claude" } }, // cargo pods
  { kind: "manta", w: 51, h: 27, flame: { w: 9, h: 9, art: "kimi" } }, // crescent wing
  { kind: "scout", w: 36, h: 15, flame: { w: 6, h: 9, art: "other" } }, // round pod
  { kind: "lancer", w: 60, h: 21, flame: { w: 9, h: 9, art: "kimi" } }, // spear nose
];
// Hull color per agent app: art/ships/<tint>/ (tools/gen_sprites.py TINTS). Escorts get the same color.
const TINT = { "claude-code": "claude", codex: "codex", "kimi-code": "kimi", antigravity: "agy" };
const TINT_COLOR = { claude: "#d97757", codex: "#74aa9c", kimi: "#027aff", agy: "#3186ff", other: "#dcb860" };
const tintOf = (app) => TINT[app] ?? "other";
const LABEL = { "claude-code": "Claude", "kimi-code": "Kimi", antigravity: "agy" };
const ACT_LABEL = {
  en: { think: "thinking", scan: "scanning", build: "building", run: "mining", test: "testing", web: "listening", compact: "refuelling" },
  pl: { think: "myśli", scan: "skanuje", build: "buduje", run: "wydobywa", test: "testuje", web: "nasłuch", compact: "tankuje" },
};

// The demo fleet (props {"demo": true}): one ship per state, with neutral names.
const DEMO = [
  { address: "demo-1", app: "claude-code", status: "working", space_name: "api", tab_name: "1", title: "refactor" },
  { address: "demo-2", app: "kimi-code", status: "working", space_name: "web", tab_name: "1", title: "tests" },
  { address: "demo-3", app: "antigravity", status: "blocked", space_name: "docs", tab_name: "1", title: "needs you" },
  { address: "demo-4", app: "claude-code", status: "done", space_name: "infra", tab_name: "1", title: "finished" },
  { address: "demo-5", app: "codex", status: "idle", space_name: "shell", tab_name: "1", title: "" },
];

// props {"demo": "fx"}: one working ship per activity, to look at the effects.
const DEMO_FX = [
  ["think"], ["scan"], ["build", { subs: 2 }], ["run"], ["test", { testOk: false }], ["web"], ["compact"], ["build", { err: 3 }],
].map(([act, more], i) => ({ address: `fx-${i}`, app: "claude-code", status: "working", space_name: act, tab_name: "1",
  title: act, act, ...more }));

const ROCKS = [
  // [image, size, x as share of the field, y]
  [0, 60, 0.94, 20], [3, 48, 0.83, 52], [1, 42, 0.72, 8], [2, 30, 0.88, 4], [4, 24, 0.66, 70],
];

// A rock's centre x (its share of the strip's width).
const rockX = (i, w) => Math.round(w * ROCKS[i][2]);

const TWINKLE = 46; // stars that blink over the static band

// Stars at random spots, each with its own size, color and rhythm, so they never blink together.
// Opacity swings past 0..1 and is clamped: a star stays lit most of the time and goes out briefly.
function makeStars(n) {
  const r = Math.random;
  return Array.from({ length: n }, () => ({
    fx: r(), // share of the strip's width
    y: 3 * Math.floor(r() * (H / 3 - 1)), // on the 3 px pixel grid
    size: r() < 0.8 ? 3 : 6,
    sparkle: r() < 0.15, // a little cross instead of a dot
    color: r() < 0.65 ? "#eee1b4" : "#dcb860",
    period: Math.round(1800 + r() * 5200),
    low: -0.2 - r() * 1.4, // how long it stays dark
    high: 1 + r() * 0.8,
  }));
}

const C = { cream: "#eee1b4", gold: "#dcb860", red: "#d97a6c", green: "#a9b56e" };

// Two frames swapped by opacity: values past 0..1 are clamped, so the cross-fade is a quick cut.
const frameA = (el, period) => el.loop("opacity", { from: -6, to: 7, period, easing: "linear" });
const frameB = (el, period) => el.loop("opacity", { from: 7, to: -6, period, easing: "linear" });

const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export default class Flotilla extends View {
  init(_props, cx) {
    const p = props() ?? {};
    this.demo = !!p.demo;
    this.demoFx = p.demo === "fx"; // props {"demo": true}: a made-up fleet in every state, for screenshots
    this.lang = p.lang === "pl" ? "pl" : "en"; // props {"lang": "en"|"pl"} skips the system language
    if (!checking() && !p.lang) {
      cx.spawn(async (cx) => {
        try {
          const r = await exec("sh", ["-c", 'printf %s "${FLOTILLA_LANG:-${LC_ALL:-${LC_MESSAGES:-$LANG}}}"']);
          this.lang = /^pl/i.test(r.stdout.trim()) ? "pl" : "en";
          cx.notify();
        } catch {}
      });
    }
    this.size = { width: 1200, height: H };
    this.spots = new Map(); // address -> { x, y, left }
    this.hulls = new Map(); // address -> hull on screen, from the saved draw for its key
    this.sessions = new Map(); // address -> Claude session_id, from the hook's file
    this.tried = new Set(); // addresses whose hook file was read at least once
    this.mine = {}; // draws this copy made, laid over shared() until the write lands (and in demo)
    this.dropped = new Set(); // terminal keys moved to a session
    this.stars = makeStars(TWINKLE);
    this.acts = new Map(); // address -> activity from the hook
    this.rnd = 1;
    this.timer = null;
    this.poller = null;
    this.reading = false;
    this.fx = []; // this tick's particles (fx.js)
    this.fxGo = false; // false: drawn at their start; true: on their way
    this.fxN = 0;
  }

  // Slow timers, only while needed: retargeting while someone works, the activity poll while Claude works.
  watch(cx, list) {
    if (checking()) return;
    const working = list.some((a) => a.status === "working");
    const claude = list.some((a) => a.status === "working" && a.app === "claude-code");
    if (working && !this.timer) this.timer = cx.timer.every(TICK, (cx) => this.tick(cx));
    else if (!working && this.timer) { this.timer.cancel(); this.timer = null; this.fx = []; }
    if (claude && !this.poller) {
      this.poller = cx.timer.every(POLL, (cx) => this.poll(cx));
      this.poll(cx);
    } else if (!claude && this.poller) { this.poller.cancel(); this.poller = null; this.acts.clear(); }
  }

  poll(cx) {
    if (this.reading) return;
    this.reading = true;
    cx.spawn(async (cx) => {
      let changed = false;
      try {
        const dir = `${home()}/.local/state/pixel-flotilla`;
        for (const a of this.list()) {
          if (a.app !== "claude-code") continue;
          let s = null;
          try { s = JSON.parse(await readTextFile(`${dir}/${a.address}.json`)); } catch {}
          this.tried.add(a.address);
          if (s?.session && this.sessions.get(a.address) !== s.session) {
            this.sessions.set(a.address, s.session); // kept even when the activity is stale
            changed = true;
          }
          if (s && Date.now() - (s.t ?? 0) > FRESH) s = null;
          const old = this.acts.get(a.address);
          if (JSON.stringify(old ?? null) !== JSON.stringify(s)) {
            changed = true;
            if (s) this.acts.set(a.address, s); else this.acts.delete(a.address);
          }
        }
      } finally { this.reading = false; }
      if (changed) cx.notify();
    });
  }

  random() {
    this.rnd = (this.rnd * 1103515245 + 12345) & 0x7fffffff;
    return this.rnd / 0x7fffffff;
  }

  // The activity a working agent acts out, or null for the plain patrol.
  act(a) {
    if (a.status !== "working") return null;
    if (this.demo && a.act) {
      return { act: a.act, subs: a.subs ?? 0, err: a.err ?? 0, test: { ok: a.testOk ?? true, t: Date.now() } };
    }
    const s = this.acts.get(a.address);
    return s && s.act !== "done" ? s : null;
  }

  // Where in the strip a working ship roams, by what it does.
  zone(act) {
    switch (act?.act) {
      // [start, span] as shares of the width; a span reaching 1 runs to the right edge
      case "think": case "web": return [0.18, 0.82];
      case "scan": return [0.22, 0.78];
      case "run": return [0.5, 0.5]; // mining: from just before the rocks into the field
      case "compact": return null; // at the home planet
      default: return [0.3, 0.7];
    }
  }

  // Every TICK while someone works: new spots, and the effects for the leg that starts now.
  // Two renders: particles mounted at their start, then GO ms later sent on their way.
  tick(cx) {
    const before = new Map(this.spots);
    this.retarget();
    const ships = [];
    for (const a of this.list()) {
      if (a.status !== "working") continue;
      const to = this.spots.get(a.address);
      const hull = this.hulls.get(a.address);
      if (!to || !hull) continue;
      const act = this.act(a);
      const from = before.get(a.address) ?? to;
      const test = act?.test && Date.now() - act.test.t < 30_000 ? act.test.ok : null;
      ships.push({ key: a.address, act: act?.act, hull, from, to, err: act?.err ?? 0, test,
        left: to.left && act?.act !== "run" && act?.act !== "test" });
    }
    const w = this.size.width;
    const world = {
      w, tick: TICK,
      rocks: ROCKS.map(([, size, , y], i) => ({ x: rockX(i, w), y: y + size / 2, r: size / 2 })),
      drone: (key) => this.drone(key),
      planet: 124,
    };
    this.fx = emit(ships, world, ++this.fxN);
    this.fxGo = false;
    cx.notify();
    cx.timer.after(GO, (cx) => { this.fxGo = true; cx.notify(); });
  }

  // Where a testing ship's target drone hangs: a fixed spot per agent, right of the middle.
  drone(address) {
    const w = this.size.width;
    return { x: Math.round(w * 0.58 + (hash(address) % 9) * w * 0.012), y: 18 + (hash(address) >> 4) % 50 };
  }

  retarget() {
    for (const a of this.list()) {
      if (a.status !== "working") continue;
      const z = this.zone(this.act(a));
      if (!z) continue;
      const x = Math.min(Math.round(this.size.width * (z[0] + z[1] * this.random())), this.size.width - EDGE);
      const y = Math.round(6 + (H - 70) * this.random()); // high enough for two label lines under the hull
      this.place(a.address, x, y);
    }
  }

  place(address, x, y) {
    const old = this.spots.get(address);
    const left = old ? (x < old.x - 8 ? true : x > old.x + 8 ? false : old.left) : false;
    this.spots.set(address, { x, y, left });
  }

  // Where a ship goes for a status that doesn't patrol.
  rest(a, i, dock) {
    const w = this.size.width;
    if (a.status === "blocked") return [Math.round(w * 0.22 + (hash(a.address) % 60)), 14 + (i % 3) * 26];
    if (a.status === "working") return [150, 40]; // compacting: refuelling at the home planet
    const slot = dock.indexOf(a.address);
    return [162 + Math.floor(slot / 2) * 96 + (slot % 2) * 48, slot % 2 ? 62 : 28]; // room for a badge above
  }

  // The agents to show: Herdr's, or the demo fleet.
  list() {
    return this.demo ? (this.demoFx ? DEMO_FX : DEMO) : agents();
  }

  // Whose ship it is: the Claude session when the hook told us, else the terminal.
  hullKey(address) {
    const sid = this.sessions.get(address);
    return sid ? `s:${sid}` : `t:${address}`;
  }

  // The hull for an agent: its saved draw, or a new random one nobody on screen flies while there
  // are free ones. A terminal's draw moves to the session once the session is known, so the ship
  // doesn't change when the hook's file is read after the first frame.
  hull(address) {
    const key = this.hullKey(address);
    const saved = this.saved; // this render's copy of the shared draws, written back after render
    const now = Date.now();
    let entry = saved[key];
    let dirty = false;
    if (!entry && key.startsWith("s:") && saved[`t:${address}`]) {
      entry = saved[`t:${address}`];
      delete saved[`t:${address}`];
      delete this.mine[`t:${address}`];
      this.dropped.add(`t:${address}`);
      dirty = true;
    }
    let h = entry && HULLS.find((x) => x.kind === entry.kind);
    if (!h) {
      const taken = new Set(this.hulls.values()); // includes its own last hull: a new session flies a new one
      const free = HULLS.filter((x) => !taken.has(x));
      const pool = free.length ? free : HULLS;
      h = pool[Math.floor(Math.random() * pool.length)];
      entry = { kind: h.kind, seen: now };
      dirty = true;
      // A terminal key moved to a session earlier and drawn again (the agent left the list and came
      // back before its new session was known): keep this draw, or every render picks another hull.
      this.dropped.delete(key);
    }
    if (now - (entry.seen ?? 0) > 3600 * 1000) { entry = { ...entry, seen: now }; dirty = true; }
    if (dirty) {
      saved[key] = this.mine[key] = entry;
      this.savedDirty = true;
    }
    this.hulls.set(address, h);
    return h;
  }

  ship(a, i, dock) {
    const s = this.hull(a.address);
    const act = this.act(a);
    const roams = a.status === "working" && this.zone(act);
    if (!roams || !this.spots.has(a.address)) {
      const [x, y] = roams
        ? [Math.round(this.size.width * (0.32 + (hash(a.address) % 30) / 100)), 8 + (i * 23) % (H - 70)]
        : this.rest(a, i, dock);
      const cur = this.spots.get(a.address);
      if (!cur || cur.x !== x || cur.y !== y) this.place(a.address, x, y);
    }
    const spot = this.spots.get(a.address);
    const { x, y } = spot;
    const left = spot.left && act?.act !== "run" && act?.act !== "test"; // mining and testing face the rocks
    const working = a.status === "working";
    const sfx = left ? "-l" : "";
    const dir = left ? -1 : 1;
    const front = left ? 0 : s.w; // the nose
    const mid = Math.round(s.h / 2) - 1;
    const t = theme();
    const period = 180 + (hash(a.address) % 5) * 20;
    const what = act?.act;

    const body = div().absolute().left(0).top(0).w(s.w).h(s.h)
      .loop("top", { from: 0, to: working ? -3 : -1, period: working ? 700 : 2400 + (hash(a.address) % 900) });

    // Engine: a flickering flame behind the hull.
    if (s.flame && (working || a.status === "blocked") && what !== "compact") {
      const fx = left ? s.w - 3 : -s.flame.w + 3;
      const fy = Math.round((s.h - s.flame.h) / 2);
      const fl = (n) => image(`${ART}/flame-${s.flame.art ?? s.kind}-${n}${sfx}.png`).absolute().left(fx).top(fy).w(s.flame.w).h(s.flame.h);
      body.child(frameA(fl(0), period)).child(frameB(fl(1), period));
    }

    body.child(image(`${ART}/ships/${tintOf(a.app)}/ship-${s.kind}${sfx}.png`).absolute().left(0).top(0).w(s.w).h(s.h));

    // Badges: red "!" blinks while it waits for you, gold "?" when it finished.
    if (a.status === "blocked") {
      body.child(image(`${ART}/badge-alert.png`).absolute().left(Math.round(s.w / 2) - 10).top(-24).w(21).h(21)
        .loop("opacity", { from: -1, to: 2, period: 800, easing: "linear" }));
    } else if (a.status === "done") {
      body.child(image(`${ART}/badge-done.png`).absolute().left(Math.round(s.w / 2) - 10).top(-24).w(21).h(21)
        .loop("top", { from: -24, to: -28, period: 1400 }));
    }

    const name = `${LABEL[a.app] ?? a.app ?? "?"} · ${a.space_name}`;
    const doing = what && ACT_LABEL[this.lang][what];
    const label = div().absolute().left(-30).top(s.h + 3).w(s.w + 60).flex().flex_col().items_center()
      .text_size(10).text_color(a.focused ? t.foreground : t.dim)
      .child(div().child(name));
    if (doing) label.child(div().text_color(C.gold).child(doing)); // the activity on its own line under the name

    return div().id(`ship-${a.address}`).absolute().left(x).top(y).w(s.w).h(s.h)
      .transition("left", { duration: TICK, easing: "ease-in-out" })
      .transition("top", { duration: TICK, easing: "ease-in-out" })
      .tooltip(`${a.space_name} / ${a.tab_name}: ${a.title || a.app || ""} (${a.status}${what ? `, ${what}` : ""})`)
      .on_click(() => { if (!this.demo) run("agent.focus", { terminal: a.address }); })
      .child(body).child(label);
  }

  render(cx) {
    const list = this.list();
    this.watch(cx, list);
    this.saved = { ...(this.demo ? {} : shared(HULL_KEY) ?? {}), ...this.mine };
    for (const k of this.dropped) delete this.saved[k];
    this.savedDirty = false;
    for (const map of [this.spots, this.hulls, this.sessions]) {
      for (const k of [...map.keys()]) if (!list.some((a) => a.address === k)) map.delete(k);
    }
    for (const k of [...this.tried]) if (!list.some((a) => a.address === k)) this.tried.delete(k);
    // A Claude ship needs its session before it is drawn for long: read the hook's file once, even idle.
    if (!checking() && !this.demo && list.some((a) => a.app === "claude-code" && !this.tried.has(a.address))) this.poll(cx);

    const w = this.size.width;
    const dock = list.filter((a) => a.status === "idle" || a.status === "done").map((a) => a.address);

    const rocks = ROCKS.map(([n, size, , y], i) =>
      image(`${ART}/rock-${n}.png`).absolute().left(rockX(i, w) - size / 2).top(y).w(size).h(size)
        .loop("top", { from: y, to: y + (i % 2 ? 4 : -4), period: 3800 + i * 700 }));

    // Target drones for testing ships: fixed in the strip, the shots fly to them.
    const drones = list.filter((a) => this.act(a)?.act === "test").map((a) => {
      const d = this.drone(a.address);
      return div().id(`drone-${a.address}`).absolute().left(d.x - 7).top(d.y - 7).w(14).h(14)
        .border_2().border_color(C.cream).rounded(7).loop("opacity", { from: 0.45, to: 1, period: 900 })
        .child(div().absolute().left(3).top(3).w(4).h(4).bg(C.gold));
    });

    // Subagents: escorts flying to the same spots as their ship, slower, so they trail behind it.
    const escorts = [];
    for (const a of list) {
      const subs = Math.min(4, this.act(a)?.subs ?? 0);
      const spot = this.spots.get(a.address);
      const hull = this.hulls.get(a.address);
      if (!subs || !spot || !hull) continue;
      const color = TINT_COLOR[tintOf(a.app)];
      const back = spot.left ? 1 : -1;
      for (let k = 0; k < subs; k++) {
        const ex = spot.left ? spot.x + hull.w + 8 + k * 9 : spot.x - 12 - k * 9;
        const ey = spot.y + hull.h / 2 - 2 + (k % 2 ? 7 : -7) * (1 + (k >> 1));
        escorts.push(div().id(`escort-${a.address}-${k}`).absolute().left(ex + back).top(ey).w(4).h(4).bg(color)
          .transition("left", { duration: TICK + 350 + k * 250, easing: "ease-in-out" })
          .transition("top", { duration: TICK + 350 + k * 250, easing: "ease-in-out" }));
      }
    }

    const ships = list.map((a, i) => this.ship(a, i, dock));
    if (this.savedDirty && !checking() && !this.demo) {
      const saved = this.saved;
      const now = Date.now();
      for (const [k, v] of Object.entries(saved)) if (now - (v.seen ?? 0) > HULL_KEEP) delete saved[k];
      cx.spawn(async () => { setShared(HULL_KEY, saved); }); // not during render: it re-renders every mod
    }

    return div().id("root").relative().size_full().overflow_hidden().bg("#2f1f28")
      .on_size_change((size, cx) => { this.size = size; cx.notify(); })
      .child(image(`${ART}/band.png`).absolute().left(0).top(0).w(2700).h(H))
      .children(this.stars.map((st) => {
        const x = 3 * Math.round((st.fx * w) / 3);
        const p = { from: st.high, to: st.low, period: st.period, easing: "ease-in-out" };
        if (!st.sparkle) return div().absolute().left(x).top(st.y).w(st.size).h(st.size).bg(st.color).loop("opacity", p);
        return div().absolute().left(x - 3).top(st.y - 3).w(9).h(9).loop("opacity", p)
          .child(div().absolute().left(3).top(0).w(3).h(9).bg(st.color))
          .child(div().absolute().left(0).top(3).w(9).h(3).bg(st.color));
      }))
      .child(image(`${ART}/station.png`).absolute().left(-114).top(-60).w(246).h(246)) // home planet, mostly off-strip
      .child(div().absolute().left(63).top(96).w(3).h(3).bg(C.gold) // city lights on the night side
        .loop("opacity", { from: 0, to: 1, period: 1600 }))
      .children(rocks)
      .children(drones)
      .children(escorts)
      .children(this.fx.map((p) => particle(p, this.fxGo)))
      .children(ships);
  }
}

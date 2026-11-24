// pixel-flotilla: a strip of space under the terminals where every agent is a pixel ship.
// Each agent gets a random hull when it first shows up (cruiser, interceptor, shuttle,
// frigate, hauler, manta, scout, lancer, X-Wing, TIE Fighter, Millennium Falcon, Star Destroyer,
// Y-Wing, A-Wing; all seen from above),
// painted in its agent's color (Claude orange, Codex green, Kimi white with blue, agy in the Antigravity gradient, others cream),
// different from the others' while there are enough. A Claude agent with the hook keeps it for its
// whole session (a new session, also after /clear, draws again); others keep it per terminal.
// The draw is saved with setShared, so it survives mod reloads and Herdr restarts.
// working: patrols; blocked: holds with a red "!"; done: at the home planet with a gold check;
// idle: docked. Click a ship to show its agent.
// Kimi or agy started by another agent with `hc run` (a child terminal named kimi-*/agy-* or running
// kimi/agy) reports no status, so it isn't in agents(): it gets a Kimi or agy ship that patrols while its terminal lives;
// a click peeks at its terminal.
// Claude Code agents with the pixel-flotilla hook (integrations/claude-code in the repo) act out
// what they do: think, scan (read), build (edit), run (bash), test, web, compact; plus subagent escorts.
// The effects live in the strip, not on the hull: see fx.js.
// Labels are English, or Polish when the system language is Polish (FLOTILLA_LANG=en|pl forces one).
// Layout props {"demo": true} show a made-up fleet in every state, for screenshots.
// {"compact": true} fits a 78 px strip; {"calm": true} stops decorative motion.
// On the quarter hour something crosses the sky: a comet on the hour, a meteor shower at half past,
// a shooting star at a quarter past and to (sky.js);
// calm keeps only the comet, without its flash and the fleet's reaction. {"demo": "sky"} shows them often.
// The home planet turns once a day, a moon in its real phase orbits it and a far ringed planet crosses
// the strip once a day, and the sky glows at sunrise and sunset and darkens at night (time.js; the sun
// is reckoned for central Poland unless props give "lat" and "lon"); {"demo": "time"} runs them fast.

import { View, div, image, PathBuilder, Background } from "gpui-kit";
import { emit, particle, GO } from "./fx.js";
import { COMET, untilQuarter, due, comet, shootingStar, shower, blinks, veil, ember } from "./sky.js";
import { clock, demoClock, timeState, sameTime, MOON, FAR, PLACE, NIGHT_COLOR } from "./time.js";
import { agents, terminals, run, theme, checking, readTextFile, home, exec, props, shared, setShared, settings } from "herdr";

const ART = "mods/pixel-flotilla/art";
const H = 108; // the default strip's height, matches the layout block and band.png
const COMPACT_H = 78;
// The dock: a zigzag of two rows hugging the home planet, labels under the hulls. The upper row's
// labels end above the lower row's hulls, and docked badges sit beside the hull, not above it.
const DOCK_X = 144; // the first slot, just off the planet's edge
const DOCK_PITCH = 34; // between neighbours; same-row ships are twice this apart
const DOCK_ROWS = [22, 68]; // hull center lines of the upper and lower row
const TICK = 2600; // how often working ships pick a new spot (ms); also their flight time
const LAUNCH = 1500; // the first leg out of the dock (or from blocked, refuelling): shorter than a patrol leg
const EDGE = 90; // keeps the widest hull and its label inside the strip's right edge
const POLL = 1000; // activity files, only while a Claude agent works
const SKY_DEMO = 12_000; // props {"demo": "sky"}: an event this often: comet, shooting star, shower in turn
const FOLLOW = 450; // while the comet flies, re-render this often so the ships' lean follows it
const CLOCK = 60_000; // how often the planet and the moon look at the clock (a render only on a change)
const CLOCK_DEMO = 250; // props {"demo": "time"}
const PREV_KEEP = 2000; // the planet's old frame stays under a new one this long, while the new one loads
// Tilt: working ships lean toward where they fly, or where they shoot when mining and testing.
// Frames come from tools/gen_sprites.py (TILTS, TILT_PAD): every 10 degrees up to 30, on a canvas
// padded 18 px around the hull. A change of lean steps through the frames between, one per TURN ms.
const TILT_STEP = 10;
const TILT_MAX = 30;
const TILT_PAD = 18;
const TURN = 90;
const tiltName = (d) => (d > 0 ? `u${d}` : `d${-d}`);
const BOB = 3; // how high a working ship bobs
// How far a working ship can stick out above its box: the hull leaned TILT_MAX, plus the bob.
const overhang = (s) => {
  const r = (TILT_MAX * Math.PI) / 180;
  return Math.ceil((s.w * Math.sin(r) + s.h * Math.cos(r) - s.h) / 2) + BOB;
};
// One label line at text_size 10, in the mod's own px (18 screen px measured at zoom 1.1). The zoom
// scales text, hulls and positions alike, so this never changes.
const LINE = 17;
// on_size_change reports the block in zoomed px, while everything the mod draws is scaled by the zoom
// once more: divide it out, or at zoom 1.1 the strip looks 10% wider and ships fly past its right edge.
const unzoom = (size) => {
  const z = Number(settings()?.zoom) || 1;
  return { width: size.width / z, height: size.height / z };
};
const shooter = (act) => act?.act === "run" || act?.act === "test";
const FRESH = 15 * 60 * 1000; // older activity is ignored
const HULL_KEY = "pixel-flotilla.hulls.v3"; // bump the version to make everyone draw again; shared: { "s:<session>" | "t:<terminal>": { kind, seen } }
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
  { kind: "xwing", w: 60, h: 27, flame: { w: 9, h: 9, art: "kimi" } },
  { kind: "tie", w: 48, h: 27, flame: { w: 9, h: 9, art: "kimi" } },
  { kind: "falcon", w: 60, h: 27, flame: { w: 9, h: 9, art: "claude" } },
  { kind: "destroyer", w: 60, h: 27, flame: { w: 9, h: 9, art: "claude" } },
  { kind: "ywing", w: 60, h: 27, flame: { w: 9, h: 9, art: "claude" } },
  { kind: "awing", w: 60, h: 21, flame: { w: 9, h: 9, art: "kimi" } },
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
const STATUS_LABEL = {
  en: { blocked: "needs you" },
  pl: { blocked: "czeka na Ciebie" },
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

// props {"demo": "sky"}: ships that react to the comet (shooting, patrolling, docked).
const DEMO_SKY = [...DEMO_FX.filter((a) => ["run", "test", "think"].includes(a.act)), DEMO[3], DEMO[4]];

const ROCKS = [
  // [image, size, x as share of the field, y]
  [0, 60, 0.94, 20], [3, 48, 0.83, 52], [1, 42, 0.72, 8], [2, 30, 0.88, 4], [4, 24, 0.66, 70],
];

// A rock's centre x (its share of the strip's width).
const rockX = (i, w) => Math.round(w * ROCKS[i][2]);

const TWINKLE = 46; // stars that blink over the static band

// Stars at random spots, each with its own size, color and rhythm, so they never blink together.
// Opacity swings past 0..1 and is clamped: a star stays lit most of the time and goes out briefly.
function makeStars(n, height) {
  const r = Math.random;
  return Array.from({ length: n }, () => ({
    fx: r(), // share of the strip's width
    y: 3 * Math.floor(r() * (height / 3 - 1)), // on the 3 px pixel grid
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

// Agents another agent starts with `hc run` report no status, so they aren't in agents().
// A child terminal is one of them when it's named <prefix>-* (the kimi-sprawdz skill, agy-*)
// or has the command in argv (also inside `sh -c "... agy -p ..."`).
const KIDS = [
  { app: "kimi-code", name: /^kimi-/, cmd: /(^|[\s/;&|(])kimi(\s|$)/, fallback: "kimi" },
  { app: "antigravity", name: /^agy-/, cmd: /(^|[\s/;&|(])agy(\s|$)/, fallback: "agy" },
];
const kidApp = (t) => KIDS.find((k) => k.name.test(t.name ?? "") || (t.argv ?? []).some((s) => k.cmd.test(String(s))));

// Kimi and agy children of agents, as agents: always working while live (no status of their own).
function childAgents(list) {
  const known = new Set(list.map((a) => a.address));
  const kids = [];
  for (const t of terminals()) {
    if (t.state !== "live" || !t.parent || known.has(t.address)) continue;
    const k = kidApp(t);
    if (!k) continue;
    const parent = list.find((a) => a.address === t.parent);
    kids.push({ address: t.address, app: k.app, status: "working", kid: true, focused: false,
      space_name: parent?.space_name ?? k.fallback, tab_name: parent?.tab_name ?? "", title: t.name || k.fallback });
  }
  return kids;
}

export default class Flotilla extends View {
  init(_props, cx) {
    const p = props() ?? {};
    this.demo = !!p.demo;
    this.demoSky = p.demo === "sky"; // the effects fleet, with a sky event every SKY_DEMO ms
    this.demoFx = p.demo === "fx"; // props {"demo": true}: a made-up fleet in every state, for screenshots
    this.compact = !!p.compact;
    this.calm = !!p.calm;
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
    this.size = { width: 1200, height: this.compact ? COMPACT_H : H };
    this.spots = new Map(); // address -> { x, y, left }
    this.roaming = new Set(); // addresses that patrolled last render: a new one leaves its rest spot at once
    this.launched = new Map(); // address -> when it left its rest spot; its first leg flies LAUNCH ms
    this.hulls = new Map(); // address -> hull on screen, from the saved draw for its key
    this.sessions = new Map(); // address -> Claude session_id, from the hook's file
    this.tried = new Set(); // addresses whose hook file was read at least once
    this.mine = {}; // draws this copy made, laid over shared() until the write lands (and in demo)
    this.dropped = new Set(); // terminal keys moved to a session
    this.stars = makeStars(this.calm ? 12 : TWINKLE, this.size.height);
    this.acts = new Map(); // address -> activity from the hook
    this.rnd = 1;
    this.timer = null;
    this.poller = null;
    this.reading = false;
    this.fx = []; // this tick's particles (fx.js)
    this.tilt = new Map(); // address -> lean on screen (degrees, nose up > 0)
    this.tiltTo = new Map(); // address -> lean it turns toward
    this.turning = null; // the step timer, while some ship turns
    this.firing = new Map(); // address -> true on a shooting ship's hold-and-fire leg
    this.fxGo = false; // false: drawn at their start; true: on their way
    this.fxN = 0;
    this.sky = null; // the sky event on screen: { n, kind, t0, pos, parts, embers, body, front, veil, go }
    this.skyN = 0;
    this.follow = null; // the re-render timer while the comet flies
    this.demoTime = p.demo === "time";
    const deg = (v, max) => (typeof v === "number" && Math.abs(v) <= max ? v : null);
    this.sunAt = { lat: deg(p.lat, 90) ?? PLACE.lat, lon: deg(p.lon, 180) ?? PLACE.lon }; // where the sun is reckoned
    this.timeStart = Date.now();
    this.time = this.timeNow();
    this.prevFrame = this.time.frame; // the planet's last frame, kept under the new one while it loads
    if (!checking()) {
      this.skyWait(cx);
      cx.timer.every(this.demoTime ? CLOCK_DEMO : CLOCK, (cx) => {
        const t = this.timeNow();
        if (this.setTime(t, cx)) cx.notify();
      });
    }
  }

  // Takes a new clock state; true when it changed and the strip needs a render.
  // A new planet frame keeps the old one under it for PREV_KEEP ms, long enough to load.
  setTime(t, cx) {
    if (sameTime(t, this.time)) return false;
    if (t.frame !== this.time.frame) {
      this.prevFrame = this.time.frame;
      this.prevDrop?.cancel();
      this.prevDrop = cx.timer.after(PREV_KEEP, (cx) => {
        this.prevDrop = null;
        if (this.prevFrame === this.time.frame) return;
        this.prevFrame = this.time.frame;
        cx.notify();
      });
    }
    this.time = t;
    return true;
  }

  // The planet's frame and the moon's phase and spot now (time.js).
  timeNow() {
    return timeState(this.demoTime ? demoClock(this.timeStart) : clock(), this.size.width, this.compact, this.sunAt);
  }

  // The sky's tint under the stars: darker at night, a warm glow from the bottom edge at sunrise and sunset.
  tint() {
    const m = this.time;
    const layers = [];
    if (m.night > 0) layers.push(div().absolute().left(0).top(0).size_full().bg(NIGHT_COLOR).opacity(m.night));
    if (m.glow > 0) {
      const rect = PathBuilder.fill().move_to("0%", "0%").line_to("100%", "0%").line_to("100%", "100%")
        .line_to("0%", "100%").close().build();
      layers.push(div().absolute().left(0).top(0).size_full().opacity(m.glow)
        .child(window.paint_path(rect, Background.linear_gradient(180, `${m.glowColor}00`, m.glowColor))
          .absolute().left(0).top(0).size_full()));
    }
    return layers;
  }

  // The far planet, behind everything but the band and the stars.
  farPlanet() {
    const m = this.time;
    const el = image(`${ART}/far-planet.png`).absolute().left(m.farX).top(m.farY).w(FAR.w).h(FAR.h);
    if (!this.demoTime || this.calm) return el; // calm: no gliding, it steps with the clock
    const glide = { duration: CLOCK_DEMO, easing: "linear" };
    // a new id after midnight, so it jumps back to the right edge instead of gliding across
    return el.id(`far-${m.farX > this.size.width / 2 ? "a" : "b"}`).transition("left", glide).transition("top", glide);
  }

  // The moon, under the planet on the far side of its orbit and over it on the near side.
  moon() {
    const m = this.time;
    const el = image(`${ART}/moon/moon-${m.phase}.png`).absolute().left(m.x).top(m.y).w(MOON).h(MOON);
    if (!this.demoTime || this.calm) return el; // calm: no gliding, it steps with the clock
    const glide = { duration: CLOCK_DEMO, easing: "linear" };
    return el.id(`moon-${m.front ? "front" : "back"}`).transition("left", glide).transition("top", glide);
  }

  // Wait for the next quarter hour (or the next demo event).
  skyWait(cx) {
    if (this.demoSky) {
      cx.timer.after(this.skyN ? SKY_DEMO : 1500, (cx) => {
        this.skyStart(cx, ["comet", "star", "shower"][this.skyN % 3]);
        this.skyWait(cx);
      });
      return;
    }
    cx.timer.after(untilQuarter() + 200, (cx) => {
      const kind = due();
      if (kind && !(this.calm && kind !== "comet")) this.skyStart(cx, kind);
      this.skyWait(cx);
    });
  }

  skyStart(cx, kind) {
    const n = ++this.skyN;
    const id = `sky-${n}`;
    const { width: w, height: h } = this.size;
    const rnd = () => this.random();
    const ev = kind === "comet" ? comet(w, h, rnd, id, { calm: this.calm })
      : kind === "shower" ? shower(w, h, rnd, id) : shootingStar(w, h, rnd, id);
    const react = kind === "comet" && !this.calm;
    // Docked ships blink: the ones at rest spots, idle or done.
    const docked = react ? this.list().filter((a) => a.status === "idle" || a.status === "done").map((a) => {
      const spot = this.spots.get(a.address), hull = this.hulls.get(a.address);
      return spot && hull ? { x: spot.x, y: spot.y, w: hull.w, h: hull.h } : null;
    }).filter(Boolean) : [];
    this.sky = { n, kind, t0: Date.now() + GO, pos: react ? ev.pos : null, parts: ev.parts, embers: ev.embers ?? [], body: ev.body, front: blinks(docked, id),
      veil: ev.veil, go: false };
    cx.notify();
    cx.timer.after(GO, (cx) => { if (this.sky?.n === n) { this.sky.go = true; cx.notify(); } });
    if (react) {
      this.follow?.cancel();
      this.follow = cx.timer.every(FOLLOW, (cx) => cx.notify());
    }
    cx.timer.after(ev.life, (cx) => {
      if (this.sky?.n !== n) return;
      this.sky = null;
      if (react) { this.follow?.cancel(); this.follow = null; }
      cx.notify();
    });
  }

  // The comet's head at time `t` (Date.now() ms), while it is on its way and the fleet reacts to it.
  cometAt(t) {
    const s = this.sky;
    if (!s?.pos) return null;
    const ms = t - s.t0;
    return ms >= 0 && ms <= COMET ? s.pos(ms) : null;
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

  rock(i) {
    const [n, size, , y] = ROCKS[i];
    return {
      n,
      size: Math.round(size * (this.compact ? 0.75 : 1)),
      x: rockX(i, this.size.width),
      y: Math.round(y * (this.compact ? 0.6 : 1)),
    };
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
    this.retarget(null, true);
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
        left: this.facesLeft(act, to), tilt: this.aim(a, to), shoot: shooter(act) && !!this.firing.get(a.address) });
    }
    const w = this.size.width;
    const now = Date.now();
    const world = {
      w, tick: TICK,
      rocks: ROCKS.map((_, i) => {
        const r = this.rock(i);
        return { x: r.x, y: r.y + r.size / 2, r: r.size / 2 };
      }),
      drone: (key) => this.drone(key),
      planet: 124,
      comet: this.sky?.pos ? (ms) => this.cometAt(now + ms) : null,
    };
    this.fx = emit(ships, world, ++this.fxN);
    this.fxGo = false;
    cx.notify();
    cx.timer.after(GO, (cx) => { this.fxGo = true; cx.notify(); });
  }

  // Where a testing ship's target drone hangs: a fixed spot per agent, right of the middle.
  drone(address) {
    const w = this.size.width;
    const range = Math.max(20, this.size.height - 58);
    return { x: Math.round(w * 0.58 + (hash(address) % 9) * w * 0.012), y: 14 + (hash(address) >> 4) % range };
  }

  // 0 for the upper dock row, 1 for the lower, -1 when not docked (or in the compact strip).
  dockRow(a, dock) {
    if (this.compact) return -1;
    const slot = (dock ?? this.dock()).indexOf(a.address);
    return slot < 0 ? -1 : slot % 2;
  }

  // Who parks at the dock: idle and done ships, then the ones refuelling (compacting).
  dock(list = this.list()) {
    const parked = (a) => a.status === "idle" || a.status === "done";
    return [...list.filter(parked), ...list.filter((a) => a.status === "working" && !this.zone(this.act(a)))]
      .map((a) => a.address);
  }

  bounds(a, x, y) {
    const s = this.hulls.get(a.address) ?? HULLS[0];
    const row = this.dockRow(a);
    if (row >= 0) return { l: x - 16, t: y - 2, r: x + s.w + 25, b: y + s.h + 17 };
    const lines = a.status === "blocked" || this.act(a) ? 2 : 1;
    const badge = a.status === "blocked" || a.status === "done";
    const top = badge ? 24 : a.status === "working" ? overhang(s) : 0;
    return { l: x - 30, t: y - top, r: x + s.w + 30, b: y + s.h + 3 + lines * this.line() };
  }

  // A label line's height.
  line() {
    return LINE;
  }

  free(a, x, y) {
    const b = this.bounds(a, x, y);
    // Vertically retarget picks y inside the strip already; in the compact strip the tallest hull and
    // its label fill it exactly, so a check here would reject every spot.
    if (b.l < 0 || b.r > this.size.width) return false;
    for (const other of this.list()) {
      if (other.address === a.address) continue;
      const spot = this.spots.get(other.address);
      if (!spot) continue;
      const o = this.bounds(other, spot.x, spot.y);
      if (b.l < o.r + 5 && b.r + 5 > o.l && b.t < o.b + 5 && b.b + 5 > o.t) return false;
    }
    return true;
  }

  // tick: a new leg for everyone. Shooting ships (mining, testing) alternate: a leg to a new spot
  // with no shots, then a leg holding still while they fire.
  // first: the leg out of the dock (or a new ship's spot) ends at the latest in the strip's middle.
  retarget(only = null, tick = false, first = false) {
    for (const a of this.list()) {
      if (a.status !== "working" || (only && a.address !== only.address)) continue;
      const act = this.act(a);
      const z = this.zone(act);
      if (!z) continue;
      const spot = this.spots.get(a.address);
      if (tick && shooter(act) && spot) {
        const fire = !this.firing.get(a.address);
        this.firing.set(a.address, fire);
        if (fire) { this.place(a.address, spot.x, spot.y); continue; }
      }
      const { width: w, height: h } = this.size;
      const s = this.hulls.get(a.address) ?? HULLS[0];
      // Vertically: the leaned nose stays under the top edge, the label lines above the bottom one.
      const minY = overhang(s);
      const maxY = Math.max(minY, h - s.h - 3 - (act ? 2 : 1) * this.line());
      let lo = w * z[0], hi = w * (z[0] + z[1]);
      if (first) {
        hi = Math.min(hi, w / 2 - s.w / 2);
        lo = Math.min(lo, hi - w * 0.15);
      }
      let last = null, placed = false;
      for (let attempt = 0; attempt < 36; attempt++) {
        const x = Math.max(30, Math.min(Math.round(lo + (hi - lo) * this.random()), w - EDGE));
        const y = Math.round(minY + (maxY - minY) * this.random());
        last = [x, y];
        if (this.free(a, x, y)) {
          this.place(a.address, x, y);
          placed = true;
          break;
        }
      }
      // No free spot: still fly somewhere inside when there is no spot yet, the strip shrank under
      // the old one, or this is the first leg (it must leave the dock).
      if (!placed && last) {
        const old = this.spots.get(a.address);
        const out = old && (old.x > w - EDGE || old.y < minY || old.y > maxY);
        if (!old || out || first) this.place(a.address, ...last);
      }
    }
  }

  place(address, x, y) {
    const old = this.spots.get(address);
    const left = old ? (x < old.x - 8 ? true : x > old.x + 8 ? false : old.left) : false;
    this.spots.set(address, { x, y, left, dx: old ? x - old.x : 0, dy: old ? y - old.y : 0 });
  }

  // The lean a ship wants at `spot`: toward its target when mining or testing, along its leg when it
  // patrols, level otherwise. Rounded to the frames there are.
  aim(a, spot) {
    const act = this.act(a);
    if (a.status !== "working" || !spot || !this.zone(act)) return 0;
    const s = this.hull(a.address);
    let dx = spot.dx, dy = spot.dy;
    const c = this.cometAt(Date.now() + 300);
    if (c && c.x > 0 && c.x < this.size.width) { // everyone working turns to the comet while it passes
      dx = c.x - (spot.x + s.w / 2); dy = c.y - (spot.y + s.h / 2);
    } else if (shooter(act) && this.firing.get(a.address)) {
      const nose = { x: spot.x + s.w, y: spot.y + s.h / 2 }; // these face right
      let t = null;
      if (act.act === "test") t = this.drone(a.address);
      else {
        const rocks = ROCKS.map((_, i) => { const r = this.rock(i); return { x: r.x, y: r.y + r.size / 2 }; });
        const ahead = rocks.filter((r) => r.x > nose.x - 10);
        const pool = ahead.length ? ahead : rocks;
        t = pool.reduce((b, r) => (Math.hypot(r.x - nose.x, r.y - nose.y) < Math.hypot(b.x - nose.x, b.y - nose.y) ? r : b));
      }
      dx = t.x - nose.x; dy = t.y - nose.y;
    } else if (Math.hypot(dx, dy) < 8) return 0;
    const deg = (Math.atan2(-dy, Math.abs(dx)) * 180) / Math.PI;
    return Math.max(-TILT_MAX, Math.min(TILT_MAX, TILT_STEP * Math.round(deg / TILT_STEP)));
  }

  // Ships face the way they fly; holding still to shoot, they face right, toward the rocks and drones.
  facesLeft(act, spot) {
    return spot.left && !(shooter(act) && spot.dx === 0 && spot.dy === 0);
  }

  // One frame of turning: every ship one step closer to its lean, until all are there.
  turn(cx) {
    this.turning = null;
    let more = false;
    for (const [k, to] of this.tiltTo) {
      const cur = this.tilt.get(k) ?? 0;
      if (cur === to) continue;
      const next = cur + Math.sign(to - cur) * TILT_STEP;
      this.tilt.set(k, next);
      if (next !== to) more = true;
    }
    if (more) this.turning = cx.timer.after(TURN, (cx) => this.turn(cx));
    cx.notify();
  }

  // Where a ship goes for a status that doesn't patrol.
  rest(a, i, dock) {
    const w = this.size.width;
    if (this.compact) {
      const blocked = this.list().filter((x) => x.status === "blocked");
      if (a.status === "blocked") {
        const slot = blocked.findIndex((x) => x.address === a.address);
        return [Math.max(30, Math.min(162 + dock.length * 120 + slot * 112, w - EDGE)), 24];
      }
      return [162 + dock.indexOf(a.address) * 120, 26];
    }
    if (a.status === "blocked") { // two label lines under it: keep them inside the strip
      const low = this.size.height - this.hull(a.address).h - 33;
      return [Math.round(w * 0.22 + (hash(a.address) % 60)), Math.max(24, Math.min(14 + (i % 3) * 26, low))];
    }
    const slot = dock.indexOf(a.address);
    const h = this.hull(a.address).h;
    return [DOCK_X + slot * DOCK_PITCH, DOCK_ROWS[slot % 2] - Math.round(h / 2)];
  }

  // The agents to show: Herdr's plus their Kimi and agy children, or the demo fleet.
  list() {
    if (this.demo) return this.demoSky ? DEMO_SKY : this.demoFx ? DEMO_FX : DEMO;
    const list = agents();
    return [...list, ...childAgents(list)];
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
    // Just started patrolling (from the dock, blocked or refuelling): fly off now, not on the next tick.
    if (roams && (!this.spots.has(a.address) || !this.roaming.has(a.address))) {
      if (this.spots.has(a.address)) this.launched.set(a.address, Date.now());
      this.retarget(a, false, true);
    }
    if (roams) this.roaming.add(a.address); else this.roaming.delete(a.address);
    if (!roams || !this.spots.has(a.address)) {
      const [x, y] = roams
        ? [Math.round(this.size.width * (0.32 + (hash(a.address) % 30) / 100)), 8 + (i * 23) % Math.max(1, this.size.height - 70)]
        : this.rest(a, i, dock);
      const cur = this.spots.get(a.address);
      if (!cur || cur.x !== x || cur.y !== y) this.place(a.address, x, y);
    }
    const spot = this.spots.get(a.address);
    const { x, y } = spot;
    const left = this.facesLeft(act, spot);
    const lean = this.aim(a, spot);
    this.tiltTo.set(a.address, lean);
    if (!this.tilt.has(a.address)) this.tilt.set(a.address, lean);
    const tilt = this.tilt.get(a.address);
    const working = a.status === "working";
    const launch = Date.now() - (this.launched.get(a.address) ?? 0) < LAUNCH;
    if (!launch) this.launched.delete(a.address);
    const fly = launch ? { duration: LAUNCH, easing: "ease-in-out" } : { duration: TICK, easing: "ease-in-out" };
    const sfx = left ? "-l" : "";
    const dir = left ? -1 : 1;
    const front = left ? 0 : s.w; // the nose
    const mid = Math.round(s.h / 2) - 1;
    const t = theme();
    const period = 180 + (hash(a.address) % 5) * 20;
    const what = act?.act;

    const body = div().absolute().left(0).top(0).w(s.w).h(s.h);
    if (!this.calm) body.loop("top", { from: 0, to: working ? -BOB : -1, period: working ? 700 : 2400 + (hash(a.address) % 900) });

    // Engine: a flickering flame behind the hull.
    if (s.flame && (working || a.status === "blocked") && what !== "compact") {
      const fx = left ? s.w - 3 : -s.flame.w + 3;
      const fy = Math.round((s.h - s.flame.h) / 2);
      const fl = (n) => tilt
        ? image(`${ART}/tilt/flame-${s.kind}-${n}-${tiltName(tilt)}${sfx}.png`).absolute()
          .left(-TILT_PAD).top(-TILT_PAD).w(s.w + 2 * TILT_PAD).h(s.h + 2 * TILT_PAD)
        : image(`${ART}/flame-${s.flame.art ?? s.kind}-${n}${sfx}.png`).absolute().left(fx).top(fy).w(s.flame.w).h(s.flame.h);
      if (this.calm) body.child(fl(0));
      else body.child(frameA(fl(0), period)).child(frameB(fl(1), period));
    }

    body.child(tilt
      ? image(`${ART}/ships/${tintOf(a.app)}/ship-${s.kind}-${tiltName(tilt)}${sfx}.png`).absolute()
        .left(-TILT_PAD).top(-TILT_PAD).w(s.w + 2 * TILT_PAD).h(s.h + 2 * TILT_PAD)
      : image(`${ART}/ships/${tintOf(a.app)}/ship-${s.kind}${sfx}.png`).absolute().left(0).top(0).w(s.w).h(s.h));

    // Badges: red "!" blinks while it waits for you, gold check when it finished.
    const row = this.dockRow(a, dock);
    if (a.status === "blocked") {
      const badge = image(`${ART}/badge-alert.png`).absolute().left(Math.round(s.w / 2) - 10).top(-24).w(21).h(21);
      if (!this.calm) badge.loop("opacity", { from: -1, to: 2, period: 800, easing: "linear" });
      body.child(badge);
    } else if (a.status === "done") {
      // Docked: beside the hull on the right, so the rows can sit close; elsewhere above it.
      const bx = row < 0 ? Math.round(s.w / 2) - 10 : s.w + 3;
      const by = row < 0 ? -24 : Math.round((s.h - 21) / 2);
      const badge = image(`${ART}/badge-done.png`).absolute().left(bx).top(by).w(21).h(21);
      if (!this.calm) badge.loop("top", { from: by, to: by - (row < 0 ? 4 : 2), period: 1400 });
      body.child(badge);
    }

    // The hull color tells the agent, so the label is just the space; untinted agents keep their name.
    const name = TINT[a.app] ? a.space_name : `${LABEL[a.app] ?? a.app ?? "?"} · ${a.space_name}`;
    const doing = what && ACT_LABEL[this.lang][what];
    const detail = a.status === "blocked" ? STATUS_LABEL[this.lang].blocked : doing;
    const lw = row < 0 ? s.w + 60 : 2 * DOCK_PITCH - 6; // docked: as wide as the gap to the same-row neighbour
    const label = div().absolute().left(Math.round((s.w - lw) / 2)).top(s.h + 3).w(lw)
      .flex().flex_col().items_center()
      .text_size(10).text_color(a.focused ? C.gold : t.dim)
      .child(div().truncate().child(name));
    if (detail) label.child(div().truncate().text_color(a.status === "blocked" ? C.red : C.gold).child(detail));

    return div().id(`ship-${a.address}`).absolute().left(x).top(y).w(s.w).h(s.h)
      .transition("left", fly)
      .transition("top", fly)
      .tooltip(`${a.space_name} / ${a.tab_name}: ${a.title || a.app || ""} (${a.status}${what ? `, ${what}` : ""})`)
      .on_click(() => { if (!this.demo) run(a.kid ? "terminal.peek" : "agent.focus", { terminal: a.address }); })
      .child(body).child(label);
  }

  render(cx) {
    const list = this.list();
    this.watch(cx, list);
    this.saved = { ...(this.demo ? {} : shared(HULL_KEY) ?? {}), ...this.mine };
    for (const k of this.dropped) delete this.saved[k];
    this.savedDirty = false;
    for (const k of [...this.roaming]) if (!list.some((a) => a.address === k)) this.roaming.delete(k);
    for (const map of [this.spots, this.launched, this.hulls, this.sessions]) {
      for (const k of [...map.keys()]) if (!list.some((a) => a.address === k)) map.delete(k);
    }
    for (const k of [...this.tried]) if (!list.some((a) => a.address === k)) this.tried.delete(k);
    // A Claude ship needs its session before it is drawn for long: read the hook's file once, even idle.
    if (!checking() && !this.demo && list.some((a) => a.app === "claude-code" && !this.tried.has(a.address))) this.poll(cx);

    const w = this.size.width;
    const dock = this.dock(list);

    const rocks = ROCKS.map((_, i) => {
      const r = this.rock(i);
      const rock = image(`${ART}/rock-${r.n}.png`).absolute().left(r.x - r.size / 2).top(r.y).w(r.size).h(r.size);
      if (!this.calm) rock.loop("top", { from: r.y, to: r.y + (i % 2 ? 4 : -4), period: 3800 + i * 700 });
      return rock;
    });

    // Target drones for testing ships: fixed in the strip, the shots fly to them.
    const drones = list.filter((a) => this.act(a)?.act === "test").map((a) => {
      const d = this.drone(a.address);
      const drone = div().id(`drone-${a.address}`).absolute().left(d.x - 7).top(d.y - 7).w(14).h(14)
        .border_2().border_color(C.cream).rounded(7)
        .child(div().absolute().left(3).top(3).w(4).h(4).bg(C.gold));
      if (!this.calm) drone.loop("opacity", { from: 0.45, to: 1, period: 900 });
      return drone;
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
    for (const k of [...this.tiltTo.keys()]) if (!list.some((a) => a.address === k)) { this.tiltTo.delete(k); this.tilt.delete(k); }
    const turning = [...this.tiltTo].some(([k, to]) => this.tilt.get(k) !== to);
    if (turning && !this.turning && !checking()) this.turning = cx.timer.after(TURN, (cx) => this.turn(cx));
    if (this.savedDirty && !checking() && !this.demo) {
      const saved = this.saved;
      const now = Date.now();
      for (const [k, v] of Object.entries(saved)) if (now - (v.seen ?? 0) > HULL_KEEP) delete saved[k];
      cx.spawn(async () => { setShared(HULL_KEY, saved); }); // not during render: it re-renders every mod
    }

    return div().id("root").relative().size_full().overflow_hidden().bg("#2f1f28")
      .on_size_change((size, cx) => { this.size = unzoom(size); this.setTime(this.timeNow(), cx); this.retarget(); cx.notify(); })
      .child(image(`${ART}/band.png`).absolute().left(0).top(0).w(Math.max(2700, w)).h(H))
      .children(this.tint())
      .children(this.stars.map((st) => {
        const x = 3 * Math.round((st.fx * w) / 3);
        const p = { from: st.high, to: st.low, period: st.period, easing: "ease-in-out" };
        const star = st.sparkle
          ? div().absolute().left(x - 3).top(st.y - 3).w(9).h(9)
            .child(div().absolute().left(3).top(0).w(3).h(9).bg(st.color))
            .child(div().absolute().left(0).top(3).w(9).h(3).bg(st.color))
          : div().absolute().left(x).top(st.y).w(st.size).h(st.size).bg(st.color);
        if (!this.calm) star.loop("opacity", p);
        return star;
      }))
      .child(this.farPlanet())
      .children(this.sky?.veil ? [veil(`sky-${this.sky.n}`, w, this.size.height, this.sky.go)] : [])
      .children(this.sky ? this.sky.parts.map((p) => particle(p, this.sky.go)) : [])
      .children(this.sky ? this.sky.embers.map((e) => ember(e, this.sky.go)) : [])
      .children(this.sky?.body ? [this.sky.body(this.sky.go)] : [])
      .children(this.time.front ? [] : [this.moon()])
      .children([...new Set([this.prevFrame, this.time.frame])].map((f) => // an image is blank until it loads
        image(`${ART}/station/station-${String(f).padStart(2, "0")}.png`).absolute().left(this.compact ? -86 : -114)
          .top(this.compact ? -54 : -60).w(this.compact ? 186 : 246).h(this.compact ? 186 : 246)))
      .children(this.calm ? [] : [div().absolute().left(this.compact ? 48 : 63).top(this.compact ? 64 : 96).w(3).h(3).bg(C.gold)
        .loop("opacity", { from: 0, to: 1, period: 1600 })])
      .children(this.time.front ? [this.moon()] : [])
      .children(rocks)
      .children(drones)
      .children(escorts)
      .children(this.fx.map((p) => particle(p, this.fxGo)))
      .children(ships)
      .children(this.sky ? this.sky.front.map((p) => particle(p, this.sky.go)) : []);
  }
}

// pixel-flotilla: a strip of space under the terminals where every agent is a pixel ship.
// Each agent gets a random hull when it first shows up (cruiser, interceptor, saucer, shuttle),
// different from the others' while there are enough; it keeps it while it stays.
// working: patrols; blocked: holds with a red "!"; done: at the station with a gold "?";
// idle: docked, dimmed. Click a ship to show its agent.
// Claude Code agents with the pixel-flotilla hook (integrations/claude-code in the repo) act out
// what they do: think, scan (read), build (edit), run (bash), test, web, compact; plus subagent drones.
// Labels are English, or Polish when the system language is Polish (FLOTILLA_LANG=en|pl forces one).
// Layout props {"demo": true} show a made-up fleet in every state, for screenshots.

import { View, div, image } from "gpui-kit";
import { agents, run, theme, checking, readTextFile, home, exec, props } from "herdr";

const ART = "mods/pixel-flotilla/art";
const H = 108; // the strip's height, matches the layout block and band.png
const TICK = 2600; // how often working ships pick a new spot (ms); also their flight time
const POLL = 1000; // activity files, only while a Claude agent works
const FRESH = 15 * 60 * 1000; // older activity is ignored

const HULLS = [
  { kind: "claude", w: 54, h: 27, flame: { w: 9, h: 9 } }, // cruiser
  { kind: "kimi", w: 48, h: 21, flame: { w: 9, h: 9 } }, // interceptor
  { kind: "agy", w: 48, h: 18, glow: { w: 42, h: 6 } }, // saucer
  { kind: "other", w: 36, h: 15, flame: { w: 6, h: 9 } }, // shuttle
];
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

const ROCKS = [
  // [image, size, x as share of the field, y]
  [0, 60, 0.94, 20], [3, 48, 0.83, 52], [1, 42, 0.72, 8], [2, 30, 0.88, 4], [4, 24, 0.66, 70],
];

const SHOOT = false; // laser bolts while building; off at the person's request
const SCENE_FX = false; // effects around a working ship (radar, beams, target, waves, dots); off for now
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
    this.demo = !!p.demo; // props {"demo": true}: a made-up fleet in every state, for screenshots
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
    this.hulls = new Map(); // address -> hull, drawn at random on first sight
    this.stars = makeStars(TWINKLE);
    this.acts = new Map(); // address -> activity from the hook
    this.rnd = 1;
    this.timer = null;
    this.poller = null;
    this.reading = false;
  }

  // Slow timers, only while needed: retargeting while someone works, the activity poll while Claude works.
  watch(cx, list) {
    if (checking()) return;
    const working = list.some((a) => a.status === "working");
    const claude = list.some((a) => a.status === "working" && a.app === "claude-code");
    if (working && !this.timer) this.timer = cx.timer.every(TICK, (cx) => { this.retarget(); cx.notify(); });
    else if (!working && this.timer) { this.timer.cancel(); this.timer = null; }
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
    const s = this.acts.get(a.address);
    return s && s.act !== "done" ? s : null;
  }

  // Where in the strip a working ship roams, by what it does.
  zone(act) {
    switch (act?.act) {
      case "think": case "web": return [0.18, 0.18];
      case "scan": return [0.22, 0.25];
      case "run": return [0.5, 0.08]; // close to the rocks: mining
      case "compact": return null; // at the station
      default: return [0.3, 0.32];
    }
  }

  retarget() {
    for (const a of this.list()) {
      if (a.status !== "working") continue;
      const z = this.zone(this.act(a));
      if (!z) continue;
      const x = Math.round(this.size.width * (z[0] + z[1] * this.random()));
      const y = Math.round(10 + (H - 46) * this.random());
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
    if (a.status === "working") return [120, 40]; // compacting: refuelling at the station
    const slot = dock.indexOf(a.address);
    return [132 + Math.floor(slot / 2) * 96 + (slot % 2) * 48, slot % 2 ? 62 : 28]; // room for a badge above
  }

  // The agents to show: Herdr's, or the demo fleet.
  list() {
    return this.demo ? DEMO : agents();
  }

  // A random hull, kept while the agent stays; one nobody else flies while there are free ones.
  hull(address) {
    let h = this.hulls.get(address);
    if (!h) {
      const taken = new Set(this.hulls.values());
      const free = HULLS.filter((x) => !taken.has(x));
      const pool = free.length ? free : HULLS;
      h = pool[Math.floor(Math.random() * pool.length)];
      this.hulls.set(address, h);
    }
    return h;
  }

  ship(a, i, dock) {
    const s = this.hull(a.address);
    const act = this.act(a);
    const roams = a.status === "working" && this.zone(act);
    if (!roams || !this.spots.has(a.address)) {
      const [x, y] = roams
        ? [Math.round(this.size.width * (0.32 + (hash(a.address) % 30) / 100)), 12 + (i * 23) % (H - 46)]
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

    // Engine: a flickering flame behind the hull, or the saucer's glow underneath.
    if (s.flame && (working || a.status === "blocked") && what !== "compact") {
      const fx = left ? s.w - 3 : -s.flame.w + 3;
      const fy = Math.round((s.h - s.flame.h) / 2);
      const fl = (n) => image(`${ART}/flame-${s.kind}-${n}${sfx}.png`).absolute().left(fx).top(fy).w(s.flame.w).h(s.flame.h);
      body.child(frameA(fl(0), period)).child(frameB(fl(1), period));
    }
    if (s.glow) {
      const gl = (n) => image(`${ART}/glow-agy-${n}.png`).absolute().left(3).top(s.h).w(s.glow.w).h(s.glow.h);
      const p = working ? period * 2 : 900;
      body.child(frameA(gl(0), p)).child(frameB(gl(1), p));
    }

    body.child(image(`${ART}/ship-${s.kind}${sfx}.png`).absolute().left(0).top(0).w(s.w).h(s.h));

    // What it does, from the hook (Claude), or plain lasers for any working ship without one.
    if (working && SCENE_FX) for (const el of this.scene(what, act, s, { dir, front, mid, left })) body.child(el);

    // Subagents: little drones circling the ship.
    const subs = Math.min(4, act?.subs ?? 0);
    for (let k = 0; k < subs; k++) {
      const p = 1500 + k * 370;
      body.child(div().absolute().w(4).h(4).bg(C.gold)
        .loop("left", { from: -10 - k * 3, to: s.w + 6 + k * 3, period: p })
        .loop("top", { from: -8 - k * 2, to: s.h + 4 + k * 2, period: p * 0.53 }));
    }

    // Trouble: three failed tools in a row and the ship smokes.
    if ((act?.err ?? 0) >= 3) {
      for (let k = 0; k < 3; k++) {
        body.child(div().absolute().left(Math.round(s.w / 2) - 6 + k * 5).w(3).h(3).bg(C.red)
          .loop("top", { from: 2, to: -16, period: 900 + k * 200, easing: "ease-out" })
          .loop("opacity", { from: 1.4, to: -0.4, period: 900 + k * 200, easing: "linear" }));
      }
    }

    // Badges: red "!" blinks while it waits for you, gold "?" when it finished.
    if (a.status === "blocked") {
      body.child(image(`${ART}/badge-alert.png`).absolute().left(Math.round(s.w / 2) - 10).top(-24).w(21).h(21)
        .loop("opacity", { from: -1, to: 2, period: 800, easing: "linear" }));
    } else if (a.status === "done") {
      body.child(image(`${ART}/badge-done.png`).absolute().left(Math.round(s.w / 2) - 10).top(-24).w(21).h(21)
        .loop("top", { from: -24, to: -28, period: 1400 }));
    }

    const name = `${LABEL[a.app] ?? a.app ?? "?"} · ${a.space_name}`;
    const label = div().absolute().left(-30).top(s.h + (s.glow ? 7 : 3)).w(s.w + 60).flex().justify_center()
      .text_size(10).text_color(a.focused ? t.foreground : t.dim)
      .child(what && ACT_LABEL[this.lang][what] ? `${name} · ${ACT_LABEL[this.lang][what]}` : name);

    return div().id(`ship-${a.address}`).absolute().left(x).top(y).w(s.w).h(s.h)
      .transition("left", { duration: TICK, easing: "ease-in-out" })
      .transition("top", { duration: TICK, easing: "ease-in-out" })
      .opacity(a.status === "idle" ? 0.6 : 1)
      .tooltip(`${a.space_name} / ${a.tab_name}: ${a.title || a.app || ""} (${a.status}${what ? `, ${what}` : ""})`)
      .on_click(() => { if (!this.demo) run("agent.focus", { terminal: a.address }); })
      .child(body).child(label);
  }

  // The effects in front of a working ship.
  scene(what, act, s, { dir, front, mid, left }) {
    const out = [];
    const bolts = (n, reach) => {
      for (let k = 0; k < n; k++) {
        const p = 900 + k * 240;
        out.push(div().absolute().top(mid + (k % 2 ? 2 : -2)).w(8).h(2).bg(C.gold)
          .loop("left", { from: front + dir * 2 - (left ? 8 : 0), to: front + dir * reach, period: p, easing: "linear" })
          .loop("opacity", { from: 2.2, to: -1.2, period: p, easing: "linear" }));
      }
    };
    switch (what) {
      case "think": // dots above the hull
        out.push(div().absolute().left(Math.round(s.w / 2) - 10).top(-16).w(20).text_size(12).text_color(C.cream)
          .frames(["·", "··", "···", " ··", "  ·"], 260));
        break;
      case "scan": { // a radar sweep in front of the nose
        const x0 = left ? -96 : s.w + 4;
        out.push(div().absolute().left(x0).top(-6).w(92).h(s.h + 12).bg("#eee1b414").rounded(3));
        out.push(div().absolute().top(-6).w(2).h(s.h + 12).bg(C.cream)
          .loop("left", { from: x0, to: x0 + 90, period: 1100, easing: "linear" })
          .loop("opacity", { from: 1, to: 0.2, period: 1100, easing: "linear" }));
        break;
      }
      case "run": { // a mining beam, ore flowing back to the ship
        const x0 = left ? -72 : s.w + 2;
        out.push(div().absolute().left(x0).top(mid).w(70).h(2).bg(C.gold)
          .loop("opacity", { from: 0.35, to: 1, period: 260, easing: "linear" }));
        for (let k = 0; k < 2; k++) {
          out.push(div().absolute().top(mid - 1 + k * 2).w(3).h(3).bg(C.cream)
            .loop("left", { from: front + dir * 70, to: front, period: 700 + k * 230, easing: "linear" })
            .loop("opacity", { from: -1, to: 2, period: 700 + k * 230, easing: "linear" }));
        }
        break;
      }
      case "test": { // a target drone; the last result shows as a light on it
        const tx = left ? -128 : s.w + 112;
        const res = act?.test && Date.now() - act.test.t < 30_000 ? (act.test.ok ? C.green : C.red) : C.cream;
        out.push(div().absolute().left(tx).top(mid - 6).w(14).h(14).border_2().border_color(res).rounded(7)
          .loop("opacity", { from: 0.4, to: 1, period: 500 }));
        break;
      }
      case "web": // signal waves from the nose
        out.push(div().absolute().left(left ? -34 : s.w + 4).top(mid - 8).w(30).text_size(13).text_color(C.gold)
          .frames(left ? ["(", "((", "(((", ""] : [")", "))", ")))", ""], 220));
        break;
      case "compact": // refuelling: a beam up to the station
        out.push(div().absolute().left(-24).top(mid).w(24).h(2).bg(C.gold)
          .loop("opacity", { from: 0.2, to: 1, period: 600 }));
        break;
      default: // build, or a working agent without the hook: just flies (lasers switched off for now)
        if (SHOOT) bolts(2, 150);
    }
    return out;
  }

  render(cx) {
    const list = this.list();
    this.watch(cx, list);
    for (const map of [this.spots, this.hulls]) {
      for (const k of [...map.keys()]) if (!list.some((a) => a.address === k)) map.delete(k);
    }

    const w = this.size.width;
    const dock = list.filter((a) => a.status === "idle" || a.status === "done").map((a) => a.address);
    const fieldX = w * 0.62;

    const rocks = ROCKS.map(([n, size, fx, y], i) =>
      image(`${ART}/rock-${n}.png`).absolute().left(Math.round(fieldX + (w - fieldX) * (fx - 0.62) / 0.38) - size / 2).top(y).w(size).h(size)
        .loop("top", { from: y, to: y + (i % 2 ? 4 : -4), period: 3800 + i * 700 }));

    return div().id("root").relative().size_full().overflow_hidden().bg("#2f1f28")
      .on_size_change((size, cx) => { this.size = size; cx.notify(); })
      .child(image(`${ART}/band.png`).absolute().left(0).top(0).w(2700).h(H))
      .child(image(`${ART}/station.png`).absolute().left(14).top(9).w(102).h(90))
      .child(div().absolute().left(62).top(51).w(6).h(6).bg(C.gold)
        .loop("opacity", { from: 0, to: 1, period: 1600 }))
      .children(this.stars.map((st) => {
        const x = 3 * Math.round((st.fx * w) / 3);
        const p = { from: st.high, to: st.low, period: st.period, easing: "ease-in-out" };
        if (!st.sparkle) return div().absolute().left(x).top(st.y).w(st.size).h(st.size).bg(st.color).loop("opacity", p);
        return div().absolute().left(x - 3).top(st.y - 3).w(9).h(9).loop("opacity", p)
          .child(div().absolute().left(3).top(0).w(3).h(9).bg(st.color))
          .child(div().absolute().left(0).top(3).w(9).h(3).bg(st.color));
      }))
      .children(rocks)
      .children(list.map((a, i) => this.ship(a, i, dock)));
  }
}

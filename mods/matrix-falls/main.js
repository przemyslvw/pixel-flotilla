// matrix-falls: a waterfall of code under the terminals, with the active agents standing in it.
// Every agent that is up to something is a figure in a suit and dark glasses, half dissolved in the
// code: its own stream runs behind it and the nearest water in front, all in the falls' green.
// working: the stream falls, faster or slower by what the agent does, and the glasses glint;
// One of the crew is a woman with a mass of black curls: whoever came when there was none.
// blocked: the stream turns red and freezes, a "!" blinks; done: a slow green stream and a check;
// idle: not in the falls at all. Click a figure to show its agent.
// Kimi or agy started by another agent with `hc run` reports no status, so it isn't in agents(): it stands
// in the falls while its terminal lives, and a click peeks at its terminal.
// Claude Code agents with the pixel-flotilla hook (integrations/claude-code in the repo) also tell what
// they do (thinking, reading...), and their subagents show as copies behind the figure.
// Labels are English, or Polish when the system language is Polish (FLOTILLA_LANG=en|pl forces one).
// Layout props: {"demo": true} a made-up crew in every state, {"calm": true} nothing moves,
// {"lang": "en"|"pl"}, {"colors": true} figures and streams in their agent's color (Claude orange,
// Codex teal, Kimi light blue, agy blue, others lime).

import { View, div, image, PathBuilder, Background } from "gpui-kit";
import { agents, terminals, run, theme, checking, readTextFile, home, exec, props, settings } from "herdr";
import { sheet, falling, CELL_W, CELL_H } from "./falls.js";

const ART = "mods/matrix-falls/art";
const H = 108; // the strip's height, as in the layout
const ROWS = Math.ceil(H / CELL_H);
const STEPS = 18; // frames until a drop comes round; more than ROWS, so columns also run dry
const POLL = 1000; // activity files, only while a Claude agent works
const FRESH = 15 * 60 * 1000; // older activity is ignored
const SLOT = 126; // an agent's stream at most; narrower when the falls get crowded
const GAP = 8;
const SIDE = 30; // the soft edge of an agent's stream
const FIG = { w: 60, h: 54 }; // the men; art/agent-*
const WOMAN = { w: 91, h: 63 }; // wider, for her hair; art/woman-*
const LINE = 15;
const MOVE = { duration: 900, easing: "ease-in-out" };
const DROP = { duration: 700, easing: "ease-out" };

const NIGHT = "#030a06";
const LABEL_COLOR = "#a9e8bd";
const DOING_COLOR = "#3fbf6d";
// The falls: three sheets at their own pace, the slower the dimmer, so the near water runs faster.
// Each repeats after its own number of columns, so together they never look tiled.
const WATER = [
  { cols: 41, ms: 170, share: 0.75, seed: 11, colors: { head: "#1f7a3f", body: "#125029", tail: "#0b321a" } },
  { cols: 37, ms: 110, share: 0.5, seed: 23, colors: { head: "#7dffa6", body: "#1fa84e", tail: "#11602d" } },
  { cols: 53, ms: 70, share: 0.28, seed: 37, colors: { head: "#eafff0", body: "#35f07a", tail: "#1a8f45" } },
];
const FOAM = { cols: 47, ms: 90, share: 0.8, seed: 51, colors: { head: "#eafff0", body: "#8dffb3", tail: "#2fc266" } };

const TINT = { "claude-code": "claude", codex: "codex", "kimi-code": "kimi", antigravity: "agy" };
const STREAM = { // head, body, tail
  claude: { head: "#fff0e4", body: "#ff8a4c", tail: "#8a4522" },
  codex: { head: "#eafffa", body: "#3fe0c0", tail: "#1c7363" },
  kimi: { head: "#ffffff", body: "#5cb8ff", tail: "#2a5f8a" },
  agy: { head: "#e6edff", body: "#4d86ff", tail: "#28478a" },
  other: { head: "#f3ffe9", body: "#8fe84a", tail: "#477824" },
  blocked: { head: "#ffe0e0", body: "#ff4d5e", tail: "#8a2430" },
  done: { head: "#eafff0", body: "#35f07a", tail: "#1a7a3c" },
  mono: { head: "#eafff0", body: "#35f07a", tail: "#1a8f45" },
};
const tintOf = (app) => TINT[app] ?? "other";
const LABEL = { "claude-code": "Claude", "kimi-code": "Kimi", antigravity: "agy" };
const ACT_LABEL = {
  en: { think: "thinking", scan: "reading", build: "editing", run: "running", test: "testing", web: "browsing", compact: "compacting" },
  pl: { think: "myśli", scan: "czyta", build: "edytuje", run: "uruchamia", test: "testuje", web: "przegląda", compact: "kompaktuje" },
};
const STATUS_LABEL = {
  en: { blocked: "needs you", done: "done", working: "working" },
  pl: { blocked: "czeka na Ciebie", done: "gotowe", working: "pracuje" },
};
// How fast a working agent's stream falls, ms per row.
const PACE = { think: 150, scan: 80, build: 70, run: 55, test: 55, web: 110, compact: 210 };
const PACE_ANY = 85;
const PACE_DONE = 260;

// The demo crew (props {"demo": true}): neutral names, every state; the idle one stays out of the falls.
const DEMO = [
  { address: "demo-1", app: "claude-code", status: "working", space_name: "api", act: "build", subs: 2 },
  { address: "demo-2", app: "kimi-code", status: "working", space_name: "web", act: "test" },
  { address: "demo-3", app: "antigravity", status: "blocked", space_name: "docs" },
  { address: "demo-4", app: "claude-code", status: "done", space_name: "infra" },
  { address: "demo-5", app: "codex", status: "working", space_name: "search", act: "think" },
  { address: "demo-6", app: "codex", status: "idle", space_name: "shell" },
].map((a) => ({ tab_name: "1", title: "", ...a }));

const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

// Child terminals running an agent CLI that reports no status: named <cmd>-* or with <cmd> in argv.
const KID_APPS = [
  { cmd: "kimi", app: "kimi-code" },
  { cmd: "agy", app: "antigravity" },
].map((k) => ({ ...k, name: new RegExp(`^${k.cmd}-`), argv: new RegExp(`(^|[\\s/;&|(])${k.cmd}(\\s|$)`) }));
const kidApp = (t) => KID_APPS.find((k) => k.name.test(t.name ?? "") || (t.argv ?? []).some((s) => k.argv.test(String(s))));

function childKids(list) {
  const known = new Set(list.map((a) => a.address));
  const kids = [];
  for (const t of terminals()) {
    if (t.state !== "live" || !t.parent || known.has(t.address)) continue;
    const k = kidApp(t);
    if (!k) continue;
    const parent = list.find((a) => a.address === t.parent);
    kids.push({ address: t.address, app: k.app, status: "working", kid: true, focused: false,
      space_name: parent?.space_name ?? k.cmd, tab_name: parent?.tab_name ?? "", title: t.name || k.cmd });
  }
  return kids;
}

// A rectangle fading from `from` to `to`: top to bottom, or left to right with angle 90.
function fade(from, to, angle = 180) {
  const rect = PathBuilder.fill().move_to("0%", "0%").line_to("100%", "0%").line_to("100%", "100%")
    .line_to("0%", "100%").close().build();
  return window.paint_path(rect, Background.linear_gradient(angle, from, to)).absolute().left(0).top(0).size_full();
}

export default class MatrixFalls extends View {
  init(_props, cx) {
    const p = props() ?? {};
    this.demo = !!p.demo;
    this.calm = !!p.calm;
    this.mono = !p.colors;
    this.lang = p.lang === "pl" ? "pl" : "en";
    if (!checking() && !p.lang) {
      cx.spawn(async (cx) => {
        try {
          const r = await exec("sh", ["-c", 'printf %s "${FLOTILLA_LANG:-${LC_ALL:-${LC_MESSAGES:-$LANG}}}"']);
          this.lang = /^pl/i.test(r.stdout.trim()) ? "pl" : "en";
          cx.notify();
        } catch {}
      });
    }
    this.width = 1200;
    this.acts = new Map(); // address -> activity from the hook
    this.landed = new Set(); // agents already in the falls: a new one is drawn above the strip first
    this.woman = null; // the address of the agent drawn as the woman
    this.landing = false;
    this.poller = null;
    this.reading = false;
    this.water = null; // the falls' frames, made once
    this.streams = new Map(); // "seed:cols" -> an agent's frames
  }

  // Agents with something going on: Herdr's plus their Kimi and agy children, without the idle ones.
  list() {
    const all = this.demo ? DEMO : agents();
    return [...all, ...(this.demo ? [] : childKids(all))].filter((a) => ["working", "blocked", "done"].includes(a.status));
  }

  act(a) {
    if (a.status !== "working") return null;
    if (this.demo) return { act: a.act, subs: a.subs ?? 0 };
    const s = this.acts.get(a.address);
    return s && s.act !== "done" ? s : null;
  }

  watch(cx, list) {
    if (checking() || this.demo) return;
    const claude = list.some((a) => a.status === "working" && a.app === "claude-code");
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
          // only what is drawn: the file changes with every tool call
          s = s && Date.now() - (s.t ?? 0) <= FRESH ? { act: s.act, subs: s.subs ?? 0 } : null;
          const old = this.acts.get(a.address) ?? null;
          if (JSON.stringify(old) === JSON.stringify(s)) continue;
          changed = true;
          if (s) this.acts.set(a.address, s); else this.acts.delete(a.address);
        }
      } finally { this.reading = false; }
      if (changed) cx.notify();
    });
  }

  waterfall() {
    this.water ??= {
      sheets: WATER.map((l) => sheet(l.cols, ROWS, { seed: l.seed, steps: STEPS, share: l.share })),
      foam: sheet(FOAM.cols, 1, { seed: FOAM.seed, steps: 7, share: FOAM.share, min: 2, max: 4 }),
    };
    const across = (frames, l, rows) => Array.from({ length: Math.ceil(this.width / (l.cols * CELL_W)) }, (_, i) =>
      falling(frames, l.cols, rows, this.calm ? 0 : l.ms, l.colors, i * l.cols * CELL_W)).flat();
    const foam = div().absolute().left(0).top(H - CELL_H).w(this.width).h(CELL_H).overflow_hidden().opacity(0.7)
      .children(across(this.water.foam, FOAM, 1));
    const mist = div().absolute().left(0).top(H - 40).w(this.width).h(40).child(fade("#35f07a00", "#35f07a38"));
    if (!this.calm) mist.loop("opacity", { from: 0.55, to: 1, period: 3600 });
    const water = WATER.map((l, i) => across(this.water.sheets[i], l, ROWS));
    const front = water.pop();
    return { front, back: [
      ...water.flat(),
      div().absolute().left(0).top(0).w(this.width).h(26).child(fade("#030a06d0", "#030a0600")), // out of the dark, over the lip
      mist, foam,
    ] };
  }

  stream(address, cols) {
    const seed = hash(address);
    const key = `${seed}:${cols}`;
    let s = this.streams.get(key);
    if (!s) this.streams.set(key, (s = sheet(cols, ROWS, { seed, steps: 14, share: 0.95, min: 6, max: 12 })));
    return s;
  }

  figure(who, tint, w, h) {
    const img = (n) => image(`${ART}/${who}-${tint}-${n}.png`).absolute().left(0).top(0).w(w).h(h);
    const glint = img(1);
    // A swing far past 0..1 is clamped: dark glasses most of the time, a short glint
    if (!this.calm) glint.loop("opacity", { from: -5, to: 1.4, period: 3400, easing: "linear" });
    return [img(0), ...(this.calm ? [] : [glint])];
  }

  agent(a, i, count) {
    const t = theme();
    const pitch = this.width / count;
    const w = Math.round(Math.max(FIG.w, Math.min(SLOT, pitch - GAP)));
    const x = Math.round(pitch * (i + 0.5) - w / 2);
    const she = a.address === this.woman;
    const who = she ? "woman" : "agent", fig = she ? WOMAN : FIG;
    const act = this.act(a);
    const blocked = a.status === "blocked", done = a.status === "done", working = a.status === "working";
    const tint = this.mono ? "mono" : tintOf(a.app);
    const colors = STREAM[blocked ? "blocked" : this.mono ? "mono" : done ? "done" : tint];
    const pace = this.calm || blocked ? 0 : done ? PACE_DONE : PACE[act?.act] ?? PACE_ANY;
    const cols = Math.floor(w / CELL_W);

    const stream = div().absolute().left(0).top(0).w(w).h(H).overflow_hidden()
      // the falls behind go dark, softly at the sides
      .child(div().absolute().left(0).top(0).w(SIDE).h(H).child(fade(`${NIGHT}00`, `${NIGHT}80`, 90)))
      .child(div().absolute().left(SIDE).top(0).w(w - 2 * SIDE).h(H).bg(`${NIGHT}80`))
      .child(div().absolute().left(w - SIDE).top(0).w(SIDE).h(H).child(fade(`${NIGHT}80`, `${NIGHT}00`, 90)))
      .child(div().absolute().left(Math.floor((w - cols * CELL_W) / 2)).top(0).w(cols * CELL_W).h(H)
        .children(falling(this.stream(a.address, cols), cols, ROWS, pace, colors)))
      .child(div().absolute().left(SIDE).top(H - 50).w(w - 2 * SIDE).h(50).child(fade(`${NIGHT}00`, `${NIGHT}b0`)));

    const fx = Math.round((w - fig.w) / 2), fy = H - 2 * LINE - 4 - fig.h;
    // Subagents: copies of the agent behind it, left and right in turn, as many as fit.
    const subs = Math.min(4, act?.subs ?? 0);
    const copies = Array.from({ length: subs }, (_, k) => {
      const side = k % 2 ? 1 : -1, far = 1 + (k >> 1);
      const cw = Math.round(fig.w * 2 / 3), ch = Math.round(fig.h * 2 / 3);
      return div().absolute().left(Math.round(w / 2 - cw / 2 + side * (18 + far * 14))).top(fy + fig.h - ch).w(cw).h(ch)
        .opacity(far === 1 ? 0.35 : 0.22).children(this.figure(who, tint, cw, ch));
    }).reverse();

    const body = div().absolute().left(fx).top(fy).w(fig.w).h(fig.h).opacity(she ? 0.95 : blocked ? 0.8 : 0.7).children(this.figure(who, blocked ? "blocked" : tint, fig.w, fig.h));
    if (working && !this.calm) body.loop("top", { from: fy, to: fy - 2, period: 1500 + (hash(a.address) % 500) });

    const badge = (color, text) => div().absolute().left(fx + fig.w - 6).top(fy - 6).w(16).h(16).rounded(3).bg(color).opacity(blocked ? 1 : 0.6)
      .flex().items_center().justify_center().text_size(12).font_bold().text_color(NIGHT).child(text);
    const mark = blocked ? badge(colors.body, "!") : done ? badge(colors.body, "✓") : null;
    if (blocked && !this.calm) mark.loop("opacity", { from: -1, to: 2, period: 800, easing: "linear" });

    // The color tells the agent, so the label is just the space; untinted agents keep their name.
    const name = TINT[a.app] && !this.mono ? a.space_name : `${LABEL[a.app] ?? a.app ?? "?"} · ${a.space_name}`;
    const doing = ACT_LABEL[this.lang][act?.act] ?? STATUS_LABEL[this.lang][a.status];
    const line = (text, color) => div().w(w).h(LINE).flex().justify_center().line_height(`${LINE}px`)
      .child(div().max_w(w - 6).truncate().text_color(color).child(text));
    // A dark pool behind the text only, soft at the top and the sides, so the water in front doesn't cross it.
    const pool = [[0, 24, `${NIGHT}00`, `${NIGHT}d8`], [24, w - 48, `${NIGHT}d8`, `${NIGHT}d8`], [w - 24, 24, `${NIGHT}d8`, `${NIGHT}00`]]
      .map(([l, pw, from, to]) => div().absolute().left(l).top(0).w(pw).h(2 * LINE + 2).child(fade(from, to, 90)));
    const label = div().absolute().left(0).top(H - 2 * LINE - 2).w(w).h(2 * LINE + 2).flex().flex_col().text_size(11)
      .children(pool)
      .child(line(name, a.focused ? t.accent : LABEL_COLOR))
      .child(line(doing, blocked ? colors.body : this.mono ? DOING_COLOR : colors.body));

    const here = this.landed.has(a.address);
    // Two boxes moving as one: the figure under the nearest water, its label and the click above it.
    const box = (id) => div().id(`${id}-${a.address}`).absolute().left(x).top(here ? 0 : -H).w(w).h(H)
      .transition("left", MOVE).transition("top", DROP);
    const under = box("figure").child(stream).children(copies).child(body);
    const over = box("agent").cursor_pointer()
      .tooltip(`${a.space_name} / ${a.tab_name}: ${a.title || a.app || ""} (${a.status}${act?.act ? `, ${act.act}` : ""})`)
      .on_click(() => { if (!this.demo) run(a.kid ? "terminal.peek" : "agent.focus", { terminal: a.address }); })
      .children(mark ? [mark] : []).child(label);
    return { under, over };
  }

  // Who is the woman: kept while she is in the falls, then the next newcomer, so nobody changes in place.
  cast(list) {
    if (list.some((a) => a.address === this.woman)) return;
    const fresh = list.filter((a) => !this.landed.has(a.address));
    this.woman = fresh.length ? fresh[Math.floor(Math.random() * fresh.length)].address : null;
  }

  // New agents are drawn above the strip once, then let go: they come down with the water.
  land(cx, list) {
    const ids = new Set(list.map((a) => a.address));
    for (const k of [...this.landed]) if (!ids.has(k)) this.landed.delete(k);
    if (checking() || this.calm) { for (const k of ids) this.landed.add(k); return; }
    if (this.landing || ![...ids].some((k) => !this.landed.has(k))) return;
    this.landing = true;
    cx.timer.after(60, (cx) => {
      this.landing = false;
      for (const a of this.list()) this.landed.add(a.address);
      cx.notify();
    });
  }

  render(cx) {
    const list = this.list();
    this.watch(cx, list);
    this.cast(list); // before land(), which marks the newcomers
    this.land(cx, list);
    const falls = this.waterfall();
    const crew = list.map((a, i) => this.agent(a, i, list.length));
    if (this.streams.size > 60) this.streams.clear();
    return div().id("root").relative().size_full().overflow_hidden().bg(NIGHT)
      // the reported size is in zoomed px, everything drawn here is zoomed once more
      .on_size_change((size, cx) => { this.width = size.width / (Number(settings()?.zoom) || 1); cx.notify(); })
      .children(falls.back)
      .children(crew.map((c) => c.under))
      .children(falls.front)
      .children(crew.map((c) => c.over));
  }
}

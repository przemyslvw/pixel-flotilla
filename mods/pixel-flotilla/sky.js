// pixel-flotilla sky events: something crosses the strip on the quarter hour (local time).
//
// :00 a burning comet: the sky flashes as it comes in, it sheds sparks, and it sinks behind the home
// planet. main.js makes the fleet react: working ships turn to it, ships holding still to shoot fire at
// it (fx.js), docked ships blink. :15 and :45 a shooting star, :30 a small meteor shower.
// Like fx.js: every piece is mounted at its start and sent on its way GO ms later, so native
// transitions move it. The only timers are the one waiting for the next quarter and, while the comet
// flies, a slow re-render so the ships' lean follows it.

import { div } from "gpui-kit";
import { GO } from "./fx.js";

export const QUARTER = 15 * 60 * 1000;
export const COMET = 6500; // ms for the comet's head to cross the strip
const EMBERS = 2800; // ms the last embers on its path outlive the comet
const STAR = 2400; // ms for a shooting star

const C = {
  white: "#fff6dc", cream: "#eee1b4", gold: "#dcb860", orange: "#e08a4e", red: "#d97a6c", smoke: "#7a5a69",
};

// Ms until the next local quarter hour.
export function untilQuarter(now = Date.now()) {
  const local = now - new Date(now).getTimezoneOffset() * 60_000;
  return QUARTER - (local % QUARTER);
}

// The event for a timer that fired at `now`: the quarter it belongs to, or null when it fired too
// late to count (the machine slept through it).
export function due(now = Date.now()) {
  const until = untilQuarter(now);
  const at = until < 3000 ? now + until : QUARTER - until < 60_000 ? now - (QUARTER - until) : null;
  if (at == null) return null;
  const m = new Date(at).getMinutes();
  return m === 0 ? "comet" : m === 30 ? "shower" : "star";
}

// A dot on a straight path, as fx.js's particle() draws it; its size is centred on the path.
const streak = (id, a, b, s, d, dur, color, o, fadeAt, fade) => ({
  id, kind: "dot", x0: a.x - s / 2, y0: a.y - s / 2, x1: b.x - s / 2, y1: b.y - s / 2, s0: 0, s1: s,
  o0: o, o1: fadeAt == null ? o : 0, d, dur, ease: "linear",
  fadeAt: fadeAt ?? d + dur - 10, fade: fade ?? 20, color,
});

// The comet: { parts, veil, life, pos(ms) } with ms counted from when its head starts moving.
// opts.calm: no flash and no sparks.
export function comet(w, h, rnd, id, opts = {}) {
  const a = { x: w + 140, y: 4 };
  const b = { x: -70, y: Math.round(h * 0.6) }; // ends behind the home planet
  const pos = (t) => {
    const f = Math.max(0, Math.min(1, t / COMET));
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  };
  const parts = [], embers = [];
  // Sparks dropped where the head is, drifting back and down while they go out.
  if (!opts.calm) {
    for (let t = 300, i = 0; t < COMET - 400; t += 240, i++) {
      const p = pos(t);
      const q = { x: p.x + 10 + rnd() * 16, y: p.y + 4 + rnd() * 10 };
      const s = rnd() < 0.25 ? 6 : 3;
      parts.push(streak(`${id}-s${i}`, p, q, s, GO + t, 900, [C.gold, C.orange, C.red, C.white][i % 4], 1, GO + t + 250, 650));
    }
    // Embers: scattered along the path, they hang on after the comet is gone, barely drifting
    // apart in any direction (no gravity in space); the last are gone within EMBERS ms of it leaving.
    const N = 60;
    for (let i = 0; i < N; i++) {
      const t = Math.round(COMET * (0.08 + 0.86 * (i + rnd() * 0.6) / N));
      const c = pos(t), p = { x: c.x + (rnd() - 0.5) * 10, y: c.y + (rnd() - 0.5) * 16 };
      const q = { x: p.x + (rnd() - 0.5) * 8, y: p.y + (rnd() - 0.5) * 8 };
      // Each starts going out soon after it is born and is gone 1.6-3 s later, so the trail dims
      // behind the comet: the oldest embers darkest, the newest still bright.
      const out = GO + t + 200 + Math.round(rnd() * 400), fade = 1400 + Math.round(rnd() * 1000);
      embers.push({ id: `${id}-e${i}`, x0: p.x, y0: p.y, x1: q.x, y1: q.y, d: GO + t,
        dur: out + fade - (GO + t), fadeAt: out, fade,
        cross: i % 3 === 0, color: [C.gold, C.white, C.orange, C.cream][i % 4],
        period: 300 + Math.round(rnd() * 500), lo: -0.4 + rnd() * 0.5 });
    }
  }
  // The head with its tail, flown as one piece: at a until GO ms after mounting (go), then to b.
  const slope = (a.y - b.y) / (a.x - b.x); // the tail trails back up the path
  const body = (go) => {
    const p = go ? b : a;
    const el = div().id(`${id}-comet`).absolute().left(p.x).top(p.y).w(0).h(0)
      .transition("left", { duration: COMET, easing: "linear" })
      .transition("top", { duration: COMET, easing: "linear" });
    const f0 = tail(TAIL_A, slope), f1 = tail(TAIL_B, slope);
    if (opts.calm) el.child(f0);
    else el.child(f0.loop("opacity", { from: -6, to: 7, period: FLICKER, easing: "linear" }))
      .child(f1.loop("opacity", { from: 7, to: -6, period: FLICKER, easing: "linear" }));
    return el.child(div().absolute().left(-6).top(-6).w(12).h(12).bg(C.white));
  };
  return { parts, embers, body, veil: !opts.calm, pos, life: GO + COMET + (opts.calm ? 600 : EMBERS + 200) };
}

// The comet's tail: a ship's engine flame (tools/gen_sprites.py FLAMES), only long. Two frames swapped
// like the engines' (main.js frameA/frameB). Each row: [start column, length] in 3 px cells from the
// head; rows run from the top edge to the bottom, the middle one is the core. Ends go ragged.
const TAIL_A = [[3, 10], [1, 22], [0, 40], [1, 26], [4, 12]];
const TAIL_B = [[2, 7], [1, 17], [0, 33], [1, 20], [3, 9]];
const FLICKER = 200; // ms for both frames, as fast as the engines

// Cells colored by how far back they are, the edges one step cooler than the core, like the flames'
// white heart in a gold rim. Runs of one color on one line are one element.
const HUES = [C.white, C.cream, C.gold, C.orange, C.red, C.smoke];
function tail(rows, slope) {
  const el = div().absolute().left(0).top(0).w(0).h(0);
  const longest = Math.max(...rows.map(([s, n]) => s + n));
  const mid = (rows.length - 1) / 2;
  rows.forEach(([start, n], r) => {
    const edge = Math.abs(r - mid);
    let run = null;
    const flush = () => { if (run) el.child(div().absolute().left(run.x).top(run.y).w(run.w).h(3).bg(run.c)); run = null; };
    for (let c = start; c < start + n; c++) {
      const f = c / longest;
      const k = Math.min(HUES.length - 1, Math.floor(f * 5.2) + Math.round(edge));
      const x = 3 * c, y = 3 * Math.round((3 * (r - mid) + x * slope) / 3) - 1;
      if (run && run.c === HUES[k] && run.y === y) run.w += 3;
      else { flush(); run = { x, y, w: 3, c: HUES[k] }; }
    }
    flush();
  });
  return el;
}

// One meteor from a to b in `dur` ms, leaving at d: n pixels on the line `lag` ms apart (at these
// speeds 2-3 px, so they overlap into a streak), white head, cream then gold tail, going out over
// the last 30% of its way. Returns the pixels and when the last one is gone.
function meteor(id, a, b, d, dur, n, lag) {
  const parts = [];
  for (let k = 0; k < n; k++) {
    const f = k / (n - 1);
    const color = f < 0.15 ? C.white : f < 0.4 ? C.cream : C.gold;
    const start = GO + d + k * lag;
    parts.push(streak(`${id}-${k}`, a, b, k === 0 ? 6 : 3, start, dur, color, 1 - 0.88 * f,
      start + Math.round(dur * 0.7), Math.round(dur * 0.3)));
  }
  return { parts, end: GO + d + n * lag + dur };
}

// :15 and :45, a shooting star: a long, shallow streak across a good part of the strip, 2.4 s.
export function shootingStar(w, h, rnd, id) {
  const dir = rnd() < 0.5 ? -1 : 1;
  const len = 520 + rnd() * 200;
  const a = { x: w * (dir < 0 ? 0.55 + rnd() * 0.4 : 0.05 + rnd() * 0.4), y: 3 + rnd() * h * 0.2 };
  const b = { x: a.x + dir * len, y: a.y + len * (0.07 + rnd() * 0.04) };
  const m = meteor(id, a, b, 0, STAR, 22, 12);
  return { parts: m.parts, veil: false, pos: null, life: m.end + 200 };
}

// :30, a small meteor shower: 4-6 short, steeper streaks from the same side, one after another
// over about 3 s, each ~1 s.
export function shower(w, h, rnd, id) {
  const dir = rnd() < 0.5 ? -1 : 1;
  const count = 4 + Math.floor(rnd() * 3);
  const parts = [];
  let end = 0;
  for (let i = 0; i < count; i++) {
    const len = 180 + rnd() * 140;
    const span = (i + rnd()) / count; // spread across the strip, in order
    const x = w * (dir < 0 ? 0.95 - span * 0.75 : 0.05 + span * 0.75);
    const a = { x, y: 2 + rnd() * h * 0.3 };
    const b = { x: x + dir * len, y: a.y + len * (0.22 + rnd() * 0.1) };
    const m = meteor(`${id}-m${i}`, a, b, Math.round(i * 520 + rnd() * 220), 900 + Math.round(rnd() * 300), 12, 10);
    parts.push(...m.parts);
    end = Math.max(end, m.end);
  }
  return { parts, veil: false, pos: null, life: end + 200 };
}

// Docked ships blink their lights three times when the comet comes: spots are their hulls' boxes.
export function blinks(hulls, id) {
  const out = [];
  hulls.forEach(({ x, y, w, h }, i) => {
    for (let k = 0; k < 3; k++) {
      const d = GO + 500 + i * 90 + k * 420;
      const p = { x: x + w - 6, y: y + Math.round(h / 2) };
      out.push({ id: `${id}-b${i}-${k}`, kind: "dot", centred: true, x0: p.x, y0: p.y, x1: p.x, y1: p.y,
        s0: 0, s1: 9, o0: 1, o1: 0, d, dur: 320, color: C.gold });
    }
  });
  return out;
}

// The comet's flash over the sky behind everything: on at once, fading out.
export function veil(id, w, h, go) {
  return div().id(`${id}-veil`).absolute().left(0).top(0).w(w).h(h).bg(C.white)
    .opacity(go ? 0 : 0.16).transition("opacity", { duration: 1400, easing: "ease-out" });
}

// An ember (comet()'s embers): pops up at d, drifts from (x0, y0) to (x1, y1) until dur, flickers
// like a coal, and goes out at fadeAt over fade. Every third is a little cross like the sparkling
// stars, the rest 6 px squares. Three layers, because one element has one opacity: showing up,
// going out, flickering.
export function ember(e, go) {
  const d = Math.max(0, e.d - GO);
  const move = { duration: e.dur, delay: d, easing: "linear" };
  const glow = div().absolute().left(0).top(0).w(9).h(9)
    .loop("opacity", { from: e.lo, to: 1.4, period: e.period, easing: "ease-in-out" });
  if (e.cross) glow.child(div().absolute().left(3).top(0).w(3).h(9).bg(e.color))
    .child(div().absolute().left(0).top(3).w(9).h(3).bg(e.color));
  else glow.child(div().absolute().left(2).top(2).w(6).h(6).bg(e.color));
  const out = div().absolute().left(0).top(0).w(9).h(9).opacity(go ? 0 : 1)
    .transition("opacity", { duration: e.fade, delay: Math.max(0, e.fadeAt - GO), easing: "linear" })
    .child(glow);
  return div().id(e.id).absolute().left(Math.round((go ? e.x1 : e.x0) - 4)).top(Math.round((go ? e.y1 : e.y0) - 4))
    .w(9).h(9).opacity(go ? 1 : 0)
    .transition("opacity", { duration: 16, delay: d, easing: "linear" })
    .transition("left", move).transition("top", move)
    .child(out);
}

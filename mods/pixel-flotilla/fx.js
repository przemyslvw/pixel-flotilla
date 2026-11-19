// pixel-flotilla effects: particles that live in the strip, not on the hull.
//
// On every tick (when working ships pick a new spot) each ship emits a batch of particles for the
// next TICK ms. A particle is mounted at its start, and GO ms later the view sets its end state, so
// native transitions (with per-particle delays) carry it from there: once fired, nothing follows the
// ship. Where the ship is at any moment of its flight comes from its path (from -> to, ease-in-out),
// so a puff appears where the ship really is when it is born. No timer animates anything.

import { div } from "gpui-kit";

export const GO = 60; // ms between mounting a batch and starting its transitions

const C = {
  cream: "#eee1b4", gold: "#dcb860", white: "#fff6dc", red: "#d97a6c", green: "#a9b56e",
  smoke: "#7a5a69", air: "#a8b6dc",
};

const ease = (t) => t * t * (3 - 2 * t); // close to GPUI's ease-in-out

// A small seeded generator per batch, so a batch looks the same on its two renders.
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
}

// The ship's box at `ms` into the flight.
function at(ship, ms, tick) {
  const f = ease(Math.max(0, Math.min(1, ms / tick)));
  return { x: ship.from.x + (ship.to.x - ship.from.x) * f, y: ship.from.y + (ship.to.y - ship.from.y) * f };
}
// Nose and tail follow the lean (ship.tilt, degrees, nose up > 0): the frames turn about the hull's centre.
const end = (ship, p, k) => {
  const r = ((ship.tilt ?? 0) * Math.PI) / 180, half = ship.hull.w / 2;
  return { x: p.x + half + k * (ship.left ? -1 : 1) * Math.cos(r) * half, y: p.y + ship.hull.h / 2 - k * Math.sin(r) * half };
};
const nose = (ship, p) => end(ship, p, 1);
const tail = (ship, p) => end(ship, p, -1);
const centre = (ship, p) => ({ x: p.x + ship.hull.w / 2, y: p.y + ship.hull.h / 2 });

/**
 * The particles for one tick.
 * ships: [{ key, act, hull, from, to, left, err, test, tilt, shoot }]  (from/to: the hull's top-left)
 * world: { w, tick, rocks: [{x, y, r}], drone(key) -> {x, y}, planet: x of its right limb,
 *          comet: null, or (ms into this batch) -> the comet's head {x, y}, or null when it is gone }
 */
export function emit(ships, world, seed) {
  const out = [];
  const rnd = rng(seed);
  const end = world.tick - 120; // everything has faded before the next batch replaces it
  const add = (p) => {
    const fadeEnd = (p.fadeAt ?? p.d) + (p.fade ?? p.dur);
    if (p.d < 0 || p.d + p.dur > end || fadeEnd > end) return;
    out.push({ id: `fx-${seed}-${out.length}`, ...p });
  };
  // A dot that pops up at `d` and drifts to (x1, y1) while it fades.
  const dot = (x0, y0, x1, y1, d, dur, color, size = 3, o0 = 1) =>
    add({ kind: "dot", x0, y0, x1, y1, s0: 0, s1: size, o0, o1: 0, d, dur, color,
      fadeAt: d + Math.round(dur * 0.45), fade: Math.round(dur * 0.55) });
  // A shot from a to b leaving at d; returns when it lands (or null when it doesn't fit the batch).
  // A laser streak: 10 pixels on the same line, 3 ms apart, so at 0.9 px/ms they overlap into a ~27 px
  // beam at any angle (elements can't be rotated). White tip, `color` body, a fading gold tail.
  const BEAM = [[C.white, 1], [C.white, 1], [null, 1], [null, 1], [null, 1], [null, 0.9],
    [C.gold, 0.8], [C.gold, 0.65], [C.gold, 0.45], [C.gold, 0.25]];
  const bolt = (a, b, d, color = C.cream) => {
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const dur = Math.max(120, Math.round(dist / 0.9));
    if (d + dur + 300 > end) return null;
    BEAM.forEach(([c, o], k) => {
      const lag = k * 3;
      add({ kind: "dot", x0: a.x, y0: a.y - 1.5, x1: b.x, y1: b.y - 1.5, s0: 0, s1: 3, o0: o, o1: 0,
        d: d + lag, dur, ease: "linear", fadeAt: d + lag + dur - 10, fade: 20, color: c ?? color });
    });
    return d + dur;
  };
  const burst = (p, d, n, reach, colors, dur = 420) => {
    for (let k = 0; k < n; k++) {
      const ang = rnd() * Math.PI * 2;
      const r = reach * (0.5 + rnd() * 0.5);
      dot(p.x, p.y, p.x + Math.cos(ang) * r, p.y + Math.sin(ang) * r * 0.7, d, dur, colors[k % colors.length]);
    }
  };
  const flash = (p, d, color, size = 14, dur = 300) =>
    add({ kind: "dot", x0: p.x, y0: p.y, x1: p.x, y1: p.y, s0: 2, s1: size, o0: 1, o1: 0, d, dur, color, centred: true });

  // Where to aim from `from`, at `t`, to hit the comet: where its head will be when the shot lands.
  const atComet = (from, t) => {
    let land = t, p = null;
    for (let i = 0; i < 3; i++) {
      p = world.comet(land);
      if (!p) return null;
      land = t + Math.max(120, Math.round(Math.hypot(p.x - from.x, p.y - from.y) / 0.9));
    }
    return p;
  };

  for (const ship of ships) {
    const moving = Math.hypot(ship.to.x - ship.from.x, ship.to.y - ship.from.y) > 8;
    const back = ship.left ? 1 : -1; // away from the nose

    // Exhaust: puffs dropped behind the hull while it flies; they stay where they were dropped.
    if (moving && ship.hull.flame && ship.act !== "compact") {
      for (let k = 0; k < 6; k++) {
        const t = 120 + k * 380;
        const p = tail(ship, at(ship, t, world.tick));
        dot(p.x, p.y - 1, p.x + back * 8, p.y - 1 + (rnd() - 0.5) * 4, t, 650, k % 2 ? C.gold : C.cream, 3, 0.8);
      }
    }

    // The comet (sky.js) is passing: ships holding still to shoot fire at it instead of their target.
    let salute = false;
    if (world.comet && ship.shoot) {
      for (const t of [80, 900, 1700]) {
        const from = nose(ship, at(ship, t, world.tick));
        const p = atComet(from, t);
        if (!p || p.x < from.x - 10 || p.x < 10 || p.x > world.w - 10 || p.y < 2) continue; // ahead, on screen
        const land = bolt(from, p, t, C.gold);
        if (land == null) continue;
        salute = true;
        flash(p, land, C.white, 16, 200);
        burst(p, land, 4, 16, [C.gold, C.white], 420);
      }
    }

    if (!salute) switch (ship.act) {
      case "think": // motes rising from the bridge, left behind on the way
        for (const t of [200, 750, 1300]) {
          const p = at(ship, t, world.tick);
          const x = p.x + ship.hull.w / 2 + (rnd() - 0.5) * 12;
          dot(x, p.y - 3, x + (rnd() - 0.5) * 4, p.y - 19, t, 1000, C.cream);
        }
        break;
      case "scan": { // sonar pings that open where they were sent; a lock on a rock now and then
        for (const t of [0, 1250]) {
          const c = centre(ship, at(ship, t, world.tick));
          add({ kind: "ring", x0: c.x, y0: c.y, x1: c.x, y1: c.y, s0: 0, s1: 78, o0: 0.9, o1: 0, d: t, dur: 1050,
            ease: "ease-out", color: C.cream });
        }
        if (world.rocks.length && rnd() < 0.6) {
          const r = world.rocks[Math.floor(rnd() * world.rocks.length)];
          add({ kind: "lock", x0: r.x, y0: r.y, x1: r.x, y1: r.y, s0: r.r * 2 + 10, s1: r.r * 2 + 10, o0: 1, o1: 0,
            d: 300, fadeAt: 900, fade: 900, dur: 1, color: C.cream });
        }
        break;
      }
      case "build": // welding sparks spat out under the hull, three times per leg
        for (const t of [350, 1200, 2000]) {
          const p = at(ship, t, world.tick);
          burst({ x: p.x + ship.hull.w * (0.35 + rnd() * 0.3), y: p.y + ship.hull.h }, t, 4, 16, [C.gold, C.white], 380);
        }
        break;
      case "run": { // mining: shots at the nearest rock ahead; chips fly off where they hit
        if (!ship.shoot) break; // shots only while it holds still
        const n0 = nose(ship, at(ship, 0, world.tick));
        const ahead = world.rocks.filter((r) => r.x > n0.x - 10);
        const pool = ahead.length ? ahead : world.rocks;
        if (!pool.length) break;
        const rock = pool.reduce((b, r) => (Math.hypot(r.x - n0.x, r.y - n0.y) < Math.hypot(b.x - n0.x, b.y - n0.y) ? r : b));
        for (const t of [80, 1000]) {
          const from = nose(ship, at(ship, t, world.tick));
          const dx = rock.x - from.x, dy = rock.y - from.y, dist = Math.hypot(dx, dy) || 1;
          const hit = { x: rock.x - (dx / dist) * rock.r * 0.7, y: rock.y - (dy / dist) * rock.r * 0.7 };
          const land = bolt(from, hit, t, C.gold);
          if (land == null) continue;
          flash(hit, land, C.gold, 12, 260);
          burst(hit, land, 3, 18, [C.cream, C.gold], 520);
        }
        break;
      }
      case "test": { // one shot at the target drone; it lights green or red with the last result
        if (!ship.shoot) break; // shots only while it holds still
        const drone = world.drone(ship.key);
        const from = nose(ship, at(ship, 200, world.tick));
        const land = bolt(from, drone, 200);
        if (land == null) break;
        const color = ship.test === true ? C.green : ship.test === false ? C.red : C.cream;
        flash(drone, land, color, 26, 420);
        if (ship.test === false) burst(drone, land, 5, 20, [C.red, C.smoke], 520);
        break;
      }
      case "web": // packets from deep space that meet the ship where it will be
        for (const a of [900, 1600, 2300]) {
          const p = nose(ship, at(ship, a, world.tick));
          const travel = 700;
          const sx = Math.min(world.w + 4, p.x + 520), sy = Math.max(4, Math.min(100, p.y + (rnd() - 0.5) * 60));
          add({ kind: "dot", x0: sx, y0: sy, x1: p.x, y1: p.y - 1, s0: 0, s1: 3, o0: 1, o1: 0, d: a - travel, dur: travel,
            ease: "linear", fadeAt: a - 20, fade: 30, color: C.gold });
        }
        break;
      case "compact": { // refuelling: drops from the planet's air to the ship parked beside it
        const p = at(ship, 0, world.tick);
        const to = { x: p.x - 2, y: p.y + ship.hull.h / 2 };
        for (let k = 0; k < 4; k++) {
          const t = k * 600;
          add({ kind: "dot", x0: world.planet, y0: to.y - 1 + (rnd() - 0.5) * 10, x1: to.x, y1: to.y - 1, s0: 0, s1: 3,
            o0: 1, o1: 0, d: t, dur: 520, ease: "ease-in", fadeAt: t + 500, fade: 30, color: k % 2 ? C.air : C.cream });
        }
        break;
      }
    }

    // Trouble: three failed tools in a row and the ship trails smoke.
    if ((ship.err ?? 0) >= 3) {
      for (let k = 0; k < 4; k++) {
        const t = k * 560;
        const p = at(ship, t, world.tick);
        const x = p.x + ship.hull.w / 2 + (rnd() - 0.5) * 8;
        add({ kind: "dot", x0: x, y0: p.y, x1: x + back * 10, y1: p.y - 14, s0: 0, s1: 5, o0: 0.9, o1: 0, d: t, dur: 1100,
          color: k % 2 ? C.red : C.smoke });
      }
    }
  }
  return out;
}

// One particle, at its start (go = false) or on its way to the end (go = true).
export function particle(p, go) {
  const d = Math.max(0, p.d - GO);
  const move = { duration: p.dur, delay: d, easing: p.ease ?? "ease-out" };
  const fade = { duration: p.fade ?? p.dur, delay: Math.max(0, (p.fadeAt ?? p.d) - GO), easing: "linear" };
  const x = go ? p.x1 : p.x0, y = go ? p.y1 : p.y0, s = go ? p.s1 : p.s0;
  const o = go ? p.o1 : p.o0;

  if (p.kind === "lock") { // four corner brackets around a rock
    const h = s / 2, L = 7;
    const el = div().id(p.id).absolute().left(x - h).top(y - h).w(s).h(s).opacity(o).transition("opacity", fade);
    for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      el.child(div().absolute().left(cx ? s - L : 0).top(cy ? s - 2 : 0).w(L).h(2).bg(p.color));
      el.child(div().absolute().left(cx ? s - 2 : 0).top(cy ? s - L : 0).w(2).h(L).bg(p.color));
    }
    return el;
  }

  const ring = p.kind === "ring";
  const centred = ring || p.centred;
  // Dots pop up at their delay: they are mounted with no size, and grow in 16 ms when their time comes.
  const grow = centred ? move : { duration: 16, delay: d, easing: "linear" };
  const el = div().id(p.id).absolute()
    .left(centred ? x - s / 2 : x).top(centred ? y - s / 2 : y).w(s).h(s).opacity(o)
    .transition("left", move).transition("top", move)
    .transition("width", grow).transition("height", grow)
    .transition("opacity", fade);
  return ring ? el.border_2().border_color(p.color).rounded(40) : el.bg(p.color);
}

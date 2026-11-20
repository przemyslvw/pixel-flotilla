// pixel-flotilla time of day: the home planet turns once a day with the real Earth (UTC) and
// a moon in its real phase orbits it (local clock).
//
// The planet: art/station/station-NN.png, FRAMES frames of one turn (tools/gen_sprites.py
// PLANET_FRAMES) of the real Earth, picked by the UTC time of day: the meridian where it is noon
// now is the one under the sun. The sun stays put (upper right), the surface moves left to right
// under it, big cities light up on the night side.
// The moon: art/moon/moon-N.png, 8 phases from the mean synodic month counted from a known new
// moon (good to about half a day, plenty for 8 frames). It rides a tilted ellipse over the
// visible slice of the planet: it comes in from the strip's left edge in front of the planet,
// is lowest at its transit (local noon at new moon, midnight at full moon, like the real one),
// and sets behind the planet's limb. The back half is drawn under the planet, which hides it.
// The far planet: art/far-planet.png, a dim ringed planet behind everything but the stars,
// crossing the strip right to left once a local day on a shallow arc: at the right edge at
// midnight, highest in the middle at noon, gone past the left edge (behind the home planet)
// before the next midnight. Its x reads as the time of day.
// The sky's tint: the sun's altitude for the date and a place (PLACE, central Poland, or props
// "lat"/"lon") gives a warm glow rising from the strip's bottom edge around sunrise (rose) and
// sunset (orange), and a darker sky at night, under the stars so they stand out. Day is untouched.
// Props {"demo": "time"}: a day every DEMO_DAY ms and a lunar month every DEMO_MONTH days.

export const FRAMES = 48;
const DAY = 24 * 3600 * 1000;
export const SYNODIC = 29.530588853; // days
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14); // a known new moon
export const DEMO_DAY = 20_000;
const DEMO_MONTH = 4; // demo days per lunar month, so the phases change while you watch
export const MOON = 27; // the moon sprite's size (7 px disc and its outline on a 9 px grid, x3)
export const FAR = { w: 51, h: 33 }; // the far planet's sprite
const FAR_ARC = { full: { high: 6, low: 36 }, compact: { high: 3, low: 24 } }; // its top at noon and at midnight

// Where the moon rides: the ellipse's centre, half axes and how many px the right end lifts.
// Its left end is past the strip's edge, its right end at the planet's limb, short of the dock.
const ORBIT = {
  full: { cx: 54, cy: 56, a: 68, b: 24, lift: 10 },
  compact: { cx: 40, cy: 40, a: 52, b: 16, lift: 6 },
};

export const PLACE = { lat: 52, lon: 19 }; // where the sun is reckoned unless props say otherwise
const GLOW = { dawn: "#d97a6c", dusk: "#e08a4e", max: 0.34 }; // sky.js's red and orange
const NIGHT = { color: "#120a10", max: 0.4 };

const local = (t) => t - new Date(t).getTimezoneOffset() * 60_000;
const wrap = (v, m) => ((v % m) + m) % m; // a modulo that stays positive, also for a clock set back

// The clock at real time `t`: { t, day: share of the local day 0..1, utc: share of the UTC day,
// age: moon's age in days }.
export function clock(t = Date.now()) {
  const day = wrap(local(t), DAY) / DAY;
  const utc = wrap(t, DAY) / DAY;
  const age = wrap((t - NEW_MOON) / DAY, SYNODIC);
  return { t, day, utc, age };
}

// A clock that runs fast from where the real one stands at `start`; its `t` runs a day per DEMO_DAY.
export function demoClock(start, t = Date.now()) {
  const base = clock(start);
  const days = (t - start) / DEMO_DAY;
  return { t: start + days * DAY, day: wrap(base.day + days, 1), utc: wrap(base.utc + days, 1), age: wrap(base.age + (days * SYNODIC) / DEMO_MONTH, SYNODIC) };
}

const RAD = Math.PI / 180;

// The sun at time `t` (ms) seen from `place`: { alt: degrees above the horizon, east: before noon }.
// A low-precision solar position (about a degree), plenty for a tint.
export function sun(t, place = PLACE) {
  const d = t / DAY - 10957.5; // days since J2000.0
  const g = (357.529 + 0.98560028 * d) * RAD;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const e = (23.439 - 0.00000036 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / RAD;
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = 18.697374558 + 24.06570982441908 * d; // hours
  const ha = ((((gmst * 15 + place.lon - ra) % 360) + 540) % 360) - 180; // -180..180, < 0 before noon
  const lat = place.lat * RAD;
  const alt = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha * RAD)) / RAD;
  return { alt, east: ha < 0 };
}

// The tint for the sun's altitude: a glow peaking 2 degrees below the horizon and gone at 6 above
// and 10 below, and the night's darkness from 4 degrees below to full at 14 below. Rounded, so the
// minute timer re-renders only when the tint visibly moves.
export function tint(s) {
  const r = (v) => Math.round(v * 50) / 50;
  const glow = Math.max(0, 1 - Math.abs(s.alt + 2) / 8);
  const night = Math.min(1, Math.max(0, (-s.alt - 4) / 10));
  return { glow: r(glow * GLOW.max), glowColor: s.east ? GLOW.dawn : GLOW.dusk, night: r(night * NIGHT.max) };
}
export const NIGHT_COLOR = NIGHT.color;

export const planetFrame = (c) => wrap(Math.floor(c.utc * FRAMES), FRAMES);
export const moonPhase = (c) => wrap(Math.round((c.age / SYNODIC) * 8), 8);

// The moon's top left in the strip and whether it is on the near side (drawn over the planet).
export function moonSpot(c, compact) {
  const o = compact ? ORBIT.compact : ORBIT.full;
  const transit = 0.5 + c.age / SYNODIC; // share of the day when it is lowest and nearest
  const phi = 2 * Math.PI * (c.day - transit);
  const s = Math.sin(phi), co = Math.cos(phi);
  const x = o.cx + o.a * s, y = o.cy + o.b * co - o.lift * s;
  const grid = (v) => 3 * Math.round((v - MOON / 2) / 3);
  return { x: grid(x), y: grid(y), front: co > 0 };
}

// The far planet's top left in a strip `w` px wide.
export function farSpot(c, w, compact) {
  const arc = compact ? FAR_ARC.compact : FAR_ARC.full;
  const x = w - c.day * (w + FAR.w);
  const y = arc.high + (arc.low - arc.high) * (1 - Math.sin(Math.PI * c.day));
  return { x: 3 * Math.round(x / 3), y: 3 * Math.round(y / 3) };
}

// Everything the strip draws from the clock, as one flat value: a render is needed only when it changes.
export function timeState(c, w, compact, place = PLACE) {
  const m = moonSpot(c, compact);
  const f = farSpot(c, w, compact);
  const k = tint(sun(c.t, place));
  return { frame: planetFrame(c), phase: moonPhase(c), x: m.x, y: m.y, front: m.front, farX: f.x, farY: f.y,
    glow: k.glow, glowColor: k.glowColor, night: k.night };
}

export const sameTime = (a, b) => !!a && !!b && Object.keys(a).every((k) => a[k] === b[k]);

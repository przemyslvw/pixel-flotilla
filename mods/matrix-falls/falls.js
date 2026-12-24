// matrix-falls: the falling code itself, as frames of text.
//
// Native loops only swing there and back, so nothing can fall with them. `.frames()` can: a block of
// falls is one text element per shade, and each frame is the whole block one row further down. It
// runs without the script and jumps from cell to cell. Shades of one block share the frame time and the app's
// one clock, so they stay in step.

import { div } from "gpui-kit";

export const FONT = "Matrix Falls Kana"; // fonts/, made by tools/gen_matrix.py; its glyphs sit on letters and digits
export const CELL_W = 9; // a glyph's cell at FONT_SIZE
export const CELL_H = 12;
const FONT_SIZE = 12;
const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

// Frames for `cols` x `rows` cells, one list per shade: the drop's head, its bright body, its fading tail.
// `share` of the columns carry a drop; every drop comes round after `steps` frames. Herdr interrupts a
// render that computes for too long, so keep a sheet small: wide falls repeat one.
export function sheet(cols, rows, { seed, steps, share = 1, min = 5, max = 12 }) {
  const r = rng(seed);
  for (let i = 0; i < 5; i++) r();
  const drops = Array.from({ length: cols }, () => ({
    on: r() < share, phase: Math.floor(r() * steps), len: min + Math.floor(r() * (max - min + 1)),
  }));
  const glyphs = Array.from({ length: rows * cols }, () => Math.floor(r() * CHARS.length));
  const shades = ["head", "body", "tail"];
  const out = { head: [], body: [], tail: [] };
  for (let k = 0; k < steps; k++) {
    const grid = {};
    for (const s of shades) grid[s] = Array.from({ length: rows }, () => new Array(cols).fill(" "));
    for (let x = 0; x < cols; x++) {
      const d = drops[x];
      if (!d.on) continue;
      const head = (d.phase + k) % steps;
      for (let age = 0; age <= d.len; age++) { // rows behind the head, only the lit cells
        const y = (head - age + steps) % steps;
        if (y >= rows) continue;
        // a glyph mostly stays where it is lit; one in seven keeps changing
        const g = glyphs[y * cols + x];
        grid[age === 0 ? "head" : age <= d.len * 0.45 ? "body" : "tail"][y][x] = CHARS[(g % 7 ? g : g + k * 5) % CHARS.length];
      }
    }
    for (const s of shades) out[s].push(grid[s].map((l) => l.join("").trimEnd()).join("\n"));
  }
  return out;
}

// The elements of a sheet, stacked, `x` px from the parent's left. ms 0: standing still.
export function falling(frames, cols, rows, ms, colors, x = 0) {
  return ["tail", "body", "head"].map((s) => {
    const el = div().absolute().left(x).top(0).w((cols + 1) * CELL_W).h(rows * CELL_H)
      .font_family(FONT).text_size(FONT_SIZE).line_height(`${CELL_H}px`).whitespace_nowrap().text_color(colors[s]);
    return ms ? el.frames(frames[s], ms) : el.child(frames[s][0]);
  });
}

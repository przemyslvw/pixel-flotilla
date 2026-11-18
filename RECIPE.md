# Pixel Flotilla

Herdr's default window (sidebar, tab pills, panes as cards, status bar) re-dressed as two-tone
pixel-art space: a plum starfield with a cream ringed planet shows through half-transparent
terminals, and a 108 px strip under the terminals turns every coding agent into a small ship that
flies, waits, returns and docks with its status. Original art in a palette inspired by the game
*Power of Ten*.

![Pixel Flotilla](preview.png)

## What you see

- **Palette** (everything uses these): plum `#6b4958`, dark plum `#4e3440`, deep plum `#3a2631`,
  night `#2f1f28`, cream `#eee1b4`, gold `#dcb860`, alert red `#d97a6c`.
- **Window background**: a 640x360 pixel scene upscaled x4 (2560x1440, `fit: cover`). Plum sky
  that darkens toward the bottom left in two Bayer-dithered steps (plum to dark plum to deep
  plum); about 260 single-pixel stars (70% cream, 30% gold) and 14 five-pixel cross sparkles; a
  cream planet of radius 118 at (540, 300), lit from the upper left, with a dithered terminator
  into dark plum and a thin gold ring (ellipse 1.55r by 0.32r, hidden behind the planet's upper
  half); a small cream moon at (400, 92); a gold-to-cream comet from (40, 40) to (210, 104) whose
  trail starts dithered and thickens to a 7 px head.
- **Sidebar** (268 px, unchanged mods `workspace-chrome`, `spaces`, `agents`) on
  `#3a2631d0`.
- **Tab bar** (42 px, `tabs`) and **status bar** (28 px, `workspace-status`) as in Herdr's
  default layout, in the theme's chrome.
- **Panes**: cards with radius 10, gap 8, 8 px padding around the work area, a 1 px `border`
  border and a 1 px gold focus border, a 30 px `pane` header, `lone: true`. Pane background
  `#2f1f2873` and `terminal_opacity: 0.6`, so the scene shows faintly through the text.
- **Terminal theme** `Pixel-Flotilla`: background `#2f1f28`, foreground `#eee1b4`, selection
  `#6b4958`, cursor `#dcb860`, ANSI `#4e3440 #d97a6c #a9b56e #dcb860 #8c9bc4 #c98aa6 #86b8a8
  #d9c99a`, bright `#7a5a69 #ef9282 #c2cf86 #f2d27a #a8b6dc #e0a4bf #a2d2c2 #f6ecc4`; panel
  overrides accent `#dcb860`, border `#5a3d4b`, chrome `#3a2631`.
- **The flotilla strip** (108 px, between the work area and the status bar), left to right:
  - a static band (2700x108, pixel scale 3): night `#2f1f28` dithered into deep plum toward the
    bottom, 200 cream and gold pixel stars;
  - 46 extra stars at random places (3 px dots, some 6 px, 15% as 9 px crosses; cream or gold)
    that blink at random;
  - the station at left 14, top 9 (102x90): a cream ring with gold flecks, plum spokes, a cream
    core, gold solar arms; a 6 px gold light at its centre pulsing every 1.6 s;
  - five plum asteroids (24-60 px, cream rim on the upper left, dark craters) spread over the
    right 38% of the strip, each bobbing 4 px;
  - one ship per agent, with a 10 px label under it: `<agent> · <space>`, and with the hook
    `· <activity>`; the focused agent's label in foreground color, others dim.
- **Ships** (pixel scale 3, facing the way they last moved): cruiser 54x27 (cream hull, gold
  stripes, plum bridge), interceptor 48x21 (dart), saucer 48x18 (plum dome, gold lights), shuttle
  36x15. Flames are 2-frame gold/white sprites behind the hull; the saucer has a 2-frame gold glow
  under it instead.

## How it behaves

- **Hull**: random when an agent first appears, preferring hulls no other agent flies; kept while
  that agent exists; drawn again after a mod reload.
- **working**: patrols: every 2.6 s it picks a random spot in its zone (default 30-62% of the
  width) and glides there (`transition` on left/top, 2.6 s ease-in-out); bobs 3 px every 0.7 s;
  engine flickers (frames swapped by an opacity loop past 0..1, 180-260 ms).
- **blocked**: holds at about 22% of the width; flame on; a 21 px red `!` badge above blinks
  every 0.8 s.
- **done**: flies to the dock right of the station; a gold `?` badge above bobs.
- **idle**: at the dock at 60% opacity, bobbing 1 px slowly. Dock slots: two rows (top 28, 62; the second shifted 48 px right),
  96 px apart from x 132.
- **Click** a ship: `agent.focus {terminal}`. Hover: tooltip `space / tab: title (status)`.
- **With the Claude Code hook**, while Herdr says a Claude agent is working, its activity file
  (`~/.local/state/pixel-flotilla/<HC_TERMINAL_ID>.json`, polled every 1 s, ignored when older
  than 15 min) picks the label and the zone: think and web 18-36%, scan 22-47%, run (any Bash)
  50-58% next to the rocks, build and test the default zone, compact parks at the station.
  Mining and testing ships face right. Subagents: up to 4 gold 4 px drones circling the hull.
  Three failed tools in a row: three red 3 px puffs rise from the hull.
- **Demo**: layout props `{"demo": true}` (and `"lang": "en"` to skip the system language) on the strip block replace the agents with a fixed
  fleet in every state (names api, web, docs, infra, shell), for screenshots; clicks do nothing.
- **Language**: labels in Polish when `FLOTILLA_LANG`, `LC_ALL`, `LC_MESSAGES` or `LANG` starts
  with `pl`, English otherwise.

## Built from

- `layouts/Pixel-Flotilla.json`: Herdr's `main` layout with root `theme: "Pixel-Flotilla"`,
  `background: {image: "mods/pixel-flotilla/art/bg.png", fit: "cover"}`,
  `terminal_opacity: 0.6`, the sidebar background and pane look above, and a block
  `{id: "flotilla", size: {px: 108}, content: {mod: "pixel-flotilla"}}` inserted in `work`
  before `status`. Preview `layouts/Pixel-Flotilla.png`.
- `themes/Pixel-Flotilla.json`: the terminal theme.
- `mods/pixel-flotilla/main.js` (one `View`), `mod.json` (`place: "none"`), `art/` (PNG sprites
  and the window background). Uses `agents()`, `theme()`, `run("agent.focus")`,
  `readTextFile`, `home()`, `exec("sh")` once for the language, `checking()`. Animation is all
  native: `loop` (opacity, top, left), `transition` (left, top), `.tooltip`, `.on_size_change`.
  Timers: one 2.6 s retarget timer while any agent works, one 1 s poll while a Claude agent works.
- `integrations/claude-code/pixel-flotilla-activity.py`: a Claude Code command hook, `async`,
  for the ten events listed in the README; it maps tools to activities (Edit/Write: build,
  Read/Grep/Glob: scan, Bash: run or test, WebSearch/WebFetch: web) and writes the file
  atomically under a lock.
- `tools/gen_bg.py`, `tools/gen_sprites.py` (Pillow) draw all the art; `tools/install.sh`
  copies the files into Herdr's home.

## Watch out

- Herdr loads images only from real files in its home: copy, don't symlink.
- After a mod file changes, its images take a few seconds to load; until then only the labels
  show.
- Values past 0..1 in an opacity `loop` are clamped: that's what turns a fade into a quick frame
  swap and keeps stars lit most of the time.
- Keep the agent's ship element's `id` stable (`ship-<address>`), or the `transition` restarts
  from nothing and ships jump.
- Effects in front of a working ship (lasers, radar sweep, mining beam, test target, signal
  waves) exist in the code but are switched off (`SHOOT`, `SCENE_FX`): they read as noise in a
  strip this small.
- Only Claude Code has the activity hook; other agents show their status only.
- Every running animation keeps the window redrawing; the strip is never fully idle while it
  shows.

## Done when

- `herdr-app check ~/.config/herdr-app/mods/pixel-flotilla` passes.
- Switching to `Pixel-Flotilla` shows the plum scene through the terminals, no `layout.error`.
- With an agent working, its ship moves to a new spot about every 2.6 s; with an agent waiting
  for permission, a red `!` blinks over its ship; a finished agent's ship sits by the station
  with a gold `?`.
- Two agents never share a hull while fewer than five agents run.
- With the hook registered, a Claude ship's label changes to "mining" during a Bash command.
- Stars in the strip blink out of step.

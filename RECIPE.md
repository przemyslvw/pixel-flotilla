# Pixel Flotilla

Herdr's default window (sidebar, tab pills, panes as cards, status bar) re-dressed as two-tone
pixel-art space: a plum starfield with a cream ringed planet shows through half-transparent
terminals, and a 108 px strip under the terminals turns every coding agent into a small ship that
flies, waits, returns and docks with its status. Original art in a palette inspired by the game
*Power of Ten*.

![Pixel Flotilla](preview.png)

`preview.png` is a poster for the gallery; the real window looks like this:

![Pixel Flotilla in the Herdr window](screenshot.png)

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
- **Sidebar** (268 px, `workspace-chrome`, a themed `spaces` clone and `agents`) on
  `#3a2631d0`. Space avatars use muted theme cyan, gold, blue, pink, green and red instead of
  the stock saturated avatar palette.
- **Tab bar** (42 px, `tabs`) and **status bar** (28 px, `workspace-status`) as in Herdr's
  default layout, in the theme's chrome. The status bar is a row: `workspace-status` (weight 1)
  and a 280 px **agenda chip** (`pixel-flotilla-agenda`) on the right: a 13 px `clock.svg`, then
  "2 due · <first title>" in `foreground` with the clock in `blocked`, or "Thu 10 Dec 09:00 ·
  <title>" in `muted` for the next item, or "Agenda" with a `dim` clock when nothing is planned;
  "Agenda file unreadable" with a `blocked` clock while the file can't be parsed. Hover `hover`, same `chrome` background and top border as the status bar.
- **Agenda list**: a 470 px popup at the pointer (`popover`), a header (clock, "Agenda", count),
  one 54 px row per pending item, soonest first: the time ("today 09:00", "3 days ago"; `blocked`
  when due, else `muted`), the title, the folder and argv in `dim`, and three `raised` buttons
  Open / +1 day / Done; then, if any, "Recently opened" (`dim`) with the last three items done,
  each with when it was done and Open again; a `dim` hint line at the bottom.
- **Panes**: cards with radius 10, gap 8, 8 px padding around the work area, a 1 px `border`
  border and a 1 px gold focus border, a 30 px `pane` header, `lone: true`. Pane background
  `#2f1f2873` and `terminal_opacity: 0.6`, so the scene shows faintly through the text.
- **Terminal theme** `Pixel-Flotilla`: background `#2f1f28`, foreground `#eee1b4`, selection
  `#6b4958`, cursor `#dcb860`, ANSI `#72515f #d97a6c #a9b56e #dcb860 #8c9bc4 #c98aa6 #86b8a8
  #d9c99a`, bright `#a07d8b #ef9282 #c2cf86 #f2d27a #a8b6dc #e0a4bf #a2d2c2 #f6ecc4`; panel
  overrides accent `#dcb860`, border `#5a3d4b`, chrome `#3a2631`.
- **The flotilla strip** (108 px, between the work area and the status bar), left to right:
  - a static band (2700x108, pixel scale 3): night `#2f1f28` dithered into deep plum toward the
    bottom, 200 cream and gold pixel stars;
  - the sky's tint, between the band and the stars, from the sun's altitude (a low-precision
    solar position, about a degree) for the date at 52 N, 19 E or the layout props `lat`/`lon`:
    at night a `#120a10` layer at up to 0.4 opacity (from 4 degrees below the horizon, full at
    14 below); around sunrise and sunset a glow rising from the bottom edge, a vertical gradient
    (`window.paint_path` with `Background.linear_gradient(180, transparent, color)`) at up to 0.34
    opacity, peaking 2 degrees below the horizon and gone at 6 above and 10 below, rose
    `#d97a6c` in the morning and orange `#e08a4e` in the evening. Day is untouched. Both levels
    are rounded to 0.02 so the minute timer re-renders only when they visibly move;
  - 46 extra stars at random places (3 px dots, some 6 px, 15% as 9 px crosses; cream or gold)
    that blink at random;
  - a far ringed planet (51x33, `far-planet.png`: a 9 px body in dim smoke `#7a5a69` with a
    dithered shade, lit from the upper right, and a muted gold ring whose back half goes behind
    the body), drawn right over the stars, under everything else. It crosses the strip right to
    left once a local day, x = width - share of the day * (width + 51), on a shallow arc: top 36
    at midnight, 6 at noon (compact 24 and 3), snapped to the 3 px grid. It is at the right edge
    at midnight, mid-strip at noon, and passes behind the dock and the home planet late at night;
  - the home planet, drawn over the stars at left -114, top -60 (246x246, sprites
    `station/station-00..47.png`): a big Earth whose centre sits just past the strip's left edge,
    so only its right slice shows (to about x 130), clipped top and bottom; lit by a 3D sun from
    the upper right and a little toward the viewer, every material in three tones (highlight,
    base, shade) with a narrow ordered dither between them: seas around the theme blue
    `#8c9bc4` with lighter shallows along the coasts, land around the theme green `#a9b56e`:
    the real continents (a 360x180 land mask from Natural Earth 1:110m, sampled bilinearly with
    a little noise on the coasts), sandy deserts (Sahara, Arabia, Gobi, Australia, Kalahari,
    the US southwest, Atacama) and darker forests (Amazon, Congo, Southeast Asia, the taiga,
    the eastern US) as rough ellipses with ragged edges, cream ice on Antarctica, Greenland
    and the polar seas, streaky clouds
    that cast a one-pixel shadow down-left; a thin plum dusk line (`#7a6280`) on the terminator,
    a dark night side (lower left) with warm lights (`#f2c86a`) at about 80 real big cities, and a light-blue
    atmosphere two pixels wide on the lit limb with a brighter inner rim; a 3 px gold light at
    left 63, top 96 pulsing every 1.6 s. It turns with the real Earth: 48 frames, one per 30 min
    of the UTC day, the surface moving left to right under a fixed sun, the meridian where it is
    noon now under the sun (51 degrees right of the disc's centre);
  - a moon (27x27, `moon/moon-0..7.png`: a 7 px disc with a dark plum outline, cream lit side,
    plum dark side) in its real phase, 8 frames from the mean synodic month (29.530588853 days)
    counted from the new moon of 2000-01-06 18:14 UTC, lit as seen from the northern hemisphere.
    It rides a tilted ellipse over the planet's visible slice (centre 54, 56, half axes 68 and 24,
    the right end 10 px higher; compact 40, 40, 52, 16, 6), snapped to the 3 px grid: it enters
    from the strip's left edge in front of the planet, is lowest at its transit (local noon plus
    the moon's age as a share of the month: noon at new moon, midnight at full moon) and sets at
    the planet's right limb, short of the dock; the far half is drawn under the planet, which
    hides it, so it shows about half the day;
  - five plum asteroids (24-60 px, cream rim on the upper left, dark craters) spread over the
    right 38% of the strip, each bobbing 4 px;
  - one ship per agent, with a 10 px label under it: the space name only (the hull color tells
    the agent; agents without their own color get `<agent> · <space>`), and with the hook the
    activity in gold on a second line below; the focused agent's label is gold, others dim.
    Working ships roam y 4-44 so both lines stay inside the strip and avoid other ships' labels.
  - on the local quarter hour, behind the planet, rocks and ships: on the hour a burning comet
    with a flickering flame tail, a sky flash, sparks and embers that dim behind it; at :15 and
    :45 a long shooting star; at :30 a small meteor shower (details under How it behaves).
- **Ships** (pixel scale 3, facing the way they last moved): cruiser 54x27 (hull and stripes in
  the agent's color, plum bridge), interceptor 48x21 (dart), shuttle 36x15,
  frigate 57x27 (twin booms on a spine), hauler 57x21 (cargo pods above and below), manta 51x27
  (crescent wing, tips swept forward), scout 36x15 (round pod with a probe), lancer 60x21 (spear
  nose). Six Star Wars hulls join them: X-Wing 60x27 (wings aft, long wingtip cannons), TIE Fighter
  48x27 (dark hexagonal solar panels), Millennium Falcon 60x27 (round hull, mandibles, offset
  cockpit), Star Destroyer 60x27 (wedge hull, command tower aft), Y-Wing 60x27 (twin engine
  nacelles aft, struts to a slim fuselage), A-Wing 60x21 (flat wedge between two engine pods). All are top views; no hull is wider
  than 60 px. Flames are 2-frame gold/white sprites behind the hull (the newer hulls borrow the
  cruiser's, interceptor's or shuttle's).
- **Agent colors**: the shape is drawn at random, the color comes from the agent's `app`:
  `claude-code` orange `#d97757` (stripes `#f2b08e`), `codex` green `#74aa9c` (`#b4d8cb`),
  `kimi-code` white `#f2f2f2` with black `#141414` stripes (the "K") and windows in the logo's
  blue `#027aff` (the dot), `antigravity` the logo's
  gradient: the upper 40% of the hull Google green `#00b95c` / yellow `#ffe432` / red `#fc413d`
  from tail to nose, the rest blue `#3186ff`, the lowest row and the stripes light blue `#749bff`; any other app
  cream `#eee1b4` with gold `#dcb860` stripes. Every hull exists in every color:
  `art/ships/<color>/ship-<hull>[-l].png`; flames and badges stay gold.

## How it behaves

- **Hull**: random when an agent first appears, preferring hulls no other agent flies. Keyed by
  the Claude `session_id` the hook writes to the agent's file (`session`), else by the terminal;
  a terminal's draw moves to its session once the file is read, so the ship doesn't change. A
  new session (also after `/clear`) draws again, avoiding the hull it flew before. Draws are
  saved with `setShared("pixel-flotilla.hulls.v3", {key: {kind, seen}})`, so they survive mod
  reloads and Herdr restarts; written after render in a task; dropped after 3 days unseen.
  The mod reads each Claude agent's file once when it appears, even when idle.
- **working**: patrols: every 2.6 s it tries up to 36 random spots in its zone (default from 30% of
  the width to the right edge, at most width - 90 px), rejecting bounds that overlap another ship,
  badge or label, then glides there (`transition` on left/top, 2.6 s ease-in-out); bobs 3 px every 0.7 s.
  Vertically the spot keeps the hull leaned 30 degrees plus the bob under the top edge and both label
  lines above the bottom one; a label line is 17 px. The zoom scales everything the mod draws, but
  `on_size_change` reports the block in zoomed px, so the mod divides that size by `settings().zoom`;
  without it, at zoom 1.1 the strip looked 10% wider and ships and the far rock went past its right edge. If the strip shrinks
  under a ship and no free spot is found, it still moves to one inside.
  A ship that just started working (from the dock, blocked or refuelling) picks its first spot in the
  same render, without waiting for the tick, and flies that first leg in 1.5 s ease-in-out; that first
  spot is at most in the middle of the strip (the hull's centre), whatever its zone;
  engine flickers (frames swapped by an opacity loop past 0..1, 180-260 ms).
- **blocked**: holds at about 22% of the width in one of three rows, never so low that its two
  label lines leave the strip; flame on;
  a 21 px red `!` badge above blinks every 0.8 s and a red "needs you" / "czeka na Ciebie" line appears under the name.
- **done**: flies to the dock right of the home planet; a gold check badge beside it bobs.
- **idle**: at the dock at full opacity (not dimmed), bobbing 1 px slowly. The dock is a zigzag
  hugging the home planet: slot n at x 144 + 34·n, even slots in the upper row (hull centered on
  y 22), odd slots in the lower row (hull centered on y 68). Labels are always under the hull; the
  upper row's labels end above the lower row's hulls. Docked labels are 62 px wide (twice the pitch
  minus 6) and truncate. A docked ship's gold check sits beside the hull on the right (bobbing 2 px),
  not above it. Compacting ships take the next dock slots after idle and done ones. Compact keeps
  one row at top 26.
- **Click** a ship: `agent.focus {terminal}`. Hover: tooltip `space / tab: title (status)`.
- **Kimi and agy children**: Kimi or agy started by an agent with `hc run` (a live terminal in
  `terminals()` with a `parent`, named `kimi-*`/`agy-*` or with `kimi`/`agy` as a command in its argv,
  also inside `sh -c "..."`) reports no status, so it isn't in `agents()`. It still gets a Kimi- or
  agy-colored ship labeled with its parent's space that patrols as
  `working` while the terminal lives and leaves when it ends; a click runs `terminal.peek {terminal}`.
- **With the Claude Code hook**, while Herdr says a Claude agent is working, its activity file
  (`~/.local/state/pixel-flotilla/<HC_TERMINAL_ID>.json`, polled every 1 s, ignored when older
  than 15 min) picks the label and the zone: think and web from 18%, scan from 22% (both to the right edge), run (any Bash)
  from 50% into the rock field to the right edge, build and test the default zone, compact parks at the home planet.
  Mining and testing ships alternate legs: one flying to a new spot (no shots, facing the way
  they fly), then one holding still, facing right, while they fire.
- **Tilt**: a working ship leans toward where it flies (the angle of its current leg), or, when
  holding still to mine or test, toward its rock or drone; docked, blocked and compacting ships stay level.
  The lean is rounded to 10 degrees and capped at 30. Frames are pre-rendered by `gen_sprites.py`
  with RotSprite (Scale2x three times, rotate, sample back), for every hull and tint, as
  `art/ships/<tint>/ship-<kind>-u10|u20|u30|d10|d20|d30[-l].png` on a canvas padded 6 grid pixels
  (18 px) around the hull, and the flames as `art/tilt/flame-<kind>-<n>-<tilt>[-l].png` on the same
  canvas. A change of lean steps through the frames between, one every 90 ms. Exhaust and shots
  leave from the turned nose and tail.
- **Effects** (`fx.js`) live in the strip, not on the hull: once emitted they stay where they were
  born or fly their own line while the ship moves on. On every 2.6 s tick each working ship emits a
  batch for the leg it starts: the batch is mounted at its start, and 60 ms later its end state is
  set, so native `transition`s with per-particle delays carry it (a `loop` can't: its phase runs on a
  shared clock, not from mount). Where the ship is at a moment of its flight comes from its path
  (smoothstep), so particles appear where it really is. Everything ends 120 ms before the next batch.
  Dots pop up at their delay (mounted 0x0, grown in 16 ms), keep full brightness for 45% of their life,
  then fade. Per activity:
  - every flying ship with a flame: 5 exhaust dots behind the tail, every 380 ms, drifting 8 px back;
  - think: 3 cream motes rising 16 px from above the bridge, left behind on the way;
  - scan: two sonar rings (0 to 78 px, cream, 2 px border) opening where they were sent; 60% of legs
    put four cream corner brackets on a random rock for about 1.8 s;
  - build: three bursts of 4 gold/white welding sparks under the hull;
  - run: two laser beams at the nearest rock ahead, each
    landing with a gold flash and 3 chips. A beam is 10 pixels of 3 px
    flying the same line 3 ms apart at 0.9 px/ms, so they overlap into a ~27 px streak at any angle
    (white tip, cream or gold body, fading gold tail); elements can't be rotated;
  - test: a target drone (14 px cream ring, gold core, pulsing) at a fixed spot per agent right of the
    middle; one beam at it, landing with a 26 px flash, green or red by the last test result (cream
    when none in the last 30 s), plus red fragments on a failure;
  - web: three gold packets from the right that meet the ship where it will be;
  - compact: drops (cream and light blue) from the planet's limb to the ship parked beside it;
  - three failed tools in a row: smoke (red and plum, 5 px) left behind, rising 14 px;
  - subagents: up to 4 escorts (4 px, in the agent's color; gold for other apps) flying to the ship's spots with longer transitions
    (TICK + 350 + 250 per escort), so they trail behind it.
- **Sky events** (`sky.js`) on the local quarter hour, whether or not anyone works:
  - :00, a burning comet crossing the strip in 6.5 s, from beyond the right edge down to behind the
    home planet, behind rocks and ships. Its tail is a ship's engine flame drawn long: five rows of
    3 px cells, up to 40 cells, white core in a cooler rim, then cream, gold, orange, red and plum
    smoke, two ragged frames swapped by an opacity `loop` every 200 ms like the engines. The tail
    steps up along the path (elements can't be rotated). The whole comet is one element moved by a
    linear `transition`. As it comes in the sky flashes (a cream veil, 0.16 to 0 in 1.4 s, under
    everything); it drops a spark every 240 ms that drifts back and down and goes out. 60 embers
    (gold, white, orange, cream; every third a 9 px cross like the sparkling stars, the rest 6 px
    squares), scattered up to 8 px around its path, flicker like coals (an opacity `loop`, 300-800
    ms each), barely drift apart in any direction (no falling), and dim gradually: each starts going
    out 0.2-0.6 s after it is born and is gone 1.4-2.4 s later, so the trail behind the comet fades
    from its oldest end, and the last embers are gone about 2.5 s after the comet. Each is three nested elements: one to show up, one to go out, one to
    flicker, since an element has a single opacity.
  - The fleet reacts: working ships lean toward the comet (re-rendered every 450 ms while it flies,
    the lean steps as usual), ships holding still to mine or test fire their beams at where its head
    will be when the beam lands (while it is ahead of them and on screen), with a white flash and
    sparks; idle and done ships blink a gold light at the nose three times.
  - :15 and :45, a shooting star: a long, shallow streak (520-720 px in 2.4 s), 22 pixels 12 ms
    apart on the line (white head, cream then gold tail), going out over the last 30% of its way.
  - :30, a small meteor shower: 4-6 shorter, steeper streaks (180-320 px, 0.9-1.2 s, 12 pixels)
    from the same side, spread across the strip and leaving about 0.5 s apart, about 3.5 s in all.
  - Shooting stars and the shower fly behind the planet, rocks and ships, like the comet.
  - One timer waits for the next quarter. A timer that fires more than a minute late (the machine
    slept) skips that event.
- **Sky demo**: layout props `{"demo": "sky"}` show a miner, a tester, a thinker and two docked
  ships, with a comet 1.5 s after load and then a shooting star, a shower and a comet in turn
  every 12 s.
- **FX demo**: layout props `{"demo": "fx"}` show eight working ships, one per activity (plus
  escorts, a failed test and a smoking ship), to look at the effects.
- **Time demo**: layout props `{"demo": "time"}` show the demo fleet with a day every 20 s and
  a lunar month every 4 demo days: the planet spins, the moon crosses, changing phase, the
  far planet crosses the strip and the sky goes through night, dawn, day and dusk.
- **Demo**: layout props `{"demo": true}` (and `"lang": "en"` to skip the system language) on the strip block replace the agents with a fixed
  fleet in every state (names api, web, docs, infra, shell), for screenshots; clicks do nothing.
- **Language**: labels in Polish when `FLOTILLA_LANG`, `LC_ALL`, `LC_MESSAGES` or `LANG` starts
  with `pl`, English otherwise.
- **Compact**: the separate `Pixel-Flotilla-Compact` layout sets the strip to 78 px and
  `{"compact": true}`. It uses one dock row, a smaller home planet and rocks, and tighter patrol
  heights. The background band covers window widths beyond 2700 px.
- **Calm**: `{"calm": true}` on the flotilla block reduces the animated stars from 46 to 12 and
  makes stars, rocks, docked ships, badges, flames and drones static. Working ships still patrol
  and emit effects so their state remains visible. Of the sky events only the comet stays, with a
  still tail, no flash, no sparks and no reaction from the fleet.

- **Agenda**: items come from `~/.local/state/pixel-flotilla-agenda/agenda.json` (format in
  `mods/pixel-flotilla-agenda/agenda.js`), re-read on a folder watch and once a minute. Each
  pending item whose time has passed gets one toast per run of the chip's copy for each due time
  (so again after a restart or layout switch, until it is opened or done; a snoozed item gets a
  new toast when its new time comes, keyed `id@due`). The toast's action is the mod command
  `pixel-flotilla-agenda.open-<id>`: the chip checks the folder exists (`test -d`; if not, an
  error toast and the item stays pending), opens a tab with the item's folder, its argv and its
  task as the first message, always on this computer: `tab.new` in the local space whose folder
  matches, else the shown space if it is local, else the first local space, else `space.new`
  with `machine: ""` (never the shown space on another machine) and marks the item done; if that write fails, an error toast
  says the item may come back. Open in the list sends the chip the same command and closes the
  popup at once; Open again (`reopen-<id>`) opens a done item the same way and leaves it done.
  The chip handles one command at a time, so a second click for the same item finds it done and
  does nothing (no second tab). A file that can't be read (permissions) counts as unreadable. +1 day moves an
  item a day at its own time of day, on the local wall clock (an overdue item to the first such
  time still ahead); Done marks it done; if either can't be written, an error toast says so. A
  click for an item that is gone from the file gives a warning toast; one already done (a second
  click, the CLI) does nothing; Open again on an item planned again from the CLI says so; while the file is unreadable a click opens nothing and says so;
  a command that throws gives an error toast and the chip keeps listening. Writes use `writeTextFile` with the text just read, retried if the file changed
  in between (a read error stops the write, it is never taken for a missing file); `tools/agenda.py` re-reads the file just before its rename and starts over if it
  changed. `pixel-flotilla-agenda.show` opens the list.

## Built from

- `layouts/Pixel-Flotilla.json`: Herdr's `main` layout with root `theme: "Pixel-Flotilla"`,
  `background: {image: "mods/pixel-flotilla/art/bg.png", fit: "cover"}`,
  `terminal_opacity: 0.6`, the sidebar background and pane look above, and a block
  `{id: "flotilla", size: {px: 108}, content: {mod: "pixel-flotilla"}}` inserted in `work`
  before `status`. `Pixel-Flotilla-Compact.json` uses 78 px and the compact prop. Previews beside both.
- `themes/Pixel-Flotilla.json`: the terminal theme.
- `mods/pixel-flotilla/main.js` (one `View`), `mod.json` (`place: "none"`), `art/` (PNG sprites
  and the window background). Uses `agents()`, `terminals()`, `theme()`, `run("agent.focus")`, `run("terminal.peek")`,
  `readTextFile`, `home()`, `exec("sh")` once for the language, `checking()`. Animation is all
  native: `loop` (opacity, top, left), `transition` (left, top), `.tooltip`, `.on_size_change`.
  Timers: one 2.6 s retarget timer while any agent works, one 1 s poll while a Claude agent works,
  one waiting for the next quarter hour, a 450 ms re-render while the comet flies, and a 60 s
  clock check (250 ms in the time demo) that re-renders only when the planet's frame, the
  moon's phase or spot, the far planet's spot or the sky's tint changed. `sky.js` builds the
  sky events, `fx.js` the per-tick effects, `time.js` the clock-driven sky.
- `mods/pixel-flotilla-spaces/`: the shipped `spaces` mod with only its avatar `MARK` palette
  changed to the theme colors and a `checking()` guard before machine polling and timers. Its stock
  Git queries, folder watches, machine management and `hc` behavior are unchanged.
- `mods/pixel-flotilla-agenda/`: `main.js` (one `View`: the chip, or the list with props
  `{list: true}`), `agenda.js` (pure: parse, sort, snooze, the en/pl words and dates spelled by
  hand), `mod.json` (`place: "none"`). Uses `readTextFile`, `writeTextFile`, `watchFolder`,
  `notify` with an action, `nextCommand`, `openOverlay`, `run("tab.new")`, `spaces()`, `exec` for
  `mkdir -p` and the language, `checking()`. The layouts wrap `status` in a row
  `{id: "status-bar", resizable: false, size: {px: 28}}` with the block
  `{id: "agenda", size: {px: 280}, content: {mod: "pixel-flotilla-agenda"}}`.
- `tools/agenda.py` (standard library): `add`, `list`, `snooze`, `done`, `rm`; writes the file
  atomically (temp file and rename, after checking nobody wrote since it read) and drops done
  items after 30 days. `snooze <id>` matches +1 day (wall clock, so 09:00 stays 09:00 across a
  daylight saving change); `snooze <id> --in 2d` counts from now. `add --at` in the past warns
  and adds an item due at once; `--in` and `--at` together are refused.
- `tests/agenda.test.mjs` (`TZ=Europe/Warsaw node --test tests/agenda.test.mjs`) for
  `agenda.js`, `tests/test_agenda_cli.py` (`python3 -m unittest discover -s tests`) for the CLI
  on a throwaway HOME, including a write by the mod in the middle of a CLI change.
  `integrations/claude-code/skills/zaplanuj/SKILL.md`: a Claude Code skill that writes an entry
  for the current session through it.
- `integrations/claude-code/pixel-flotilla-activity.py`: a Claude Code command hook, `async`,
  for the ten events listed in the README; it maps tools to activities (Edit/Write: build,
  Read/Grep/Glob: scan, Bash: run or test, WebSearch/WebFetch: web) and writes the file
  atomically under a lock.
- `tools/gen_bg.py`, `tools/gen_sprites.py` (Pillow) draw all the art; `tools/install.sh`
  copies the files into Herdr's home. `tools/gen_preview.py` makes `preview.png`, a poster
  for the gallery, from `bg.png` and the real window shot `screenshot.png` (demo mode).

### Matrix Falls (the second layout)

`layouts/Matrix-Falls.json` is the same tree with the theme `Matrix-Falls`, its own background image,
`pixel-flotilla-spaces` with `{"marks": "theme"}` (avatars take the theme's ansi colors), and the mod
`matrix-falls` in place of `pixel-flotilla` in the 108 px strip.

- The falls are text: `.frames()` over whole blocks of glyphs, one element per shade (head, body,
  tail), each frame one row further down. `.loop()` can't do it, it swings there and back.
- Three sheets (41, 37 and 53 columns, 170, 110 and 70 ms a row) repeat across the strip. Compute a
  sheet once and keep it small: Herdr interrupts a render that runs too long.
- The glyphs are a font in `mods/matrix-falls/fonts/` on A-Z, a-z, 0-9. It must have a full name and a
  PostScript name (name IDs 4 and 6), or Herdr skips it without an error in `status`.
- `agents()` with status working, blocked or done, plus Kimi/agy child terminals, share the width evenly;
  a new one comes down from above. Idle ones are left out.
- The figures blend in: drawn at 70% over a half-dark patch with soft sides, under the fastest sheet of
  water, their lower rows dissolved. One of the crew at a time is a woman with a mass of black curls
  (`art/woman-*`): she keeps her agent while it is there, then the next newcomer gets the figure. Labels sit above that sheet on their own dark pool.
  Everyone is in the falls' green, only blocked ones are red; `{"colors": true}` tints them per agent.
- Activity comes from the same hook files.

## Watch out

- Herdr loads images only from real files in its home: copy, don't symlink.
- After a mod file changes, its images take a few seconds to load; until then only the labels
  show.
- Values past 0..1 in an opacity `loop` are clamped: that's what turns a fade into a quick frame
  swap and keeps stars lit most of the time.
- Keep the agent's ship element's `id` stable (`ship-<address>`), or the `transition` restarts
  from nothing and ships jump.
- Don't hang effects on the hull: anything that is a child of the ship's element rides along with
  it and looks glued on. Emit particles into the strip instead (`fx.js`).
- Effects cost one extra render per tick (the GO step), only while someone works.
- Pieces moved by a `transition` must start off screen or start invisible (0x0, grown at their
  delay): they are drawn at their start state from the moment they mount.
- The mod's JS runtime has the local time zone (`getTimezoneOffset`), so "on the hour" is local.
- The planet follows UTC, so it never jumps. Everything else follows the local wall clock, so
  at a daylight-saving change the moon and the far planet jump an hour forward in spring and step an hour back in autumn: the same
  hour always shows the same sky. Calm keeps them still between the minute clock checks (they
  step, never glide).
- The moon's phase uses the mean month, so it can be off by up to about half a day from the real
  phase; with 8 frames that rarely shows.
- An `image` is blank until its file loads, so swapping its path blinks. The planet keeps its
  previous frame under the new one for 2 s; the ships' tilt frames still blink now and then for
  a frame.
- Don't name a field like a method: the view already has `place()` (it moves ships), and a
  `this.place = {...}` hid it and crashed every render with a working ship. `herdr-app check`
  doesn't catch it, it doesn't render ships; look at the window with an agent working.
- The planet's 48 frames must be sampled from one fixed surface: `gen_sprites.py` reads the land
  mask and uses hashed 3D noise on the sphere, so the lookup order does not matter. `PLANET_FRAMES`
  there and `FRAMES` in `time.js` must match, and `LON0` there assumes frame k is UTC k/48 of a day.
- At 40 px radius small islands (Japan, the UK, New Zealand) are a few pixels or drop out under
  the coast noise; the strip shows only the planet's right slice, so a given continent is in view
  for a few hours around its noon.
- A notification action is a command without data, so the agenda puts the item id in the mod
  command's name (`open-<id>`); it reaches the chip only while a layout with the chip is shown.
- Resuming a Claude session that is still open in another terminal runs two copies of it.
- The toasts come from the chip's copy: in a layout without the chip there are no agenda toasts.
- Herdr's docs don't say how `tab.new`'s `task` meets a dialog the agent shows first (Claude's
  "trust this folder?" in a new folder with `--new`); check that by hand before relying on it.
- Only Claude Code has the activity hook; other agents show their status only.
- A Kimi or agy child's ship always says working: Herdr has no status for it, only whether its terminal
  is live. Each run is a new terminal, so it draws a new hull every time.
- Every running animation keeps the window redrawing; the default strip is never fully idle while
  it shows. Calm mode stops the decorative loops.

## Done when

- `herdr-app check ~/.config/herdr-app/mods/pixel-flotilla` and the spaces clone both pass.
- Space avatars use the muted terminal palette in both layouts; all stock Spaces actions still work.
- Switching to `Pixel-Flotilla` or `Pixel-Flotilla-Compact` shows the plum scene through clear,
  readable terminals, no `layout.error`; the compact strip is 78 px high.
- With an agent working, its ship moves to a new spot about every 2.6 s without covering another
  ship's label; with an agent waiting for permission, a red `!` blinks over its ship; a finished
  agent's ship sits by the home planet with a gold check. Idle and done ships use the original dock.
- With `calm: true`, stars, rocks and resting ships stay still.
- `tools/agenda.py add --at <an hour ago> --title t --shell` makes the chip read "1 due · t" and
  posts a toast within a second; clicking it opens a shell tab in that folder and the item shows
  `[done]` in `tools/agenda.py list --all`; the list shows it under "Recently opened". An item
  whose folder is gone gives an error toast and stays pending. `herdr-app check` passes for
  `pixel-flotilla-agenda`, and both test files pass (13 node tests, 16 Python tests).
- Two agents never share a hull while fewer than fifteen agents run.
- A Claude ship is orange whatever hull it drew; a Kimi ship is white with black stripes.
- `hc run --name kimi-test -- kimi -p ...` started from an agent's terminal adds a patrolling Kimi
  ship until the run ends; the same with `--name agy-test -- agy -p ...` adds an agy ship.
- With the hook registered, a Claude ship's label changes to "mining" during a Bash command.
- Stars in the strip blink out of step.
- With `{"demo": "time"}`, the home planet's continents slide left to right and a moon with a
  dark outline crosses in front of it and sets behind its right limb, its phase changing; the
  far ringed planet drifts right to left behind the ships and rocks, highest mid-strip; the sky
  darkens at night and glows rose from the bottom at dawn and orange at dusk, the home planet
  stays drawn through every frame change.
- Sunrise and sunset by the sun's altitude match the almanac to a few minutes (Warsaw,
  21 June: about 04:15 and 21:02 local).
- At a given UTC hour the planet shows the same frame (`Math.floor(UTC day share * 48)`), with
  the continent where it is noon under the sun, and the moon's phase matches a calendar to
  within a day.
- With `{"demo": "sky"}`, a comet with a flickering flame tail crosses about 1.5 s after load, the
  sky flashes, the miner and tester shoot at it and the docked ships blink; 12 s later a shooting
  star crosses a good part of the strip, and 12 s after that a few meteors fall one after another.

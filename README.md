# Pixel Flotilla

A two-tone pixel-art space layout for [Herdr](https://herdr.dev). Herdr's own window stays as it
is: sidebar, tabs, panes and status bar. Behind it sits a plum-and-cream starfield with a ringed
planet and a comet, and under the terminals a strip of space where every coding agent is a
little ship.

![Pixel Flotilla](preview.png)

The picture above is the gallery poster. Here is the real window, as it looks in Herdr:

![Pixel Flotilla in the Herdr window](screenshot.png)

- **Every agent is a ship.** It gets a random hull when it shows up (one of fourteen, all
  seen from above: cruiser, interceptor, shuttle, frigate, hauler, manta, scout, lancer, X-Wing,
  TIE Fighter, Millennium Falcon, Star Destroyer, Y-Wing, A-Wing), a different one from the others while there are enough, and keeps it:
  a Claude Code agent with the hook for its whole session (a new session or `/clear` draws a
  new ship), other agents for as long as their terminal lives, also across Herdr restarts.
  The hull's color tells the agent, after its logo: Claude orange, Codex green, Kimi white
  with black and blue, agy in the Antigravity
  gradient (green, yellow and red on top, blue below), anything else cream.
  The label under it says which agent it is and in which space.
- **The ship shows the agent's status.** Working: it patrols the strip with its engine lit.
  Blocked (waiting for you): it stops and a red `!` blinks over it. Done: it flies back to the
  home planet with a gold check. Idle: it rests at the dock. Click a ship to show its agent.
- **The sky lives.** Stars blink at random, asteroids drift, city lights blink on the home planet's night side.
- **The home planet keeps the day.** It is the real Earth (Natural Earth coastlines, deserts,
  rainforests, taiga, ice, big cities lit at night) and turns with the real one: the side where
  it is noon right now faces the sun, wherever you are. A small moon in its real phase crosses in front of
  it for about half the day before it sets behind the planet. A dim ringed planet crosses the
  strip once a day, right to left: at the right edge at midnight, in the middle at noon.
  The sky follows the real sun: it glows rose at sunrise and orange at sunset and darkens at
  night (reckoned for central Poland; set `"lat"` and `"lon"` in the flotilla block's `props`
  for your place).
- **The sky keeps time.** On the hour a burning comet crosses the strip with a long flickering
  flame for a tail and leaves flickering embers that dim behind it: the sky flashes, working ships
  turn to it, miners and testers shoot at it and docked ships blink. At a quarter past and a
  quarter to a shooting star crosses the sky, and at half past a small meteor shower falls.
- **Optional Claude Code activity.** With the hook installed, a Claude Code ship also says what
  it is doing (thinking, scanning, building, mining, testing, listening, refuelling) and flies to
  the matching part of the strip, with effects that stay in space instead of riding on the hull:
  exhaust, sonar pings, welding sparks, laser beams at the asteroids, a target drone that lights green or
  red with the test result, incoming data packets, fuel drops from the planet. Subagents trail
  behind as escorts, and three failed tools in a row leave a smoke trail.
- **A warm terminal theme:** dark plum background, parchment text, a gold cursor and accent,
  sixteen muted ANSI colors. Space avatars use the same muted palette instead of the stock
  saturated colors.
- **An agenda in the status bar.** Plan a Claude Code session to come back on a later day
  (`tools/agenda.py add --in 5d --title …`, or `/zaplanuj` in Claude Code). On the day, or the
  first time Herdr starts after it, a toast says so; clicking it opens a tab in the same folder
  running `claude --resume <session>` with your note as the first message. The chip on the right
  of the status bar shows what is due and opens the list (Open, +1 day, Done, and Open again for the last items opened).
- **English or Polish** labels, picked from your system language (`FLOTILLA_LANG=en|pl` forces one).

The palette is inspired by the pixel space shooter *Power of Ten* (laikaproj, 2023). All pixel art
is drawn by the scripts in `tools/`; nothing is taken from the game, and this project is not
affiliated with it. The fleet includes pixel renditions of six Star Wars ships.

## Matrix Falls

The same window in black and green, as a second layout: `Matrix-Falls`. Under the terminals a
waterfall of code comes down instead of space, and only the agents that are up to something stand
in it, as green figures in suits and dark glasses, half dissolved in the code (one of them a woman with a mass of black curls):

- **Working**: code falls behind the figure and in front of it, faster or slower by what the agent
  does. The label names the agent and its space. Subagents are copies behind it (with the activity hook below).
- **Needs you**: the figure and its stream turn red, the only other color; the stream
  freezes, and a "!" blinks.
- **Done**: a slow green stream and a check.
- **Idle**: not in the falls; the sidebar still lists it.

Click a figure to go to its agent. Switch with `herdr-app do layout.switch --name Matrix-Falls`.
Props of the `falls` block: `{"demo": true}`, `{"calm": true}` (nothing moves), `{"lang": "en"}`,
`{"colors": true}` (each figure and stream in its agent's color).

## Install

Ask your agent to add `herdr.dev/layouts/przemyslvw/pixel-flotilla`, or:

```sh
git clone https://github.com/przemyslvw/pixel-flotilla
cd pixel-flotilla
tools/install.sh
herdr-app do layout.switch --name Pixel-Flotilla
```

`ctrl-shift-l` switches back to your previous layout; deleting the files removes it. Run
`tools/install.sh` again after a `git pull`.

For smaller windows, `Pixel-Flotilla-Compact` uses a 78 px strip:

```sh
herdr-app do layout.switch --name Pixel-Flotilla-Compact
```

To stop decorative motion (twinkling, bobbing and blinking), add `"calm": true` to the
flotilla block's `props` in either layout. Working ships still move to show their status, and
only the hourly comet still crosses, quietly.

To see the sky events without waiting for the clock, set the props to `{"demo": "sky"}`;
to watch a day go by in 20 seconds (the planet turning, the moon crossing and changing phase,
the ringed planet drifting across, the sky going from night to dawn, day and dusk),
`{"demo": "time"}`.

### Activity hook (optional, Claude Code)

```sh
tools/install.sh --integrations
```

This links `integrations/claude-code/pixel-flotilla-activity.py` to
`~/.claude/hooks/pixel-flotilla-activity.py`. Then register it in `~/.claude/settings.json` for
`UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `PostToolUseFailure`, `PreCompact`,
`SubagentStart`, `SubagentStop`, `Stop`, `SessionStart` and `SessionEnd`, each with an entry like:

```json
{ "hooks": [{ "type": "command", "command": "python3 -I \"$HOME/.claude/hooks/pixel-flotilla-activity.py\" 2>/dev/null || true", "async": true }] }
```

It runs in the background (`async`), so it never slows Claude down, and does nothing outside
Herdr. It writes `~/.local/state/pixel-flotilla/<terminal>.json`, which the mod reads once a
second while a Claude Code agent works.

### Agenda (optional)

```sh
tools/agenda.py add --in 5d --title "Finish the login refactor" --task "Check PR #42, then step 3 of docs/PLAN.md."
tools/agenda.py add --at "2026-12-14 10:00" --title "Release notes" --new --task "Write the release notes for v2."
tools/agenda.py list            # also: snooze <id> (+1 day) or --in 2d, done <id>, rm <id>
```

Run from inside Claude Code (its Bash tool), `add` resumes that session by default
(`$CLAUDE_CODE_SESSION_ID`, else the activity hook's file); `--new` starts a fresh `claude`,
`--shell` opens a plain shell. Day counts land at 09:00. `tools/install.sh --integrations` also
links the `/zaplanuj` skill, which lets Claude write the entry for you. Items live in
`~/.local/state/pixel-flotilla-agenda/agenda.json`. Nothing starts without a click.

## What it reads and runs

- The activity files above, if the hook is installed.
- Once per start, `sh` to read your system language.
- The local clock, for the quarter-hour sky events (one timer waiting for the next quarter) and
  for the planet's turn, the moon, the far planet and the sky's tint (checked once a minute,
  offline: the moon's phase and the sun's altitude are computed).
- The themed Spaces clone retains the stock behavior: read-only Git queries in space folders,
  folder watches, and `hc` machine discovery/management through Herdr.
- The agenda chip reads and writes `~/.local/state/pixel-flotilla-agenda/agenda.json` (a folder
  watch plus a check once a minute), runs `mkdir -p` and `sh` (language) once, `test -d` on the
  item's folder before opening it, and opens tabs (on this computer) only when you click.
- No direct network calls; remote machines use Herdr's existing connections.

## Remake the art

```sh
python3 -I tools/gen_bg.py mods/pixel-flotilla/art/bg.png
python3 -I tools/gen_sprites.py mods/pixel-flotilla/art
python3 -I tools/gen_preview.py screenshot.png preview.png
```

Both need Pillow. Ships, flames, badges, the home planet (48 frames of one turn), the moon's
8 phases, the far ringed planet and the asteroids are drawn in `tools/gen_sprites.py` on small
grids, upscaled x3. The planet's land comes from `tools/earth-land.png`, a 360x180 mask baked
from Natural Earth's public-domain 1:110m land polygons by `tools/gen_earth_map.py`.
`tools/gen_preview.py` builds the gallery poster from `bg.png` and the real demo-mode
`screenshot.png`: the fleet strip upscaled x3, the whole window as an inset, and a headline.

Matrix Falls' glyph font, background and figures come from one script (Pillow and fontTools):

```sh
python3 -P tools/gen_matrix.py mods/matrix-falls
```

## License

MIT, see `LICENSE`.

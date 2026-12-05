---
name: zaplanuj
description: Plan this Claude Code session (or a fresh task) to come back on a later day in the Herdr app - an entry in the Pixel Flotilla agenda that posts a toast when it is due and, on click, opens a tab resuming this session with a first message. Use when the user says "zaplanuj", "zaplanuj kontynuację za 5 dni", "wróćmy do tego w poniedziałek", "przypomnij mi o tym jutro", "odłóż to na za tydzień", "schedule this for later", "remind me in 3 days", "continue this on Friday". Also to list, move or drop planned items ("co mam zaplanowane", "usuń z agendy").
---

# zaplanuj - the Herdr agenda

The agenda is a file the `pixel-flotilla-agenda` mod watches
(`~/.local/state/pixel-flotilla-agenda/agenda.json`). When an item is due, while Herdr
runs or the first time it starts after that, the mod posts a toast; clicking it opens a
tab in the item's folder running `claude --resume <session>` with the item's task as the
first message, and marks the item done. The status bar chip lists the items.

The script is `tools/agenda.py` in the repo this skill links to:

```bash
AGENDA="$(dirname "$(readlink -f ~/.claude/skills/zaplanuj/SKILL.md)")/../../../../tools/agenda.py"
python3 "$AGENDA" list
```

## Adding an item

1. **When.** Turn the user's words into `--in` or `--at`:
   - "za 5 dni" -> `--in 5d`, "za tydzień" -> `--in 1w`, "za 3 godziny" -> `--in 3h`.
   - A weekday or a date -> `--at YYYY-MM-DD` (09:00) or `--at "YYYY-MM-DD HH:MM"`.
     Work the date out from today's date in your context; say it back with the weekday.
     Give one of `--in` / `--at`, not both. A past `--at` is accepted with a warning (due at once).
   - Day counts land at 09:00 that day, hours and minutes are exact.
2. **Title.** Short, what the work is, in the user's language ("Dokończyć migrację CRM").
3. **Task: the first message the resumed session gets.** The session keeps its history,
   so do not retell it. Say what to do next and what to check first, in two or three
   sentences, for example: "Wracamy do migracji. Sprawdź, czy PR #42 jest scalony, potem
   zrób krok 3 z docs/PLAN.md." Things that may change before then (a PR, CI, a reply)
   go in as things to check, not as facts.
4. **Which agent.**
   - Default: resume this session (`$CLAUDE_CODE_SESSION_ID`, picked up by the script).
   - `--new` when the user wants a fresh start (then the task must stand on its own:
     folder, goal, files to read).
   - `--shell` for a plain reminder with a terminal, no agent (no `--task`).
5. **Folder.** Default is the current folder; `--folder` for another one.
6. Run it and tell the user the date, weekday, time and title it printed:

```bash
python3 "$AGENDA" add --in 5d --title "Dokończyć migrację CRM" \
  --task "Wracamy do migracji. Sprawdź, czy PR #42 jest scalony, potem krok 3 z docs/PLAN.md."
```

## Other commands

- `list` (pending), `list --all` (with done items, kept 30 days).
- `snooze <id>` (a day later at its own time), `snooze <id> --in 2d` (from now), `done <id>`,
  `rm <id>`; an id prefix is enough.

## Watch out

- Resuming a session that is still open in another terminal runs two copies of it. If the
  user plans to keep this session open, say so and offer `--new` instead.
- After `/clear` the session id changes: an item planned before it resumes the old
  conversation.
- Nothing opens by itself: the toast or the chip needs a click. If Herdr is not running on
  the due day, the toast comes the next time it starts.

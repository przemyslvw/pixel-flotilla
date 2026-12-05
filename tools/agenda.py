#!/usr/bin/env python3
"""Plan work for a later day in the Herdr agenda (mod pixel-flotilla-agenda).

  agenda.py add --in 5d --title "Finish the login refactor" [--task "..."] [--folder DIR]
                [--session ID | --new | --shell] [--at "2026-12-10 09:00"]
  agenda.py list [--all]
  agenda.py done ID
  agenda.py rm ID
  agenda.py snooze ID [--in 2d]

`add` resumes the current Claude Code session by default: the session id comes from
$CLAUDE_CODE_SESSION_ID, else from the Pixel Flotilla hook's file for $HC_TERMINAL_ID.
--new starts a fresh `claude` with --task as its first message; --shell opens a plain shell.
A day count (--in 5d, 1w) lands at 09:00 that day; hours and minutes (--in 3h) are exact.
`snooze ID` moves an item a day at its own time of day (an overdue one to the first such time
still ahead), like the list's "+1 day"; `snooze ID --in 2d` counts from now instead.
The file is ~/.local/state/pixel-flotilla-agenda/agenda.json; the mod watches it and writes it
too (marking items done), so every change here re-reads the file just before replacing it and
starts over if it changed.
Standard library only.
"""

import argparse
import datetime as dt
import json
import os
import re
import secrets
import sys
import tempfile

DIR = os.path.expanduser("~/.local/state/pixel-flotilla-agenda")
FILE = os.path.join(DIR, "agenda.json")
MORNING = (9, 0)
KEEP_DONE_DAYS = 30


class Changed(Exception):
    """The file changed between reading it and replacing it."""


def raw():
    try:
        with open(FILE, encoding="utf-8") as f:
            return f.read()
    except FileNotFoundError:
        return None


def parse(text):
    if text is None or not text.strip():
        return []
    try:
        data = json.loads(text)
    except ValueError:
        data = None
    items = data.get("items") if isinstance(data, dict) else None
    if not isinstance(items, list):
        sys.exit(f"agenda: {FILE} is not a readable agenda file; not touching it")
    return items


def load():
    return parse(raw())


def save(items, was):
    """Replaces the file with items, unless it no longer holds `was` (then Changed)."""
    now = dt.datetime.now().astimezone()
    cutoff = now - dt.timedelta(days=KEEP_DONE_DAYS)
    # A done item without a readable "done" time (a hand edit) is kept, not dropped as ancient.
    kept = [i for i in items if i.get("status") != "done" or not readable(i.get("done")) or parse_time(i.get("done")) > cutoff]
    os.makedirs(DIR, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=DIR, prefix=".agenda-", suffix=".json")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump({"version": 1, "items": kept}, f, ensure_ascii=False, indent=2)
            f.write("\n")
        if raw() != was:  # the mod wrote in between: the window left is the next line
            raise Changed
        os.replace(tmp, FILE)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def mutate(fn):
    """Reads the items, lets fn change them in place (and return what to print), saves.
    Starts over when the file changed under it."""
    for _ in range(5):
        was = raw()
        items = parse(was)
        out = fn(items)
        try:
            save(items, was)
            return out
        except Changed:
            continue
    sys.exit("agenda: the file kept changing; try again")


def parse_time(text):
    try:
        t = dt.datetime.fromisoformat(str(text).replace("Z", "+00:00"))
    except ValueError:
        return dt.datetime.min.replace(tzinfo=dt.timezone.utc)
    return t if t.tzinfo else t.astimezone()


def readable(text):
    return parse_time(text).year > dt.MINYEAR


def due_from(after, at, now):
    if at:
        m = re.fullmatch(r"(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}):(\d{2}))?", at.strip())
        if not m:
            sys.exit('agenda: --at takes "YYYY-MM-DD" or "YYYY-MM-DD HH:MM"')
        hour, minute = (int(m.group(2)), int(m.group(3))) if m.group(2) else MORNING
        try:
            day = dt.date.fromisoformat(m.group(1))
            return dt.datetime(day.year, day.month, day.day, hour, minute).astimezone()
        except ValueError as e:
            sys.exit(f"agenda: --at {at!r}: {e}")
    m = re.fullmatch(r"(\d+)\s*([mhdw])", (after or "").strip())
    if not m or int(m.group(1)) == 0:
        sys.exit("agenda: give --in 5d / 1w / 3h / 30m, or --at DATE")
    n, unit = int(m.group(1)), m.group(2)
    if unit in "mh":
        return now + dt.timedelta(minutes=n if unit == "m" else 60 * n)
    day = (now + dt.timedelta(days=n * (7 if unit == "w" else 1))).date()
    return dt.datetime(day.year, day.month, day.day, *MORNING).astimezone()


def current_session():
    sid = os.environ.get("CLAUDE_CODE_SESSION_ID")
    if sid:
        return sid
    term = os.environ.get("HC_TERMINAL_ID")
    if term:
        path = os.path.expanduser(f"~/.local/state/pixel-flotilla/{term}.json")
        try:
            with open(path, encoding="utf-8") as f:
                return json.load(f).get("session")
        except (OSError, ValueError):
            pass
    return None


def next_day(due, now):
    """A day later at the same time of day, then on until it is ahead of now (agenda.js snooze)."""
    # On the local wall clock, like agenda.js (setDate): a fixed offset from the file would turn
    # 09:00 into 10:00 across a daylight saving change.
    start = parse_time(due) if readable(due) else now  # a broken due time: count from now
    wall = start.astimezone().replace(tzinfo=None) + dt.timedelta(days=1)
    while wall.astimezone() <= now:
        wall += dt.timedelta(days=1)
    return wall.astimezone()


def find(items, ident):
    hits = [i for i in items if str(i.get("id", "")).startswith(ident)]
    if len(hits) != 1:
        sys.exit(f"agenda: {'no item' if not hits else 'more than one item'} matches {ident!r}")
    return hits[0]


def cmd_add(a):
    now = dt.datetime.now().astimezone()
    due = due_from(a.after, a.at, now)
    if due <= now:
        print(f"agenda: {due:%Y-%m-%d %H:%M} has passed: the item is due at once", file=sys.stderr)
    folder = os.path.abspath(os.path.expanduser(a.folder or os.getcwd()))
    item = {"id": secrets.token_hex(4), "due": due.isoformat(timespec="seconds"), "title": a.title,
            "folder": folder, "status": "pending", "created": now.isoformat(timespec="seconds")}
    if a.shell:
        pass
    elif a.new:
        item["argv"] = ["claude"]
    else:
        sid = a.session or current_session()
        if not sid:
            sys.exit("agenda: no Claude session id here (no $CLAUDE_CODE_SESSION_ID); pass --session, --new or --shell")
        item["session"] = sid
        item["argv"] = ["claude", "--resume", sid]
    if a.task:
        if a.shell:
            sys.exit("agenda: --task needs an agent (drop --shell)")
        item["task"] = a.task
    mutate(lambda items: items.append(item))
    print(f"{item['id']}  {due:%Y-%m-%d %H:%M}  {a.title}  ({' '.join(item.get('argv', ['shell']))} in {folder})")


def cmd_list(a):
    items = sorted(load(), key=lambda i: parse_time(i.get("due")))
    shown = [i for i in items if a.all or i.get("status") == "pending"]
    if not shown:
        print("agenda: nothing planned")
    for i in shown:
        mark = "" if i.get("status") == "pending" else f"  [{i.get('status')}]"
        print(f"{i.get('id')}  {parse_time(i.get('due')):%Y-%m-%d %H:%M}  {i.get('title')}  ({i.get('folder')}){mark}")


def cmd_done(a):
    def fn(items):
        item = find(items, a.id)
        item["status"] = "done"
        item["done"] = dt.datetime.now().astimezone().isoformat(timespec="seconds")
        return item
    print(f"done: {mutate(fn)['title']}")


def cmd_rm(a):
    def fn(items):
        item = find(items, a.id)
        items.remove(item)
        return item
    print(f"removed: {mutate(fn)['title']}")


def cmd_snooze(a):
    def fn(items):
        item = find(items, a.id)
        now = dt.datetime.now().astimezone()
        due = due_from(a.after, None, now) if a.after else next_day(item.get("due"), now)
        item["due"] = due.isoformat(timespec="seconds")
        item["status"] = "pending"
        item.pop("done", None)
        return item
    item = mutate(fn)
    print(f"{item['id']}  {parse_time(item['due']):%Y-%m-%d %H:%M}  {item['title']}")


def main():
    p = argparse.ArgumentParser(description="Plan work for a later day in the Herdr agenda.")
    sub = p.add_subparsers(dest="cmd", required=True)
    add = sub.add_parser("add", help="plan an item")
    when = add.add_mutually_exclusive_group()
    when.add_argument("--in", dest="after", help="5d, 1w, 3h, 30m")
    when.add_argument("--at", help='"YYYY-MM-DD" (09:00) or "YYYY-MM-DD HH:MM"')
    add.add_argument("--title", required=True)
    add.add_argument("--task", help="the agent's first message when the item opens")
    add.add_argument("--folder", help="default: the current folder")
    how = add.add_mutually_exclusive_group()
    how.add_argument("--session", help="the Claude session to resume (default: this one)")
    how.add_argument("--new", action="store_true", help="a fresh claude instead of resuming")
    how.add_argument("--shell", action="store_true", help="a plain shell, no agent")
    add.set_defaults(fn=cmd_add)
    ls = sub.add_parser("list", help="pending items (--all: done too)")
    ls.add_argument("--all", action="store_true")
    ls.set_defaults(fn=cmd_list)
    for name, fn in (("done", cmd_done), ("rm", cmd_rm)):
        s = sub.add_parser(name)
        s.add_argument("id")
        s.set_defaults(fn=fn)
    sn = sub.add_parser("snooze", help="a day later at its time (--in: from now)")
    sn.add_argument("id")
    sn.add_argument("--in", dest="after", help="5d, 1w, 3h, 30m from now")
    sn.set_defaults(fn=cmd_snooze)
    a = p.parse_args()
    if a.cmd == "add" and not (a.after or a.at):
        p.error("add needs --in or --at")
    a.fn(a)


if __name__ == "__main__":
    main()

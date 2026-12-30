#!/usr/bin/env python3
"""Pick up yesterday's Claude Code sessions after the computer was off.

  rano.py list [--days N] [--all] [--json]   sessions of the last working day (and today's)
  rano.py open ID [ID ...] [--dry-run]       open them in Herdr tabs: claude --resume <id>

`list` reads the transcripts Claude Code keeps in ~/.claude/projects (or $CLAUDE_CONFIG_DIR).
The last working day is the latest day before today with a session in it, so on a Monday it is
usually Friday; a day ends at 04:00, so work past midnight counts as the evening before.
--days N takes the last N calendar days instead. Sessions open right now are left out (--all
shows them). `open` never sends a message: each session waits for the person.
Standard library only; writes nothing.
"""

import argparse
import datetime as dt
import glob
import json
import os
import re
import subprocess
import sys

DAY_STARTS = dt.timedelta(hours=4)
LOOK_BACK_DAYS = 30


def config_dir():
    return os.environ.get("CLAUDE_CONFIG_DIR") or os.path.expanduser("~/.claude")


def work_day(when):
    return (when - DAY_STARTS).date()


def one_line(text, limit):
    text = " ".join(text.split())
    return text if len(text) <= limit else text[: limit - 3] + "..."


def text_of(message):
    content = message.get("content") if isinstance(message, dict) else None
    if isinstance(content, str):
        return content
    if not isinstance(content, list):
        return ""
    return "\n".join(b.get("text") or "" for b in content if isinstance(b, dict) and b.get("type") == "text")


def slug(folder):
    """The name Claude Code gives a folder's directory under projects/."""
    return re.sub(r"[^A-Za-z0-9]", "-", folder)


def read_session(path):
    """What a transcript says about its session, or None when no person worked in it."""
    project = os.path.basename(os.path.dirname(path))
    title = custom = prompt = reply = ""
    first_cwd = home_cwd = last = entry = None
    state = "done"
    human = False
    try:
        f = open(path, encoding="utf-8", errors="replace")
    except OSError:
        return None
    with f:
        for line in f:
            try:
                d = json.loads(line)
            except ValueError:
                continue  # a line cut short when the power went
            if not isinstance(d, dict):
                continue
            kind = d.get("type")
            entry = entry or d.get("entrypoint")
            if d.get("cwd"):
                first_cwd = first_cwd or d["cwd"]
                if home_cwd is None and slug(d["cwd"]) == project:
                    home_cwd = d["cwd"]
            if kind == "ai-title":
                title = d.get("aiTitle") or title
            elif kind == "custom-title":
                custom = d.get("customTitle") or custom
            if kind not in ("user", "assistant") or d.get("isSidechain") or d.get("isMeta"):
                continue
            message = d.get("message") or {}
            text = text_of(message)
            if kind == "user" and text.lstrip().startswith(("<command-", "<local-command-")):
                continue  # /clear, /model and their output: not work
            try:
                when = dt.datetime.fromisoformat(d["timestamp"].replace("Z", "+00:00")).astimezone()
            except (KeyError, ValueError, AttributeError):
                continue
            last = when
            if kind == "assistant":
                state = "interrupted" if message.get("stop_reason") == "tool_use" else "done"
                reply = text or reply
            else:
                state = "interrupted"  # a prompt or a tool result nobody answered
                if (d.get("origin") or {}).get("kind") == "human":
                    human = True
                    prompt = text or prompt
    if not human or last is None or (entry or "").startswith("sdk"):
        return None
    if state == "done" and reply.rstrip(" *_`\n").endswith("?"):
        state = "asked"
    folder = home_cwd or first_cwd or ""
    return {
        "id": os.path.splitext(os.path.basename(path))[0],
        "title": one_line(custom or title or prompt or "(no title)", 80),
        "folder": folder,
        "folder_exists": os.path.isdir(folder),
        "last": last,
        "state": state,
        "last_prompt": one_line(prompt, 200),
        "last_reply": one_line(reply[-400:], 400),
    }


def started_at(pid):
    """A process's start time in clock ticks, as Claude Code records it, or None."""
    try:
        with open(f"/proc/{pid}/stat", encoding="utf-8", errors="replace") as f:
            return f.read().rsplit(")", 1)[1].split()[19]
    except (OSError, IndexError):
        return None


def is_running(record):
    pid = record.get("pid")
    if not isinstance(pid, int) or pid <= 0:
        return False
    if os.path.isdir("/proc/self"):
        # Process ids are reused after a reboot: the start time tells them apart.
        started = started_at(pid)
        return started is not None and str(record.get("procStart", started)) == started
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        pass
    return True


def open_ids():
    """Ids of sessions some Claude Code process has open now."""
    ids = {os.environ.get("CLAUDE_CODE_SESSION_ID")} - {None, ""}
    for path in glob.glob(os.path.join(glob.escape(config_dir()), "sessions", "*.json")):
        try:
            with open(path, encoding="utf-8") as f:
                record = json.load(f)
        except (OSError, ValueError):
            continue
        if isinstance(record, dict) and record.get("sessionId") and is_running(record):
            ids.add(record["sessionId"])
    return ids


def transcripts():
    """(path, time of last write), newest first."""
    found = []
    for path in glob.glob(os.path.join(glob.escape(config_dir()), "projects", "*", "*.jsonl")):
        try:
            found.append((path, dt.datetime.fromtimestamp(os.path.getmtime(path)).astimezone()))
        except OSError:
            continue
    return sorted(found, key=lambda p: p[1], reverse=True)


def collect(now, days=None):
    """Sessions of the last working day and later, newest first."""
    today = work_day(now)
    since = today - dt.timedelta(days=(days - 1) if days else LOOK_BACK_DAYS)
    sessions = []
    for path, written in transcripts():
        # A session's last message is never newer than its file, so older files can be skipped.
        if work_day(written) < since:
            break
        s = read_session(path)
        if not s or work_day(s["last"]) < since:
            continue
        sessions.append(s)
        if not days and work_day(s["last"]) < today:
            since = work_day(s["last"])
    return sorted((s for s in sessions if work_day(s["last"]) >= since), key=lambda s: s["last"], reverse=True)


def cmd_list(args):
    running = open_ids()
    sessions = collect(dt.datetime.now().astimezone(), args.days)
    for s in sessions:
        s["open"] = s["id"] in running
    hidden = 0 if args.all else sum(s["open"] for s in sessions)
    if not args.all:
        sessions = [s for s in sessions if not s["open"]]
    if args.json:
        rows = [{**s, "last": s["last"].isoformat(timespec="minutes")} for s in sessions]
        print(json.dumps({"sessions": rows, "open_now": hidden}, ensure_ascii=False, indent=1))
        return 0
    for n, s in enumerate(sessions, 1):
        marks = [s["state"]] + ["open now"] * s["open"] + ["folder is gone"] * (not s["folder_exists"])
        print(f"{n}. {s['id'][:8]}  {s['last']:%Y-%m-%d %H:%M}  [{', '.join(marks)}]  {s['title']}")
        print(f"   {s['folder']}")
    if not sessions:
        print("No sessions to pick up.")
    if hidden:
        print(f"({hidden} more open right now)")
    return 0


def ask(*argv):
    """A Herdr program's JSON answer, or None."""
    try:
        r = subprocess.run(argv, capture_output=True, text=True, timeout=15)
        return json.loads(r.stdout) if r.returncode == 0 else None
    except (OSError, ValueError, subprocess.TimeoutExpired):
        return None


def pick_space(folder, spaces, cwds):
    """The local space for a folder: the one made for it, else one with a terminal there."""
    local = [s for s in spaces if not s.get("machine")]
    for s in local:
        if s.get("folder") == folder:
            return s
    for s in local:
        for tab in s.get("tabs") or []:
            if any(cwds.get(t.get("terminal")) == folder for t in tab.get("terminals") or []):
                return s
    return None


def open_command(session, spaces, cwds):
    run = {"folder": session["folder"], "argv": ["claude", "--resume", session["id"]], "focus": False}
    name = session["title"][:40]
    space = pick_space(session["folder"], spaces, cwds)
    if space:
        return "tab.new", {"name": name, "space": space["id"], **run}
    return "space.new", {"name": os.path.basename(session["folder"]) or name, "tab": name, "machine": "", **run}


def find(prefix):
    """The transcript path for an id or its unique prefix."""
    paths = [p for p, _ in transcripts() if os.path.basename(p).startswith(prefix)]
    if len(paths) != 1:
        raise SystemExit(f"{prefix}: " + ("no such session" if not paths else "matches several sessions, give more of the id"))
    return paths[0]


def cmd_open(args):
    # Every id is checked before the first tab opens.
    running, chosen = open_ids(), {}
    for prefix in args.ids:
        if not re.fullmatch(r"[0-9A-Za-z-]{4,}", prefix):
            raise SystemExit(f"{prefix}: not a session id (use the id from `list`, not its number)")
        s = read_session(find(prefix))
        if not s:
            raise SystemExit(f"{prefix}: nothing to resume in it")
        if s["id"] in running:
            raise SystemExit(f"{prefix}: already open; resuming it again would run two copies")
        if not s["folder_exists"]:
            raise SystemExit(f"{prefix}: its folder is gone: {s['folder']}")
        chosen[s["id"]] = s
    failed = 0
    for s in chosen.values():
        # Asked again each time: a space made for one session takes the next one of its folder.
        window = ask("herdr-app", "ls")
        if window is None:
            raise SystemExit("Herdr does not answer (`herdr-app ls`): is its window open?")
        core = ask("herdr-core", "ls", "--json") or {}
        cwds = {t.get("address"): t.get("cwd") for t in core.get("terminals") or []}
        command, options = open_command(s, window.get("spaces") or [], cwds)
        if args.dry_run:
            print(command, json.dumps(options, ensure_ascii=False))
            continue
        r = subprocess.run(["herdr-app", "do", command, json.dumps(options)], capture_output=True, text=True)
        if r.returncode:
            failed += 1
            print(f"Not opened: {s['title']}: {(r.stderr or r.stdout).strip()}", file=sys.stderr)
        else:
            print(f"Opened: {s['title']} ({s['folder']})")
    return 1 if failed else 0


def positive(text):
    n = int(text)
    if n < 1:
        raise argparse.ArgumentTypeError("must be 1 or more")
    return n


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="command", required=True)
    ls = sub.add_parser("list")
    ls.add_argument("--days", type=positive)
    ls.add_argument("--all", action="store_true")
    ls.add_argument("--json", action="store_true")
    ls.set_defaults(run=cmd_list)
    op = sub.add_parser("open")
    op.add_argument("ids", nargs="+", metavar="ID")
    op.add_argument("--dry-run", action="store_true")
    op.set_defaults(run=cmd_open)
    args = p.parse_args()
    return args.run(args)


if __name__ == "__main__":
    sys.exit(main())

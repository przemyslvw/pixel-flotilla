#!/usr/bin/env python3
"""pixel-flotilla: what a Claude Code agent is doing, for its ship in Herdr.

Claude Code command hook, registered with "async": true so it never blocks Claude.
Writes ~/.local/state/pixel-flotilla/<HC_TERMINAL_ID>.json, read by
~/.config/herdr-app/mods/pixel-flotilla/activity.js while Herdr says the agent is "working".

  act    think | scan (read/search) | build (edit) | run (bash) | test | web | compact | done
  since  when act started (ms)       t     last event (ms)
  hits   successful edits and commands this prompt      err   consecutive tool failures
  subs   running subagents           test  last test run {ok, t}
  session  Claude's session_id (new on every start and /clear); the mod keys the ship's hull by it

Outside Herdr (no HC_TERMINAL_ID) it does nothing. Subagents' own tool calls are ignored.
"""
import fcntl
import json
import os
import re
import sys
import time

term = os.environ.get("HC_TERMINAL_ID")
if not term or not re.fullmatch(r"[\w-]+", term):
    sys.exit(0)
try:
    ev = json.load(sys.stdin)
except Exception:
    sys.exit(0)

DIR = os.path.expanduser("~/.local/state/pixel-flotilla")
os.makedirs(DIR, exist_ok=True)
path = os.path.join(DIR, f"{term}.json")
name = ev.get("hook_event_name", "")
tool = ev.get("tool_name") or ""
from_sub = bool(ev.get("agent_id"))
now = int(time.time() * 1000)

cmd = str((ev.get("tool_input") or {}).get("command") or "") if tool == "Bash" else ""
cmd = re.sub(r"<<-?\s*['\"]?(\w+)['\"]?[^\n]*\n.*?\n\s*\1\b", " ", cmd, flags=re.S)  # heredoc bodies
cmd = re.sub(r"'[^']*'|\"(?:\\.|[^\"\\])*\"", "''", cmd)  # quoted text
AT = r"(?:^|[;&|(]\s*)(?:\w+=\S+\s+)*"
TEST = re.compile(AT + r"((bun|npm|pnpm|yarn|npx|bunx)\s+(run\s+)?test|vitest|jest|pytest|playwright\s+test"
                  r"|cargo\s+test|go\s+test|phpunit|artisan\s+test|php\s+artisan\s+test|deno\s+test)\b", re.M)

READ = {"Read", "Grep", "Glob", "LS", "NotebookRead", "LSP", "ToolSearch"}
EDIT = {"Edit", "Write", "MultiEdit", "NotebookEdit"}
WEB = {"WebSearch", "WebFetch"}


def kind(t):
    if t in EDIT:
        return "build"
    if t in READ:
        return "scan"
    if t == "Bash":
        return "test" if TEST.search(cmd) else "run"
    if t in WEB or (t.startswith("mcp__") and any(k in t for k in ("search", "fetch", "docs"))):
        return "web"
    return None  # Agent, Skill, AskUserQuestion...: keep the current scene


if name == "SessionEnd":
    try:
        os.remove(path)
    except OSError:
        pass
    sys.exit(0)

with open(os.path.join(DIR, ".lock"), "w") as lock:
    fcntl.flock(lock, fcntl.LOCK_EX)
    try:
        with open(path) as f:
            s = json.load(f)
    except Exception:
        s = {}
    s.setdefault("subs", 0)
    if ev.get("session_id") and not from_sub:
        s["session"] = str(ev["session_id"])

    def act(a):
        if s.get("act") != a:
            s["act"], s["since"] = a, now

    if name == "SubagentStart":
        s["subs"] += 1
    elif name == "SubagentStop":
        s["subs"] = max(0, s["subs"] - 1)
    elif from_sub:
        pass
    elif name == "UserPromptSubmit":
        s.update(hits=0, err=0)
        act("think")
    elif name == "PreToolUse":
        k = kind(tool)
        if k:
            act(k)
    elif name == "PostToolUse":
        if tool in EDIT or tool == "Bash":
            s["hits"] = s.get("hits", 0) + 1
        s["err"] = 0
        if TEST.search(cmd):
            s["test"] = {"ok": True, "t": now}
    elif name == "PostToolUseFailure":
        s["err"] = s.get("err", 0) + 1
        if TEST.search(cmd):
            s["test"] = {"ok": False, "t": now}
    elif name == "PreCompact":
        act("compact")
    elif name == "SessionStart":
        if ev.get("source") == "compact":
            act("think")
        else:
            s.update(subs=0, err=0, hits=0)
            act("done")
    elif name == "Stop":
        s["subs"] = 0
        act("done")
    s["t"] = now
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(s, f)
    os.replace(tmp, path)

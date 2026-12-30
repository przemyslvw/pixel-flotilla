"""tools/rano.py, run against a throwaway HOME with stand-ins for the Herdr programs.

Run: python3 -m unittest discover -s tests
"""

import datetime as dt
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCRIPT = os.path.join(REPO, "tools", "rano.py")


def noon(days_ago):
    day = (dt.datetime.now().astimezone() - dt.timedelta(hours=4)).date() - dt.timedelta(days=days_ago)
    return dt.datetime.combine(day, dt.time(12)).astimezone()


class RanoCli(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.home = os.path.realpath(self.tmp.name)
        self.bin = os.path.join(self.home, "bin")
        self.log = os.path.join(self.home, "calls")
        self.folder = os.path.join(self.home, "code", "app")
        os.makedirs(self.bin)
        os.makedirs(self.folder)
        self.env = {"HOME": self.home, "PATH": self.bin + os.pathsep + os.environ.get("PATH", "")}
        self.herdr([])

    def herdr(self, spaces, terminals=()):
        def program(name, answer, log=""):
            path = os.path.join(self.bin, name)
            with open(path, "w", encoding="utf-8") as f:
                f.write(f"#!{sys.executable}\nimport json, sys\n{log}\nif 'ls' in sys.argv: print({json.dumps(answer)!r})\n")
            os.chmod(path, 0o755)
        program("herdr-app", {"spaces": spaces},
                f"if sys.argv[1] == 'do': open({self.log!r}, 'a').write(json.dumps(sys.argv[2:]) + '\\n')")
        program("herdr-core", {"terminals": list(terminals)})

    def session(self, sid, when, *records, folder=None, title="Fix login", entrypoint="cli"):
        folder = folder or self.folder
        where = os.path.join(self.home, ".claude/projects", re.sub(r"[^A-Za-z0-9]", "-", folder))
        os.makedirs(where, exist_ok=True)
        path = os.path.join(where, sid + ".jsonl")
        records = records or (self.user("do it"), self.reply("Finished."))
        with open(path, "w", encoding="utf-8") as f:
            for r in records:
                f.write(json.dumps({"cwd": folder, "entrypoint": entrypoint, "sessionId": sid,
                                    "timestamp": when.astimezone(dt.timezone.utc).isoformat().replace("+00:00", "Z"), **r}) + "\n")
            f.write(json.dumps({"type": "ai-title", "aiTitle": title, "sessionId": sid}) + "\n")
        os.utime(path, (when.timestamp(), when.timestamp()))
        return path

    @staticmethod
    def user(text, **extra):
        return {"type": "user", "origin": {"kind": "human"}, "message": {"role": "user", "content": text}, **extra}

    @staticmethod
    def reply(text, stop="end_turn"):
        return {"type": "assistant", "message": {"content": [{"type": "text", "text": text}], "stop_reason": stop}}

    def run_cli(self, *args, ok=True, **env):
        r = subprocess.run([sys.executable, "-I", SCRIPT, *args], env={**self.env, **env}, cwd=self.home,
                           capture_output=True, text=True)
        if ok:
            self.assertEqual(r.returncode, 0, r.stderr)
        return r

    def listed(self, *args, **env):
        return json.loads(self.run_cli("list", "--json", *args, **env).stdout)["sessions"]

    def ids(self, *args, **env):
        return [s["id"] for s in self.listed(*args, **env)]

    def calls(self):
        if not os.path.exists(self.log):
            return []
        with open(self.log, encoding="utf-8") as f:
            return [(c[0], json.loads(c[1])) for c in map(json.loads, f)]

    def test_last_working_day_skips_empty_days(self):
        self.session("aaaa-today", noon(0))
        self.session("bbbb-friday", noon(3))
        self.session("cccc-thursday", noon(4))
        self.assertEqual(self.ids(), ["aaaa-today", "bbbb-friday"])
        self.assertEqual(self.ids("--days", "5"), ["aaaa-today", "bbbb-friday", "cccc-thursday"])

    def test_work_past_midnight_belongs_to_the_evening_before(self):
        self.session("aaaa-evening", noon(1))
        self.session("bbbb-night", noon(1) + dt.timedelta(hours=14))
        self.assertEqual(self.ids(), ["bbbb-night", "aaaa-evening"])

    def test_a_file_touched_later_does_not_move_its_session(self):
        path = self.session("aaaa-old", noon(5))
        os.utime(path)
        self.session("bbbb-yesterday", noon(1))
        self.assertEqual(self.ids(), ["bbbb-yesterday"])

    def test_states(self):
        self.session("aaaa", noon(1), self.user("go"), self.reply("", "tool_use"))
        self.session("bbbb", noon(1), self.user("go"), self.reply("Should I merge it?**"))
        self.session("cccc", noon(1), self.user("go"), self.reply("Done."),
                     {"type": "user", "message": {"content": "<command-name>/model</command-name>"}})
        self.session("dddd", noon(1), self.user("go"))
        self.assertEqual({s["id"]: s["state"] for s in self.listed()},
                         {"aaaa": "interrupted", "bbbb": "asked", "cccc": "done", "dddd": "interrupted"})

    def test_leaves_out_scripts_and_sessions_without_a_person(self):
        self.session("aaaa", noon(1), entrypoint="sdk-cli")
        self.session("bbbb", noon(1), {"type": "user", "message": {"content": "note"}}, self.reply("ok"))
        self.assertEqual(self.ids(), [])

    def test_survives_a_line_cut_short(self):
        path = self.session("aaaa", noon(1))
        with open(path, "a", encoding="utf-8") as f:
            f.write('{"type": "assis')
        os.utime(path, (noon(1).timestamp(),) * 2)
        self.assertEqual(self.ids(), ["aaaa"])

    @unittest.skipUnless(os.path.isdir("/proc/self"), "needs /proc")
    def test_open_sessions_are_hidden_but_a_reused_pid_is_not_open(self):
        self.session("aaaa", noon(1))
        self.session("bbbb", noon(1))
        with open("/proc/self/stat", encoding="utf-8") as f:
            started = f.read().rsplit(")", 1)[1].split()[19]
        os.makedirs(os.path.join(self.home, ".claude/sessions"))
        for name, sid, start in (("1", "aaaa", started), ("2", "bbbb", "1")):
            with open(os.path.join(self.home, ".claude/sessions", name + ".json"), "w", encoding="utf-8") as f:
                json.dump({"pid": os.getpid(), "sessionId": sid, "procStart": start}, f)
        self.assertEqual(self.ids(), ["bbbb"])
        self.assertEqual(sorted(self.ids("--all")), ["aaaa", "bbbb"])
        r = self.run_cli("open", "bbbb", "aaaa", ok=False)
        self.assertIn("already open", r.stderr)
        self.assertEqual(self.calls(), [])

    def test_the_session_asking_is_hidden(self):
        self.session("aaaa", noon(1))
        self.assertEqual(self.ids(CLAUDE_CODE_SESSION_ID="aaaa"), [])

    def test_opens_in_the_space_of_the_folder(self):
        self.session("aaaa-1", noon(1))
        self.herdr([{"id": "remote", "folder": self.folder, "machine": "vps"},
                    {"id": "other", "folder": self.home, "machine": None},
                    {"id": "mine", "folder": self.folder, "machine": None}])
        self.run_cli("open", "aaaa")
        self.assertEqual(self.calls(), [("tab.new", {
            "name": "Fix login", "space": "mine", "folder": self.folder,
            "argv": ["claude", "--resume", "aaaa-1"], "focus": False})])

    def test_opens_in_a_space_with_a_terminal_in_the_folder(self):
        self.session("aaaa", noon(1))
        self.herdr([{"id": "s1", "folder": self.home, "machine": None, "tabs": [{"terminals": [{"terminal": "t4"}]}]}],
                   [{"address": "t4", "cwd": self.folder}])
        self.run_cli("open", "aaaa")
        self.assertEqual(self.calls()[0][1]["space"], "s1")

    def test_makes_a_space_when_none_fits(self):
        self.session("aaaa", noon(1))
        self.herdr([{"id": "s1", "folder": "/elsewhere", "machine": None}])
        self.run_cli("open", "aaaa")
        command, options = self.calls()[0]
        self.assertEqual((command, options["name"], options["machine"]), ("space.new", "app", ""))

    def test_dry_run_opens_nothing(self):
        self.session("aaaa", noon(1))
        self.assertIn("--resume", self.run_cli("open", "aaaa", "--dry-run").stdout)
        self.assertEqual(self.calls(), [])

    def test_refuses_unknown_ambiguous_and_folderless(self):
        self.session("aaaa-1", noon(1))
        self.session("aaaa-2", noon(1))
        self.session("bbbb", noon(1), folder=os.path.join(self.home, "gone"))
        for sid, why in (("zzzz", "no such"), ("aaaa", "several"), ("bbbb", "folder is gone"), ("1", "not a session id")):
            r = self.run_cli("open", sid, ok=False)
            self.assertNotEqual(r.returncode, 0)
            self.assertIn(why, r.stderr)
        self.assertEqual(self.calls(), [])


if __name__ == "__main__":
    unittest.main()

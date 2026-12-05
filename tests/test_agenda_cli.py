"""tools/agenda.py, run against a throwaway HOME.

Run: python3 -m unittest discover -s tests
"""

import datetime as dt
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import unittest

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCRIPT = os.path.join(REPO, "tools", "agenda.py")


class AgendaCli(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = self.tmp.name
        self.file = os.path.join(self.home, ".local/state/pixel-flotilla-agenda/agenda.json")
        self.env = {"HOME": self.home, "PATH": os.environ.get("PATH", ""), "TZ": "Europe/Warsaw",
                    "CLAUDE_CODE_SESSION_ID": "sess-1"}

    def tearDown(self):
        self.tmp.cleanup()

    def run_cli(self, *args, env=None, ok=True):
        r = subprocess.run([sys.executable, "-I", SCRIPT, *args], env=env or self.env, cwd=self.home,
                           capture_output=True, text=True)
        if ok:
            self.assertEqual(r.returncode, 0, r.stderr)
        return r

    def items(self):
        with open(self.file, encoding="utf-8") as f:
            return json.load(f)["items"]

    def write(self, items):
        os.makedirs(os.path.dirname(self.file), exist_ok=True)
        with open(self.file, "w", encoding="utf-8") as f:
            json.dump({"version": 1, "items": items}, f)

    def due(self, item):
        return dt.datetime.fromisoformat(item["due"])

    def test_add_days_lands_at_nine_and_resumes_this_session(self):
        before = (dt.datetime.now().astimezone() + dt.timedelta(days=5)).date()
        self.run_cli("add", "--in", "5d", "--title", "T", "--task", "go on")
        after = (dt.datetime.now().astimezone() + dt.timedelta(days=5)).date()
        (item,) = self.items()
        self.assertIn(self.due(item).date(), {before, after})  # either side of midnight
        self.assertEqual((self.due(item).hour, self.due(item).minute), (9, 0))
        self.assertEqual(item["argv"], ["claude", "--resume", "sess-1"])
        self.assertEqual(item["task"], "go on")
        self.assertEqual(item["folder"], os.path.realpath(self.home))
        self.assertEqual(item["status"], "pending")

    def test_add_hours_is_exact(self):
        before = dt.datetime.now().astimezone()
        self.run_cli("add", "--in", "3h", "--title", "T", "--new")
        (item,) = self.items()
        delta = self.due(item) - before
        self.assertTrue(dt.timedelta(hours=3) - dt.timedelta(seconds=5) <= delta <= dt.timedelta(hours=3, seconds=5))
        self.assertEqual(item["argv"], ["claude"])

    def test_shell_has_no_argv(self):
        self.run_cli("add", "--at", "2026-12-14 10:30", "--title", "T", "--shell")
        (item,) = self.items()
        self.assertNotIn("argv", item)
        self.assertEqual(self.due(item).strftime("%Y-%m-%d %H:%M"), "2026-12-14 10:30")

    def test_session_from_the_hook_file(self):
        env = dict(self.env, HC_TERMINAL_ID="t9")
        del env["CLAUDE_CODE_SESSION_ID"]
        hook = os.path.join(self.home, ".local/state/pixel-flotilla/t9.json")
        os.makedirs(os.path.dirname(hook))
        with open(hook, "w") as f:
            json.dump({"session": "from-hook"}, f)
        self.run_cli("add", "--in", "1d", "--title", "T", env=env)
        self.assertEqual(self.items()[0]["argv"], ["claude", "--resume", "from-hook"])

    def test_no_session_is_a_message_not_a_traceback(self):
        env = dict(self.env)
        del env["CLAUDE_CODE_SESSION_ID"]
        r = self.run_cli("add", "--in", "1d", "--title", "T", env=env, ok=False)
        self.assertEqual(r.returncode, 1)
        self.assertIn("no Claude session id", r.stderr)
        self.assertNotIn("Traceback", r.stderr)

    def test_bad_date_is_a_message_not_a_traceback(self):
        r = self.run_cli("add", "--at", "2026-13-10", "--title", "T", "--shell", ok=False)
        self.assertEqual(r.returncode, 1)
        self.assertIn("--at", r.stderr)
        self.assertNotIn("Traceback", r.stderr)

    def test_broken_file_is_left_alone(self):
        os.makedirs(os.path.dirname(self.file))
        with open(self.file, "w") as f:
            f.write("{broken")
        r = self.run_cli("add", "--in", "1d", "--title", "T", "--shell", ok=False)
        self.assertEqual(r.returncode, 1)
        self.assertIn("not a readable agenda file", r.stderr)
        self.assertNotIn("Traceback", r.stderr)
        with open(self.file) as f:
            self.assertEqual(f.read(), "{broken")

    def test_snooze_moves_a_future_item_one_day_at_its_time(self):
        due = (dt.datetime.now().astimezone() + dt.timedelta(days=5)).replace(hour=14, minute=15, second=0, microsecond=0)
        self.write([{"id": "abcd1234", "due": due.isoformat(), "title": "T", "status": "pending"}])
        self.run_cli("snooze", "abcd")
        self.assertEqual(self.due(self.items()[0]), due + dt.timedelta(days=1))

    def test_snooze_moves_an_overdue_item_to_the_next_time_ahead(self):
        now = dt.datetime.now().astimezone()
        due = (now - dt.timedelta(days=3)).replace(second=0, microsecond=0) - dt.timedelta(minutes=1)
        self.write([{"id": "abcd1234", "due": due.isoformat(), "title": "T", "status": "pending"}])
        self.run_cli("snooze", "abcd")
        new = self.due(self.items()[0])
        self.assertGreater(new, now)
        self.assertLessEqual(new - now, dt.timedelta(days=1))
        self.assertEqual((new.hour, new.minute), (due.hour, due.minute))

    def test_snooze_keeps_the_wall_clock_across_daylight_saving(self):
        # Warsaw goes to summer time on the last Sunday of March: 09:00 the day before, snoozed,
        # stays 09:00 (+02:00), not 10:00. Next year's change, so the item is never overdue.
        year = dt.date.today().year + 1
        change = max(dt.date(year, 3, d) for d in range(25, 32) if dt.date(year, 3, d).weekday() == 6)
        before = change - dt.timedelta(days=1)
        self.write([{"id": "abcd1234", "due": f"{before.isoformat()}T09:00:00+01:00", "title": "T", "status": "pending"}])
        self.run_cli("snooze", "abcd")
        new = self.due(self.items()[0])
        self.assertEqual(new, dt.datetime.fromisoformat(f"{change.isoformat()}T09:00:00+02:00"))
        self.assertEqual(new.utcoffset(), dt.timedelta(hours=2))

    def test_past_at_warns_and_in_with_at_is_refused(self):
        r = self.run_cli("add", "--at", "2026-01-01", "--title", "T", "--shell")
        self.assertIn("has passed", r.stderr)
        self.assertEqual(len(self.items()), 1)
        r = self.run_cli("add", "--in", "1d", "--at", "2030-01-01", "--title", "T", "--shell", ok=False)
        self.assertEqual(r.returncode, 2)
        self.assertIn("not allowed with", r.stderr)

    def test_snooze_in_counts_from_now(self):
        self.write([{"id": "abcd1234", "due": "2030-01-01T12:00:00+01:00", "title": "T", "status": "done",
                     "done": dt.datetime.now().astimezone().isoformat()}])
        before = (dt.datetime.now().astimezone() + dt.timedelta(days=2)).date()
        self.run_cli("snooze", "abcd", "--in", "2d")
        after = (dt.datetime.now().astimezone() + dt.timedelta(days=2)).date()
        item = self.items()[0]
        self.assertIn(self.due(item).date(), {before, after})  # either side of midnight
        self.assertEqual(item["status"], "pending")
        self.assertNotIn("done", item)

    def test_done_rm_and_ambiguous_ids(self):
        self.write([{"id": "aa11", "due": "2030-01-01T09:00:00+01:00", "title": "A", "status": "pending"},
                    {"id": "aa22", "due": "2030-01-02T09:00:00+01:00", "title": "B", "status": "pending"}])
        r = self.run_cli("done", "aa", ok=False)
        self.assertIn("more than one", r.stderr)
        self.run_cli("done", "aa1")
        self.assertEqual([i["status"] for i in self.items()], ["done", "pending"])
        self.run_cli("rm", "aa2")
        self.assertEqual([i["id"] for i in self.items()], ["aa11"])

    def test_broken_times_are_kept_and_snooze_counts_from_now(self):
        self.write([{"id": "nodone1", "due": "2026-01-01T09:00:00+01:00", "title": "N", "status": "done"},
                    {"id": "baddue1", "due": "not a date", "title": "B", "status": "pending"}])
        self.run_cli("snooze", "baddue")
        items = {i["id"]: i for i in self.items()}
        self.assertIn("nodone1", items, "a done item without a done time is not dropped")
        new = self.due(items["baddue1"])
        now = dt.datetime.now().astimezone()
        self.assertTrue(now < new <= now + dt.timedelta(days=1, minutes=1))

    def test_done_items_older_than_30_days_are_dropped(self):
        old = (dt.datetime.now().astimezone() - dt.timedelta(days=31)).isoformat()
        new = (dt.datetime.now().astimezone() - dt.timedelta(days=2)).isoformat()
        self.write([{"id": "old1", "due": old, "title": "O", "status": "done", "done": old},
                    {"id": "new1", "due": new, "title": "N", "status": "done", "done": new}])
        self.run_cli("add", "--in", "1d", "--title", "T", "--shell")
        self.assertEqual(sorted(i["id"] for i in self.items() if i["status"] == "done"), ["new1"])


class Conflicts(unittest.TestCase):
    """A write by the mod between the CLI's read and its replace is kept, not overwritten."""

    def test_mutate_starts_over_when_the_file_changed(self):
        with tempfile.TemporaryDirectory() as home:
            old_home = os.environ.get("HOME")
            os.environ["HOME"] = home
            try:
                sys.dont_write_bytecode = True  # no tools/__pycache__ from this import
                spec = importlib.util.spec_from_file_location("agenda_cli", SCRIPT)
                agenda = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(agenda)
            finally:
                if old_home is None:
                    del os.environ["HOME"]
                else:
                    os.environ["HOME"] = old_home
            os.makedirs(agenda.DIR)
            with open(agenda.FILE, "w") as f:
                json.dump({"version": 1, "items": [{"id": "x", "due": "2030-01-01T09:00:00+01:00",
                                                    "title": "X", "status": "pending"}]}, f)
            calls = []

            def fn(items):
                calls.append(1)
                if len(calls) == 1:  # the mod marks x done while the CLI works
                    with open(agenda.FILE, "w") as f:
                        json.dump({"version": 1, "items": [dict(items[0], status="done",
                                                                done=dt.datetime.now().astimezone().isoformat())]}, f)
                items.append({"id": "y", "due": "2030-01-02T09:00:00+01:00", "title": "Y", "status": "pending"})

            agenda.mutate(fn)
            with open(agenda.FILE) as f:
                items = json.load(f)["items"]
            self.assertEqual(len(calls), 2)
            self.assertEqual([(i["id"], i["status"]) for i in items], [("x", "done"), ("y", "pending")])
            self.assertEqual([n for n in os.listdir(agenda.DIR) if n.startswith(".agenda-")], [], "no temp files left")


if __name__ == "__main__":
    unittest.main()

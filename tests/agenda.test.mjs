// The agenda's pure logic (mods/pixel-flotilla-agenda/agenda.js).
// Run: TZ=Europe/Warsaw node --test tests/agenda.test.mjs   (the dates below are Warsaw times)

import { test } from "node:test";
import assert from "node:assert/strict";
import { parse, serialize, pending, recent, pick, openCommand, toastKey, isDue, change, later, snooze, markDone, when, short } from "../mods/pixel-flotilla-agenda/agenda.js";

const NOW = Date.parse("2026-12-05T22:00:00+01:00");
const item = (id, due, extra = {}) => ({ id, due, title: id.toUpperCase(), status: "pending", ...extra });

test("the suite runs in Europe/Warsaw", () => {
  assert.equal(new Date(NOW).getTimezoneOffset(), -60, "run with TZ=Europe/Warsaw");
});

test("parse: empty or missing file is an empty agenda, broken text is null", () => {
  assert.deepEqual(parse(null), []);
  assert.deepEqual(parse("  "), []);
  assert.equal(parse("{broken"), null);
  assert.equal(parse('{"items": 3}'), null);
  assert.equal(parse("[]"), null);
  const items = [item("a", "2026-12-10T09:00:00+01:00")];
  assert.deepEqual(parse(serialize(items)), items);
});

test("pending: only pending items with a readable time, soonest first", () => {
  const items = [
    item("b", "2026-12-10T09:00:00+01:00"),
    item("a", "2026-12-01T09:00:00+01:00"),
    item("c", "not a date"),
    item("d", "2026-12-02T09:00:00+01:00", { status: "done" }),
    { due: "2026-12-03T09:00:00+01:00", status: "pending" }, // no id
    null,
  ];
  assert.deepEqual(pending(items).map((i) => i.id), ["a", "b"]);
  assert.equal(isDue(items[1], NOW), true);
  assert.equal(isDue(items[0], NOW), false);
});

test("recent: done items by when they were done, newest first, at most n", () => {
  const items = [
    item("a", "x", { status: "done", done: "2026-12-01T10:00:00Z" }),
    item("b", "x", { status: "done", done: "2026-12-03T10:00:00Z" }),
    item("c", "x", { status: "done", done: "2026-12-02T10:00:00Z" }),
    item("d", "x", { status: "done" }), // no done time
    item("e", "x"),
  ];
  assert.deepEqual(recent(items).map((i) => i.id), ["b", "c", "a"]);
  assert.deepEqual(recent(items, 2).map((i) => i.id), ["b", "c"]);
});

test("pick: a pending item, or a done one for Open again, else null", () => {
  const items = [
    item("a", "2026-12-01T09:00:00+01:00"),
    item("b", "2026-12-02T09:00:00+01:00", { status: "done", done: "2026-12-03T10:00:00Z" }),
  ];
  assert.equal(pick(items, "a", false)?.id, "a");
  assert.equal(pick(items, "b", false), null, "a done item is not opened as planned work");
  assert.equal(pick(items, "b", true)?.id, "b");
  assert.equal(pick(items, "a", true), null, "Open again is for done items");
  assert.equal(pick(items, "zz", false), null);
  assert.equal(pick([], "a", true), null);
});

test("openCommand: always on this computer", () => {
  const it = item("a", "x", { title: "T".repeat(50), folder: "/w/p", argv: ["claude", "--resume", "s1"], task: "go on" });
  const remoteMatch = { id: "sp-rm", folder: "/w/p", machine: "box", active: false };
  const remoteShown = { id: "sp-rs", folder: "/x", machine: "box", active: true };
  const localMatch = { id: "sp-lm", folder: "/w/p", machine: null, active: false };
  const localShown = { id: "sp-ls", folder: "/y", machine: null, active: true };
  const localOther = { id: "sp-lo", folder: "/z", machine: null, active: false };
  const run = { folder: "/w/p", argv: ["claude", "--resume", "s1"], task: "go on" };
  // The local space with the item's folder wins, even over a remote one with the same path.
  assert.deepEqual(openCommand(it, [remoteMatch, localShown, localMatch]), ["tab.new", { name: "T".repeat(40), space: "sp-lm", ...run }]);
  // No folder match: the shown space when it is local.
  assert.equal(openCommand(it, [localOther, localShown])[1].space, "sp-ls");
  // The shown space is remote: the first local space, never the shown one.
  assert.equal(openCommand(it, [remoteShown, remoteMatch, localOther])[1].space, "sp-lo");
  // Only remote spaces: a new space on this computer.
  assert.deepEqual(openCommand(it, [remoteShown, remoteMatch]), ["space.new", { tab: "T".repeat(40), machine: "", ...run }]);
  assert.deepEqual(openCommand(it, []), ["space.new", { tab: "T".repeat(40), machine: "", ...run }]);
  // A shell item: no argv, no task.
  assert.deepEqual(openCommand(item("b", "x", { folder: "/w/q" }), [localShown]), ["tab.new", { name: "B", space: "sp-ls", folder: "/w/q" }]);
});

test("toastKey: a snoozed item is a new toast, the same item at the same time is not", () => {
  const a = item("a", "2026-12-01T09:00:00+01:00");
  assert.equal(toastKey(a), toastKey({ ...a, title: "renamed" }));
  assert.notEqual(toastKey(a), toastKey(snooze(a, NOW)));
  assert.notEqual(toastKey(a), toastKey(item("b", a.due)));
});

test("markDone and change leave the other items alone", () => {
  const items = [item("a", "2026-12-01T09:00:00+01:00"), item("b", "2026-12-02T09:00:00+01:00")];
  const out = change(items, "b", (i) => markDone(i, NOW));
  assert.equal(out[0], items[0]);
  assert.equal(out[1].status, "done");
  assert.equal(out[1].done, new Date(NOW).toISOString());
  assert.equal(items[1].status, "pending", "the input is not changed");
});

test("snooze: a future item moves one day, same time of day", () => {
  const s = snooze(item("a", "2026-12-10T09:00:00+01:00"), NOW);
  assert.equal(new Date(s.due).getTime(), Date.parse("2026-12-11T09:00:00+01:00"));
});

test("snooze: an overdue item goes to the first such time still ahead", () => {
  const s = snooze(item("a", "2026-12-01T09:00:00+01:00"), NOW);
  assert.equal(new Date(s.due).getTime(), Date.parse("2026-12-06T09:00:00+01:00"));
  const early = snooze(item("a", "2026-12-05T23:30:00+01:00"), NOW); // later today, not overdue
  assert.equal(new Date(early.due).getTime(), Date.parse("2026-12-06T23:30:00+01:00"));
});

test("later: keeps 09:00 across the daylight saving change", () => {
  // Warsaw goes to summer time on 2027-03-28.
  const d = new Date(later("2027-03-27T09:00:00+01:00", 1));
  assert.equal(d.getHours(), 9);
  assert.equal(d.getTime(), Date.parse("2027-03-28T09:00:00+02:00"));
});

test("when: relative words in both languages", () => {
  const cases = [
    ["2026-12-05T09:00:00+01:00", "dziś 09:00", "today 09:00"],
    ["2026-12-06T09:00:00+01:00", "jutro 09:00", "tomorrow 09:00"],
    ["2026-12-04T09:00:00+01:00", "wczoraj 09:00", "yesterday 09:00"],
    ["2026-12-01T09:00:00+01:00", "4 dni temu", "4 days ago"],
    ["2026-12-10T09:30:00+01:00", "cz 10 gru 09:30", "Thu 10 Dec 09:30"],
  ];
  for (const [iso, pl, en] of cases) {
    assert.equal(when(iso, NOW, "pl"), pl);
    assert.equal(when(iso, NOW, "en"), en);
  }
  assert.equal(when("2026-12-06T09:00:00+01:00", NOW, "xx"), "tomorrow 09:00", "unknown language falls back to English");
});

test("short: a folder under home starts with ~", () => {
  assert.equal(short("/home/x/code/y", "/home/x"), "~/code/y");
  assert.equal(short("/home/x", "/home/x"), "~");
  assert.equal(short("/home/xy/z", "/home/x"), "/home/xy/z");
  assert.equal(short("", "/home/x"), "");
});

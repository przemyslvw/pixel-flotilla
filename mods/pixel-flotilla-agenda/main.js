// Agenda: work planned for a later day, such as "continue this Claude session in 5 days".
//
// The layout puts one copy in the status bar: a chip with what is due (or the next item). When an
// item comes due, while Herdr runs or the first time it starts after that, the chip posts a toast;
// clicking it opens a tab in the item's folder running its argv (claude --resume <session>) with its
// task as the first message, and marks the item done. Clicking the chip opens the list (a second
// copy of this mod, as a popup, props {list: true}) with Open / +1 day / Done, and the items opened
// last with Open again.
//
// Only the chip opens tabs (always on this computer, see openCommand): the toast and the list both send it `pixel-flotilla-agenda.open-<id>`
// (or `reopen-<id>`), so the popup can close at once without cutting a write short.
// Items are added by tools/agenda.py (and the /zaplanuj skill that calls it); see agenda.js for the file.
// Labels are English, or Polish when the system language is Polish (FLOTILLA_LANG=en|pl forces one).

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, run, notify, openOverlay, closeOverlay, props, readTextFile, writeTextFile, watchFolder, nextCommand, exec, home, spaces, checking } from "herdr";
import { DIR, FILE, parse, serialize, pending, recent, pick, openCommand, toastKey, isDue, change, snooze, markDone, when, short, WORDS } from "./agenda.js";

const MOD = "pixel-flotilla-agenda";
const POLL = 60_000; // due times pass without a file change; the folder watch covers edits
const ROW = 58;
const RECENT = 3;

export default class Agenda extends View {
  init(_props, cx) {
    const p = props() ?? {};
    this.list = !!p.list; // the popup copy
    this.lang = p.lang === "pl" || p.lang === "en" ? p.lang : "en";
    this.items = [];
    this.broken = false; // the file is there but not an agenda
    this.told = new Set(); // toastKey()s this copy has posted a toast for
    this.now = Date.now();
    if (checking()) return;
    this.dir = `${home()}/${DIR}`;
    this.path = `${this.dir}/${FILE}`;
    if (!p.lang) {
      cx.spawn(async (cx) => {
        try {
          const r = await exec("sh", ["-c", 'printf %s "${FLOTILLA_LANG:-${LC_ALL:-${LC_MESSAGES:-$LANG}}}"']);
          this.lang = /^pl/i.test(r.stdout.trim()) ? "pl" : "en";
          cx.notify();
        } catch {}
      });
    }
    cx.spawn(async (cx) => {
      await exec("mkdir", ["-p", this.dir]).catch(() => {});
      await this.load(cx);
      if (this.list) return;
      // The folder, not the file: tools/agenda.py replaces the file by renaming a new one over it.
      for (;;) {
        try { await watchFolder(this.dir); } catch { return; } // the timer still polls
        await this.load(cx);
      }
    });
    if (this.list) return;
    cx.timer.every(POLL, (cx) => this.load(cx));
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        try {
          if (c === "show") this.show();
          else if (c.startsWith("open-")) await this.openId(c.slice(5), false, cx);
          else if (c.startsWith("reopen-")) await this.openId(c.slice(7), true, cx);
        } catch (e) {
          // One failed command must not end the loop: toasts would stop working until a reload.
          notify({ title: WORDS[this.lang].title, body: String(e?.message ?? e), level: "error" });
        }
        cx.notify();
      }
    });
  }

  async load(cx) {
    let text = null, failed = false;
    try { text = await readTextFile(this.path); } catch { failed = true; } // null is "no file"; a throw is a read error
    const items = failed ? null : parse(text);
    this.now = Date.now();
    this.broken = items == null; // mid-write or broken: keep what was shown, say so
    if (items != null) this.items = items;
    if (!this.list && !this.broken) this.tell();
    cx.notify();
  }

  // One toast per due item per run of this copy.
  tell() {
    const w = WORDS[this.lang];
    for (const item of pending(this.items)) {
      if (!isDue(item, this.now) || this.told.has(toastKey(item))) continue;
      this.told.add(toastKey(item));
      notify({
        title: `${w.title}: ${item.title}`,
        body: `${when(item.due, this.now, this.lang)} · ${short(item.folder, home())} · ${w.toast}`,
        level: "info",
        action: { name: `${MOD}.open-${item.id}` },
      });
    }
  }

  // Changes one item in the file: read fresh, change, write only if nobody wrote in between.
  // True once written; false when the file is unreadable or kept changing.
  async update(id, fn, cx) {
    for (let tries = 0; tries < 3; tries++) {
      let text = null;
      try { text = await readTextFile(this.path); } catch { break; } // a read error is not "no file": never write over it
      const items = parse(text);
      if (items == null) break;
      try {
        await writeTextFile(this.path, serialize(change(items, id, fn)), text);
        await this.load(cx);
        return true;
      } catch {} // written under us: read again
    }
    await this.load(cx);
    return false;
  }

  // `again`: an item already done, from "Recently opened": open it, keep it done.
  // Only the chip runs this, one command at a time (the nextCommand loop awaits it), so a second
  // click for the same item finds it done and does nothing: no lock needed.
  async openId(id, again, cx) {
    await this.load(cx);
    const w = WORDS[this.lang];
    // Never open from what was shown before the file became unreadable.
    if (this.broken) return void notify({ title: w.title, body: w.broken, level: "error" });
    const item = pick(this.items, id, again);
    if (item) await this.open(item, again, cx);
    else {
      const there = this.items.find((i) => i?.id === id);
      // Gone from the file: say so. Planned again (CLI snooze) while the list showed it as opened: say
      // so too. Still there and done (a second click, the CLI): nothing to do.
      if (!there) notify({ title: w.title, body: w.gone, level: "warning" });
      else if (again && there.status === "pending") notify({ title: `${w.title}: ${there.title}`, body: w.replanned, level: "info" });
    }
  }

  async open(item, again, cx) {
    const w = WORDS[this.lang];
    if (item.folder) {
      const there = await exec("test", ["-d", item.folder]).then((r) => r.code === 0, () => false);
      if (!there) {
        notify({ title: `${w.title}: ${item.title}`, body: w.missing(short(item.folder, home())), level: "error" });
        return;
      }
    }
    run(...openCommand(item, spaces()));
    if (again) return;
    if (!(await this.update(item.id, (i) => markDone(i), cx)))
      notify({ title: `${w.title}: ${item.title}`, body: w.unsaved, level: "error" });
  }

  // A change from the list's buttons; says so when it could not be written.
  async edit(id, fn, cx) {
    if (!(await this.update(id, fn, cx))) notify({ title: WORDS[this.lang].title, body: WORDS[this.lang].unwritten, level: "error" });
  }

  show() {
    const n = pending(this.items).length;
    const r = recent(this.items, RECENT).length;
    openOverlay({
      mod: MOD,
      kind: "popup",
      props: { list: true, lang: this.lang },
      width: 470,
      height: Math.min(560, 78 + Math.max(1, n) * ROW + (n ? 0 : 10) + (r ? 30 + r * ROW : 0)),
    });
  }

  render(cx) {
    return this.list ? this.renderList(cx) : this.renderChip(cx);
  }

  renderChip() {
    const t = theme();
    const w = WORDS[this.lang];
    const list = pending(this.items);
    const due = list.filter((i) => isDue(i, this.now));
    const next = list[0];
    const label = this.broken
      ? w.broken
      : due.length
        ? `${w.due(due.length)} · ${due[0].title}`
        : next ? `${when(next.due, this.now, this.lang)} · ${next.title}` : w.empty;
    const loud = this.broken || due.length > 0;
    return h_flex()
      .id("agenda-chip")
      .size_full()
      .px(12)
      .gap(7)
      .items_center()
      .bg(t.chrome)
      .border_t(1)
      .border_color(t.border)
      .text_size(11.8)
      .text_color(loud ? t.foreground : t.muted)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click(() => this.show())
      .child(svg("mods/workspace-chrome/clock.svg").size(13).flex_none().text_color(loud ? t.blocked : list.length ? t.muted : t.dim))
      .child(div().flex_1().min_w(0).truncate().child(label));
  }

  renderList(cx) {
    const t = theme();
    const w = WORDS[this.lang];
    const list = pending(this.items);
    const done = recent(this.items, RECENT);
    const close = () => closeOverlay(props()?.overlay);
    const button = (key, text, onClick) =>
      div()
        .id(key)
        .flex_none()
        .px(7)
        .py(2)
        .rounded(5)
        .bg(t.raised)
        .text_size(11.5)
        .text_color(t.foreground)
        .cursor_pointer()
        .hover((s) => s.bg(t.selected))
        .on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); })
        .child(text);
    const row = (item, stamp, tone, buttons) =>
      v_flex()
        .id(`row-${item.id}`)
        .h(ROW - 4)
        .px(8)
        .gap(3)
        .justify_center()
        .rounded(7)
        .hover((s) => s.bg(t.hover))
        .child(h_flex().gap(8).items_center()
          .child(div().flex_none().text_size(11.5).text_color(tone).child(stamp))
          .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).child(item.title)))
        .child(h_flex().gap(6).items_center()
          .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim)
            .child([short(item.folder, home()), item.argv?.join(" ")].filter(Boolean).join(" · ")))
          .children(buttons));
    const planned = (item) =>
      row(item, when(item.due, this.now, this.lang), isDue(item, this.now) ? t.blocked : t.muted, [
        button(`open-${item.id}`, w.open, () => { run(`${MOD}.open-${item.id}`); close(); }),
        button(`snooze-${item.id}`, w.snooze, (cx) => this.edit(item.id, (i) => snooze(i, Date.now()), cx)),
        button(`done-${item.id}`, w.done, (cx) => this.edit(item.id, (i) => markDone(i), cx)),
      ]);
    const opened = (item) =>
      row(item, when(item.done, this.now, this.lang), t.dim, [
        button(`reopen-${item.id}`, w.reopen, () => { run(`${MOD}.reopen-${item.id}`); close(); }),
      ]);
    return v_flex()
      .id("agenda-list")
      .size_full()
      .p(6)
      .gap(2)
      .bg(t.popover)
      .text_size(12.8)
      .on_key_down((e) => { if (e.key === "escape") close(); })
      .child(h_flex().h(26).px(8).gap(7).items_center().text_color(t.muted).text_size(12)
        .child(svg("mods/workspace-chrome/clock.svg").size(13).text_color(t.muted))
        .child(div().flex_1().child(this.broken ? w.broken : w.title))
        .child(div().text_color(t.dim).child(String(list.length))))
      .child(v_flex().id("agenda-rows").flex_1().min_h(0).overflow_y_scroll().gap(2)
        .when(!list.length, (el) => el.child(div().px(8).py(8).text_color(t.muted).child(w.none)))
        .children(list.map(planned))
        .when(done.length > 0, (el) => el
          .child(div().h(26).px(8).pt(8).text_size(11.5).text_color(t.dim).child(w.recent))
          .children(done.map(opened))))
      .child(div().px(8).pt(4).text_size(11).text_color(t.dim).truncate().child(w.hint));
  }
}

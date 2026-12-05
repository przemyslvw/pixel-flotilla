// The agenda file and the words around it. Pure: no herdr or gpui-kit import, so `node` can test it.
//
// ~/.local/state/pixel-flotilla-agenda/agenda.json, written by tools/agenda.py and by the mod:
//   { "version": 1, "items": [ { id, due (ISO time), title, folder, argv?, task?, session?,
//     status: "pending" | "done", created, done? } ] }
// An item without argv opens a plain shell tab in its folder.

export const DIR = ".local/state/pixel-flotilla-agenda";
export const FILE = "agenda.json";

// The file's items, or null when the text is not an agenda (a half-written file: try again later).
export function parse(text) {
  if (text == null || text.trim() === "") return [];
  try {
    const d = JSON.parse(text);
    return Array.isArray(d?.items) ? d.items : null;
  } catch {
    return null;
  }
}

export function serialize(items) {
  return JSON.stringify({ version: 1, items }, null, 2) + "\n";
}

const time = (item) => Date.parse(item?.due ?? "");

// Pending items with a readable due time, soonest first.
export function pending(items) {
  return (items ?? []).filter((i) => i?.status === "pending" && i.id && !Number.isNaN(time(i))).sort((a, b) => time(a) - time(b));
}

export const isDue = (item, now) => time(item) <= now;

// Items opened (or marked done) most recently, newest first: the list's "Recently opened".
export function recent(items, n = 3) {
  return (items ?? []).filter((i) => i?.status === "done" && i.id && !Number.isNaN(Date.parse(i.done ?? "")))
    .sort((a, b) => Date.parse(b.done) - Date.parse(a.done)).slice(0, n);
}

// What a toast was posted for: the item at its due time. "+1 day" keeps the id but moves the time,
// so the item gets a toast again when the new time comes, even if Herdr ran all along.
export const toastKey = (item) => `${item.id}@${item.due}`;

export const markDone = (item, now = Date.now()) => ({ ...item, status: "done", done: new Date(now).toISOString() });

// The item a click asks for: a pending one, or (again: "Open again") a done one. Null when it is
// gone (removed or done from the CLI, or dropped after 30 days).
export function pick(items, id, again) {
  return (again ? recent(items, Infinity) : pending(items)).find((i) => i.id === id) ?? null;
}

// The command that opens an item, as [name, args], always on this computer (the folder and the
// Claude session are here): a tab in the local space whose folder is the item's, else in the shown
// space if it is local, else in the first local space; with no local space, a new space here.
// tab.new without `space` would use the shown space, which may be on another machine.
export function openCommand(item, spaces) {
  const local = (spaces ?? []).filter((s) => s && !s.machine);
  const space = local.find((s) => item.folder && s.folder === item.folder) ?? local.find((s) => s.active) ?? local[0];
  const name = String(item.title ?? "").slice(0, 40);
  const run = {
    ...(item.folder ? { folder: item.folder } : {}),
    ...(Array.isArray(item.argv) && item.argv.length ? { argv: item.argv } : {}),
    ...(item.task ? { task: item.task } : {}),
  };
  return space ? ["tab.new", { name, space: space.id, ...run }] : ["space.new", { tab: name, machine: "", ...run }];
}

// A copy of items with one item changed by fn (which returns the new item).
export function change(items, id, fn) {
  return items.map((i) => (i?.id === id ? fn({ ...i }) : i));
}

// The same time of day, `days` later.
export function later(iso, days) {
  const d = new Date(Date.parse(iso));
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

// "+1 day": a day later at the item's own time of day; an overdue item goes to the first such
// time still ahead, not to a day that has passed. tools/agenda.py snooze without --in does the same.
export function snooze(item, now) {
  let due = later(item.due, 1);
  while (Date.parse(due) <= now) due = later(due, 1);
  return { ...item, due };
}

export const WORDS = {
  en: {
    empty: "Agenda", due: (n) => `${n} due`, today: "today", tomorrow: "tomorrow", yesterday: "yesterday",
    ago: (n) => `${n} days ago`, open: "Open", snooze: "+1 day", done: "Done", none: "Nothing planned.",
    hint: "Add: /zaplanuj in Claude Code, or tools/agenda.py add --in 5d --title …",
    toast: "Click to open it.", title: "Agenda", missing: (f) => `The folder is gone: ${f}`,
    recent: "Recently opened", reopen: "Open again", broken: "Agenda file unreadable",
    unsaved: "Opened, but the agenda file could not be updated: it may show this item again.",
    unwritten: "The agenda file could not be updated; try again.", gone: "This item is no longer in the agenda.",
    replanned: "It was planned again: open it from the list.",
    days: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  },
  pl: {
    empty: "Agenda", due: (n) => `${n} na dziś`, today: "dziś", tomorrow: "jutro", yesterday: "wczoraj",
    ago: (n) => `${n} dni temu`, open: "Otwórz", snooze: "+1 dzień", done: "Zrobione", none: "Nic nie zaplanowano.",
    hint: "Dodaj: /zaplanuj w Claude Code albo tools/agenda.py add --in 5d --title …",
    toast: "Kliknij, żeby otworzyć.", title: "Agenda", missing: (f) => `Folderu już nie ma: ${f}`,
    recent: "Ostatnio otwarte", reopen: "Otwórz ponownie", broken: "Plik agendy nieczytelny",
    unsaved: "Otwarte, ale nie udało się zapisać agendy: wpis może wrócić.",
    unwritten: "Nie udało się zapisać agendy, spróbuj jeszcze raz.", gone: "Tego wpisu nie ma już w agendzie.",
    replanned: "Wpis jest znowu zaplanowany: otwórz go z listy.",
    days: ["nd", "pn", "wt", "śr", "cz", "pt", "sb"],
    months: ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"],
  },
};

const pad2 = (n) => String(n).padStart(2, "0");
const midnight = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

// "today 09:00", "tomorrow 09:00", "Fri 12 Dec 09:00", "3 days ago". Spelled out by hand: the
// runtime ignores toLocaleDateString options.
export function when(iso, now, lang = "en") {
  const w = WORDS[lang] ?? WORDS.en;
  const ms = Date.parse(iso);
  const d = new Date(ms);
  const clock = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const days = Math.round((midnight(ms) - midnight(now)) / 86_400_000);
  if (days === 0) return `${w.today} ${clock}`;
  if (days === 1) return `${w.tomorrow} ${clock}`;
  if (days === -1) return `${w.yesterday} ${clock}`;
  if (days < -1) return w.ago(-days);
  return `${w.days[d.getDay()]} ${d.getDate()} ${w.months[d.getMonth()]} ${clock}`;
}

// "~/code/x" for a folder under home.
export function short(folder, home) {
  if (!folder) return "";
  return home && (folder === home || folder.startsWith(home + "/")) ? "~" + folder.slice(home.length) : folder;
}

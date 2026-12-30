// Small functions with no page and no storage, so check.js can test them.

const two = n => String(n).padStart(2, '0');
// A calendar day as YYYY-MM-DD, in local time.
export const dayOf = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const dateOf = day => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d); };
export const clock = sec => `${Math.floor(sec / 60)}:${two(Math.floor(sec % 60))}`;

// Newest first: by day, then by time. On one day, memos with no time come after those with one, newest made first.
export const newestFirst = (a, b) =>
  b.data.date.localeCompare(a.data.date) || (b.data.time || '').localeCompare(a.data.time || '') || (b.data.made || 0) - (a.data.made || 0);

export function byDay(memos) {
  const days = new Map();
  for (const m of [...memos].sort(newestFirst)) days.set(m.data.date, [...(days.get(m.data.date) || []), m]);
  return days;
}

const same = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }) === 0;
export const matches = (memo, { person, tag }) =>
  (!person || (memo.data.people || []).includes(person)) && (!tag || (memo.data.tags || []).some(t => same(t, tag)));

export const cleanTag = t => t.trim().replace(/^#+/, '').replace(/\s+/g, ' ').trim().slice(0, 40);
export const cleanName = t => t.trim().replace(/\s+/g, ' ').slice(0, 80);
// The entry already in the list that this text means, whatever its capitals.
export const known = (list, text, name = x => x) => list.find(x => same(name(x), text));

export function allTags(memos) {
  const count = new Map();
  for (const m of memos) for (const t of m.data.tags || []) {
    const k = known([...count.keys()], t) ?? t;
    count.set(k, (count.get(k) || 0) + 1);
  }
  return [...count.keys()].sort((a, b) => count.get(b) - count.get(a) || a.localeCompare(b));
}

// A memo's tags after one is renamed. When the memo has the new one already, it is kept once.
export const renameTag = (tags, from, to) => tags.map(t => (same(t, from) ? to : t)).filter((t, i, all) => all.findIndex(x => same(x, t)) === i);

// The days of a month's calendar, in whole weeks. first: the day a week starts on, 0 for Sunday.
export function monthDays(year, month, first = 0) {
  const start = new Date(year, month, 1), lead = (start.getDay() - first + 7) % 7;
  const total = Math.ceil((lead + new Date(year, month + 1, 0).getDate()) / 7) * 7;
  return Array.from({ length: total }, (_, i) => { const d = new Date(year, month, 1 - lead + i); return { day: dayOf(d), n: d.getDate(), out: d.getMonth() !== month }; });
}

// Two copies of a record meet: the newer one stays.
export const newer = (mine, theirs) => !mine || theirs.last >= mine.last;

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
// A memo fits a filter when it has any of the chosen people, and any of the chosen tags. No choice lets all through.
// One person or tag can be given as `person` or `tag`.
export const matches = (memo, { person, tag, people = person ? [person] : [], tags = tag ? [tag] : [] }) =>
  (!people.length || people.some(p => (memo.data.people || []).includes(p))) && (!tags.length || (memo.data.tags || []).some(t => known(tags, t)));

// Whether a text has all the words, in any order, whatever the case, accents or vowel marks. Part of a word is enough.
const fold = t => t.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase();
export function hasWords(text, words) {
  const t = fold(text);
  return fold(words).split(/\s+/).every(w => t.includes(w));
}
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

// The language to read a text aloud in, told by its letters. Latin letters are taken for the device's own language.
const LETTERS = { he: /[\u0590-\u05ff]/g, ar: /[\u0600-\u06ff]/g, ru: /[\u0400-\u04ff]/g, el: /[\u0370-\u03ff]/g, hi: /[\u0900-\u097f]/g, th: /[\u0e00-\u0e7f]/g, ja: /[\u3040-\u30ff]/g, ko: /[\uac00-\ud7af]/g, zh: /[\u4e00-\u9fff]/g };
export const dirOf = text => (['he', 'ar'].includes(langOf(text)) ? 'rtl' : 'ltr');
export function langOf(text, home = 'en') {
  const own = home.toLowerCase().split('-')[0], count = r => (text.match(r) || []).length;
  let best = own in LETTERS ? 'en' : own, most = count(/[a-z\u00c0-\u024f]/gi);
  for (const [lang, r] of Object.entries(LETTERS)) if (count(r) > most) { best = lang; most = count(r); }
  return best;
}
// Text in pieces of a sentence or less, because browsers stop in the middle of long speech.
export function sayable(text, max = 200) {
  const out = [];
  for (let s of text.replace(/([.!?…])\s+/g, '$1\n').split('\n')) {
    for (s = s.trim(); s.length > max;) {
      const c = s.slice(0, max), i = Math.max(c.lastIndexOf(', ') + 1, c.lastIndexOf('; ') + 1) || c.lastIndexOf(' ');
      out.push(s.slice(0, i > 0 ? i : max).trim());
      s = s.slice(i > 0 ? i : max).trim();
    }
    if (s) out.push(s);
  }
  return out;
}
// Memos as one text to summarize, oldest first. When they are too long together, the newest come in full, the ones
// before them by their summaries, and what is left out is not counted in `used`.
export function gather(memos, room = 90000) {
  const out = [];
  for (const { data: d } of [...memos].sort(newestFirst)) {
    const say = t => `[${d.date}${d.time ? ' ' + d.time : ''}]\n${t}`;
    const fit = [d.text, d.summary].filter(Boolean).map(say).find(t => t.length + 2 <= room);
    if (!fit) break;
    room -= fit.length + 2;
    out.unshift(fit);
  }
  return { text: out.join('\n\n'), used: out.length };
}

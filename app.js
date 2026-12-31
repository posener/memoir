// The screens. Each one is drawn from the address's #fragment: the feed, #calendar, #people, #tags, #summary, #record, #review
// (a new memo, recorded or written), #memo/<id> and #edit/<id>.
import * as Store from './store.js';
import { canLock, lockOn, turnOn, turnOff, guard, locked } from './lock.js';
import { Recorder, toWav } from './recorder.js';
import { Speaker, can as canSpeak } from './speaker.js';
import { dayOf, dateOf, clock, byDay, matches, cleanTag, cleanName, known, allTags, renameTag, monthDays, gather, newestFirst, hasWords, dirOf } from './lib.js';

const $app = document.getElementById('app'), $dialog = document.getElementById('dialog');
const SVG = {
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>',
  play: '<path d="M8 5l11 7-11 7z"/>', pause: '<path d="M8 5v14M16 5v14"/>', skip: '<path d="M6 6l8 6-8 6zM18 6v12"/>', prev: '<path d="M18 6l-8 6 8 6zM6 6v12"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
  feed: '<rect x="4" y="4" width="16" height="6.5" rx="2"/><rect x="4" y="13.5" width="16" height="6.5" rx="2"/>', calendar: '<rect x="4" y="5" width="16" height="15.5" rx="2.5"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c.4-4 2.700-6 6-6s5.600 2 6 6M15.500 4.800a3.500 3.500 0 0 1 0 6.400M17.500 14.600c2 .8 3.200 2.600 3.500 5.400"/>', user: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="3"/><path d="M6.500 18.500c1-2.500 3-3.500 5.500-3.500s4.500 1 5.500 3.500"/>', tag: '<path d="M4 4h7.500l8.500 8.500-7.500 7.500L4 11.500z"/><circle cx="8.300" cy="8.300" r=".9"/>',
  claude: '<path d="M12 3.500v17M3.500 12h17M6 6l12 12M18 6L6 18"/>', size: '<path d="M3 19l5-13 5 13M4.800 14.500h6.400M15 19l3-8 3 8M16 16.500h4"/>', light: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400"/>', phone: '<rect x="6.500" y="3" width="11" height="18" rx="2.500"/><path d="M10.500 17.800h3"/>', font: '<path d="M5 7V5h14v2M12 5v14M9 19h6"/>', install: '<path d="M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14"/>',
  sum: '<path d="M5 6h14M5 11h14M5 16h8"/>', listen: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3.500" y="14" width="4" height="6" rx="1.500"/><rect x="16.500" y="14" width="4" height="6" rx="1.500"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', done: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', search: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>', trash: '<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l.8 13h9.400l.8-13M10.300 11v5M13.700 11v5"/>',
  lock: '<rect x="5" y="11" width="14" height="9.500" rx="2.500"/><path d="M8 11V8a4 4 0 0 1 8 0v3M12 15v2"/>', plus: '<path d="M12 5v14M5 12h14"/>', contact: '<rect x="3.5" y="4" width="17" height="16" rx="2.5"/><circle cx="12" cy="10" r="2.6"/><path d="M7.200 17c.5-2.200 2.400-3.400 4.800-3.400s4.300 1.200 4.800 3.400"/>',
  edit: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>',
};
const icon = name => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${SVG[name]}</svg>`; return t.content.firstChild; };
// Builds an element. Text always goes in as text, never as HTML.
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter(x => x != null && x !== false));
  return el;
}
const fmt = o => new Intl.DateTimeFormat(undefined, o);
const F = { full: fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), month: fmt({ month: 'long', year: 'numeric' }), short: fmt({ month: 'short' }), week: fmt({ weekday: 'short' }), day: fmt({ weekday: 'long' }), year: fmt({ year: 'numeric' }), time: fmt({ hour: 'numeric', minute: '2-digit' }) };
const timeText = t => { const [a, b] = t.split(':').map(Number); return F.time.format(new Date(2000, 0, 1, a, b)); };
const firstDay = (() => { try { const l = new Intl.Locale(navigator.language), w = l.getWeekInfo?.() || l.weekInfo; return w.firstDay % 7; } catch { return 0; } })();

const everything = () => ({ people: [], tags: [], words: null });
let notice = '', filter = everything(), // words: the text searched for, or null while the search is closed
  dropped = '', month = null, picked = dayOf(), jump = '', years = 0; // jump: the calendar is choosing a 'month' or a 'year'; years: the first year it shows
let draft = null; // the new memo not saved yet: {pieces: [{blob, text}], text, summary, date, time, people, tags, typed}; typed: it was written by hand
let form = null;  // the memo on the edit screen, while it is open
let rec = null;   // the recording under way

const go = (to, replace) => { if (replace) { history.replaceState(null, '', to || './'); draw(); } else if (location.hash === to) draw(); else location.hash = to; };
const home = () => { history.pushState(null, '', location.pathname); draw(); };
const names = () => Store.live('person').sort((a, b) => a.data.name.localeCompare(b.data.name));
// The small round photo of a person, when one came from a contact. On the People page and in the filter, the first letter stands in for it.
const face = (id, letter) => {
  const d = Store.docs.get(id)?.data;
  if (d?.photo?.startsWith('data:image/jpeg;base64,')) return h('img', { class: 'face', src: d.photo, alt: '' });
  return letter && d?.name ? h('span', { class: 'face', 'aria-hidden': 'true' }, [...d.name][0]) : null;
};
const nameOf = id => { const p = Store.docs.get(id); return p && !p.gone ? p.data.name : null; };

// The one dialog is a box in the middle, or the menu at the side. A tap beside the menu closes it.
const plainDialog = () => { $dialog.className = ''; $dialog.removeAttribute('aria-label'); };
$dialog.addEventListener('click', e => { const r = $dialog.getBoundingClientRect(); if ($dialog.className === 'side' && e.target === $dialog && (e.clientX < r.left || e.clientX > r.right)) $dialog.close(); });

// A question in the page's own dialog. Resolves to the chosen answer's value, or undefined when it is dismissed.
function ask(title, text, answers) {
  return new Promise(ok => {
    let said;
    plainDialog();
    $dialog.replaceChildren(h('h2', {}, title), h('p', {}, text), h('div', { class: 'bar' }, answers.map(([label, value, kind]) => h('button', { class: 'btn ' + (kind || ''), onclick: () => { said = value; $dialog.close(); } }, label))));
    // The close event comes late, so one from before this question opened may still arrive.
    $dialog.onclose = () => { if (!$dialog.open) ok(said); };
    if (!$dialog.open) $dialog.showModal();
  });
}

// ---------- drawing ----------
function draw() {
  const [view, id] = location.hash.slice(1).split('/');
  if (!Store.account) { hush(); sumUp = null; return $app.replaceChildren(door()); }
  if (view === 'record') { if (!rec) return go('', true); return; }
  if (view === 'review') { if (!draft) return go('', true); if (form?.draft !== draft) $app.replaceChildren(editor(draft)); return; }
  if (view === 'edit') { const m = memoOf(id); if (!m) return go('', true); if (form?.id !== id) $app.replaceChildren(editor(null, m)); return; }
  form = null;
  if (view === 'memo') { const m = memoOf(id); if (!m) return go('', true); return void $app.replaceChildren(page(m)); }
  if (view === 'summary') { if (!sumUp) return go('', true); return void $app.replaceChildren(summaryPage()); }
  if (view === 'people' || view === 'tags') {
    // A name being typed outlives a redraw, such as one after a sync.
    const old = $app.querySelector('.person input'), typed = old?.value, on = old && document.activeElement === old;
    $app.replaceChildren(view === 'people' ? peoplePage() : tagsPage());
    const box = $app.querySelector('.person input');
    if (box && typed) box.value = typed;
    if (box && on) box.focus({ preventScroll: true });
    return;
  }
  if (view !== 'calendar') jump = '';
  const fresh = view === 'calendar' ? calendar() : feed(), at = fresh.findIndex(el => el.className === 'find'), box = $app.querySelector('.find');
  // The search box stays in its place while it is typed in, so that the keyboard stays open. Everything around it is new.
  if (at < 0 || !box || document.activeElement !== box.firstChild || box.firstChild.value !== filter.words) return void $app.replaceChildren(...fresh);
  for (const el of [...$app.children]) if (el !== box) el.remove();
  box.before(...fresh.slice(0, at));
  box.after(...fresh.slice(at + 1));
}
const memoOf = id => Store.live('memo').find(m => m.id === id);

let doorNote = '';
function door() {
  const g = document.createElement('template');
  g.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
  return h('div', { class: 'door' }, h('h1', {}, 'Memoir'), h('p', {}, 'Say what happened. Memoir writes it down, sums it up and keeps it by date.'),
    h('button', { class: 'google', onclick: () => Store.goSignIn() }, g.content.firstChild, 'Sign in with Google'), h('p', { role: 'status', class: 'hint' }, doorNote), installBar(), h('p', {}, h('a', { class: 'link', href: 'about.html' }, 'About'), ' ', h('a', { class: 'link', href: 'privacy.html' }, 'Privacy')));
}

function frame(tab, ...body) {
  const memos = Store.live('memo'), tags = allTags(memos), people = names();
  // What was removed or renamed meanwhile, here or on another device, leaves the filter.
  filter.people = filter.people.filter(nameOf);
  filter.tags = filter.tags.map(t => known(tags, t)).filter(Boolean);
  // A drop-down with a checkbox for each choice. It stays open while choosing.
  const choose = (key, all, list) => h('details', { class: 'drop', open: dropped === key, ontoggle: e => { if (e.target.open) dropped = key; else if (dropped === key) dropped = ''; } },
    h('summary', { class: filter[key].length ? 'set' : '', 'aria-label': `Filter by ${key}` }, h('bdi', {}, list.filter(([v]) => filter[key].includes(v)).map(([, t]) => t).join(', ') || all)),
    h('div', { class: 'drop-list' }, list.length ? list.map(([v, t]) => h('label', {}, h('input', { type: 'checkbox', checked: filter[key].includes(v), 'data-v': v, onchange: e => {
      filter[key] = e.target.checked ? [...filter[key], v] : filter[key].filter(x => x !== v);
      const at = e.target.closest('.drop-list').scrollTop;
      draw();
      const now = document.querySelector('.drop[open] .drop-list');
      if (now) { now.scrollTop = at; now.querySelector(`[data-v="${CSS.escape(v)}"]`)?.focus({ preventScroll: true }); }
    } }), key === 'people' && face(v, true), h('bdi', {}, t))) : h('p', { class: 'hint' }, 'None yet.')));
  const on = filter.people.length + filter.tags.length > 0, finding = filter.words !== null, many = tab === 'feed' && shown().length > 0;
  const search = open => () => { filter.words = open ? '' : null; draw(); if (open) document.querySelector('.find input').focus(); };
  return [
    h('header', { class: 'top' }, h('h1', {}, h('img', { src: 'icons/icon.svg', alt: '', width: 32, height: 32 }), 'Memoir'),
      h('nav', { class: 'tabs', 'aria-label': 'Views' }, h('a', { href: './', 'aria-label': 'Feed', title: 'Feed', 'aria-current': tab === 'feed' && 'page', onclick: e => { e.preventDefault(); home(); } }, icon('feed')), h('a', { href: '#calendar', 'aria-label': 'Calendar', title: 'Calendar', 'aria-current': tab === 'calendar' && 'page' }, icon('calendar'))),
      h('button', { class: 'icon', 'aria-label': 'Menu', onclick: menu }, icon('menu'))),
    notice && h('div', { class: 'note bad', role: 'status' }, h('p', {}, notice)),
    unsaved() && h('div', { class: 'note' }, h('p', {}, 'You have a memo that is not saved yet.'), h('button', { class: 'btn main', onclick: () => go('#review') }, 'Continue'), h('button', { class: 'btn', onclick: dropDraft }, 'Discard')),
    (memos.length > 0 || people.length > 0) && h('div', { class: 'filters' },
      (people.length > 0 || tags.length > 0) && [choose('people', 'Everyone', people.map(p => [p.id, p.data.name])), choose('tags', 'All tags', tags.map(t => [t, '#' + t]))],
      on && h('button', { class: 'icon', 'aria-label': 'Clear the filters', title: 'Clear the filters', onclick: () => { filter = { ...everything(), words: filter.words }; draw(); } }, icon('close')),
      h('button', { class: 'icon look', 'aria-label': 'Search', title: 'Search', 'aria-expanded': String(finding), onclick: search(!finding) }, icon('search'))),
    finding && h('div', { class: 'find' }, h('input', { class: 'field', type: 'search', dir: 'auto', 'aria-label': 'Search your memos', placeholder: 'Search your memos', enterkeyhint: 'search', autocomplete: 'off', value: filter.words,
      oninput: e => { filter.words = e.target.value; draw(); }, onkeydown: e => { if (e.isComposing) return; if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') search(false)(); } }),
      h('button', { class: 'icon', 'aria-label': 'Close the search', title: 'Close the search', onclick: search(false) }, icon('close'))),
    h('div', { class: 'acts' }, h('div', { class: 'new' }, h('button', { class: 'btn', onclick: writeMemo }, icon('edit'), 'Write'), h('button', { class: 'btn rec', 'aria-label': 'Record a new memo', title: 'Record', onclick: record }, icon('mic'))),
      many && h('button', { class: 'btn', onclick: sumMemos }, icon('sum'), 'Summarize'), many && canSpeak && h('button', { class: 'btn', onclick: listen }, icon('listen'), 'Listen')),
    ...body,
  ].filter(Boolean);
}
const words = () => (filter.words || '').trim();
const shown = () => Store.live('memo').filter(m => matches(m, filter) && (!words() || hasWords([m.data.text, m.data.summary, ...(m.data.people || []).map(nameOf), ...(m.data.tags || []).map(t => '#' + t)].join('\n'), words())));

function chips(d) {
  const people = (d.people || []).filter(nameOf);
  if (!people.length && !d.tags?.length) return null;
  const pick = f => () => { filter = { ...everything(), ...f }; if (location.hash.startsWith('#memo')) home(); else { draw(); scrollTo(0, 0); } };
  return h('div', { class: 'chips' }, people.map(p => h('button', { class: 'chip', dir: 'auto', title: 'Show memos about this person', onclick: pick({ people: [p] }) }, face(p), nameOf(p))),
    (d.tags || []).map(t => h('button', { class: 'chip tag', dir: 'auto', title: 'Show memos with this tag', onclick: pick({ tags: [known(allTags(Store.live('memo')), t)] }) }, '#' + t)));
}
const cut = t => (t.length > 180 ? t.slice(0, 180).replace(/\s+\S*$/, '') + '…' : t);
// The side a memo's own text stands on goes by the language most of it is in, not by its first letter, which may be of a foreign name.
const sideOf = d => dirOf(`${d.summary || ''} ${d.text}`);
const card = m => h('article', { class: 'memo' }, m.data.time && h('time', {}, timeText(m.data.time)), h('a', { class: 'open', dir: sideOf(m.data), href: '#memo/' + m.id }, m.data.summary || cut(m.data.text)), chips(m.data));

function dayBlock(day, memos, old = false) {
  const d = dateOf(day);
  return h('section', { class: 'day' }, h('h2', { 'aria-label': F.full.format(d) }, h('b', {}, d.getDate()), F.short.format(d) + (old ? ' ' + d.getFullYear() : ''), h('br'), day === dayOf() ? 'Today' : F.week.format(d)), h('div', { class: 'memos' }, memos.map(card)));
}
function feed() {
  const days = byDay(shown());
  const none = words() || filter.people.length + filter.tags.length ? h('div', { class: 'empty' }, h('h2', {}, 'No memos match'), h('p', {}, words() ? 'Try other words, or fewer.' : 'Try another person or tag.'))
    : h('div', { class: 'empty' }, h('h2', {}, 'No memos yet'), h('p', {}, 'Tap the red button and start talking, or tap Write.'));
  // Each year is a part of its own, so that its title sticks under the top bar until the next one takes its place. This year has no title.
  const years = new Map();
  for (const [d, ms] of days) { const y = d.slice(0, 4); years.set(y, [...(years.get(y) || []), dayBlock(d, ms)]); }
  const list = [...years].map(([y, blocks]) => h('section', {}, y !== dayOf().slice(0, 4) && h('h2', { class: 'year' }, F.year.format(new Date(+y, 0, 1))), blocks));
  return frame('feed', ...(list.length ? list : [none]));
}
function calendar() {
  month ??= (d => ({ y: d.getFullYear(), m: d.getMonth() }))(dateOf(picked));
  const days = byDay(shown()), now = new Date(), on = days.get(picked);
  const show = (y, m) => { const d = new Date(y, m, 1); month = { y: d.getFullYear(), m: d.getMonth() }; draw(); };
  // The month and the year in the title are buttons, in the order the device's language puts them.
  const choose = what => () => { jump = jump === what ? '' : what; years = month.y - 7; draw(); document.querySelector(`.title [data-k=${what}]`)?.focus({ preventScroll: true }); };
  const title = F.month.formatToParts(new Date(month.y, month.m, 1)).map(({ type, value }) => (type === 'month' || type === 'year'
    ? h('button', { 'data-k': type, 'aria-expanded': String(jump === type), title: type === 'month' ? 'Choose a month' : 'Choose a year', onclick: choose(type) }, value) : value));
  // The arrows go by a month, or by what the list being chosen from shows: a year of months, or twelve years.
  const step = by => () => { if (jump === 'year') { years += by * 12; draw(); } else if (jump) show(month.y + by, month.m); else show(month.y, month.m + by); };
  const [back, next] = { '': ['Previous month', 'Next month'], month: ['Previous year', 'Next year'], year: ['Earlier years', 'Later years'] }[jump];
  const has = start => [...days.keys()].some(d => d.startsWith(start));
  const option = (text, label, mine, current, start, go) => h('button', { class: ['cell', has(start) && 'has', current && 'today'].filter(Boolean).join(' '), 'aria-pressed': String(mine), 'aria-label': label + (has(start) ? ', has memos' : ''), onclick: () => { jump = ''; go(); } }, text, h('i', {}, has(start) && h('u')));
  const top = h('div', { class: 'month' }, h('h2', { class: 'title' }, title), h('button', { class: 'link', onclick: () => { picked = dayOf(); month = null; jump = ''; draw(); } }, 'Today'),
    h('button', { class: 'icon', 'aria-label': back, onclick: step(-1) }, icon('back')), h('button', { class: 'icon', 'aria-label': next, onclick: step(1) }, icon('next')));
  if (jump) {
    const list = Array.from({ length: 12 }, (_, i) => {
      if (jump === 'year') { const y = years + i; return option(y, String(y), y === month.y, y === now.getFullYear(), `${y}-`, () => show(y, month.m)); }
      const d = new Date(month.y, i, 1);
      return option(F.short.format(d), F.month.format(d), i === month.m, month.y === now.getFullYear() && i === now.getMonth(), dayOf(d).slice(0, 8), () => show(month.y, i));
    });
    return frame('calendar', top, h('div', { class: 'grid jump' }, list));
  }
  const cells = monthDays(month.y, month.m, firstDay);
  return frame('calendar', top,
    h('div', { class: 'grid' }, cells.slice(0, 7).map(c => h('span', {}, F.week.format(dateOf(c.day)))), cells.map(c => {
      const n = days.get(c.day)?.length || 0;
      return h('button', { class: ['cell', c.out && 'out', n && 'has', c.day === dayOf() && 'today'].filter(Boolean).join(' '), 'aria-pressed': String(c.day === picked), 'aria-label': `${F.full.format(dateOf(c.day))}, ${n === 1 ? '1 memo' : n ? n + ' memos' : 'no memos'}`,
        onclick: () => { picked = c.day; month = null; draw(); } }, c.n, h('i', {}, Array.from({ length: Math.min(n, 3) }, () => h('u'))));
    })),
    on ? dayBlock(picked, on, dateOf(picked).getFullYear() !== now.getFullYear()) : h('div', { class: 'empty' }, h('p', {}, `No memos on ${F.full.format(dateOf(picked))}.`)));
}

// ---------- many memos at once: one summary, or read aloud ----------
let sumUp = null; // the summary on the #summary page: {key, about, of, used, text, error}
const about = () => [...filter.people.map(nameOf), ...filter.tags.map(t => '#' + t), ...(words() ? [`“${words()}”`] : [])].join(', ');
function sumMemos() {
  const memos = shown(), key = JSON.stringify([about(), memos.map(m => [m.id, m.last]).sort()]);
  // The same memos as last time have the same summary.
  if (sumUp?.key !== key) { sumUp = { key, about: about(), of: memos.length, ...gather(memos) }; writeSum(sumUp); }
  go('#summary');
}
async function writeSum(s) {
  s.error = s.said = '';
  const show = () => { if (sumUp === s && location.hash === '#summary' && !editing()) draw(); };
  show();
  try { s.said = await Store.overview(s.text, s.about); } catch (e) { s.error = e.message; }
  show();
}
function summaryPage() {
  const s = sumUp, some = s.used < s.of ? `The newest ${s.used} of ${s.of} memos` : s.of === 1 ? '1 memo' : `${s.of} memos`;
  return h('main', {},
    h('div', { class: 'back' }, h('button', { class: 'icon', 'aria-label': 'Back', onclick: leave }, icon('back')), h('h1', { dir: 'auto' }, s.about || 'All memos')),
    h('p', { class: 'when' }, some),
    s.said ? h('p', { class: 'full', dir: dirOf(s.said) }, s.said) : s.error ? h('p', { role: 'alert' }, `The summary was not written. ${s.error}`) : h('p', { class: 'hint busy', role: 'status' }, 'Summarizing…'),
    (s.said || s.error) && h('div', { class: 'bar' }, h('button', { class: 'btn', onclick: () => writeSum(s) }, s.error ? 'Try again' : 'Write it again'),
      s.said && canSpeak && h('button', { class: 'btn main', onclick: () => start([{ title: 'Summary' + (s.about ? ': ' + s.about : ''), href: '#summary', text: () => [s.said] }]) }, 'Read aloud')));
}

let speaker = null;
const $player = document.getElementById('player');
function listen() {
  const spoken = fmt({ weekday: 'long', day: 'numeric', month: 'long' }), seen = fmt({ weekday: 'short', day: 'numeric', month: 'short' });
  start(shown().sort(newestFirst).map(m => {
    const day = () => spoken.format(dateOf((memoOf(m.id) || m).data.date));
    return { id: m.id, get title() { return seen.format(dateOf((memoOf(m.id) || m).data.date)); }, href: '#memo/' + m.id, text: () => { const now = memoOf(m.id); return now ? [day() + '.', now.data.summary || now.data.text] : []; } }; // one deleted meanwhile is passed over
  }));
}
function start(items) { hush(); speaker = new Speaker(items, drawPlayer); speaker.play(); }
function hush() { speaker?.stop(); speaker = null; drawPlayer(); }
// The player is there only while something is read aloud or paused.
function drawPlayer() {
  if (speaker?.done) speaker = null;
  const s = speaker, held = $player.contains(document.activeElement) && document.activeElement.dataset.k;
  $player.hidden = !s;
  document.body.classList.toggle('playing', !!s);
  if (!s) return $player.replaceChildren();
  const n = s.items.length, i = Math.max(s.at, 0), it = s.items[i];
  const key = (k, label, f, off) => h('button', { class: 'icon', 'data-k': k, 'aria-label': label, disabled: off, onclick: f }, icon(k === 'main' ? (s.playing ? 'pause' : 'play') : k));
  $player.replaceChildren(
    h('div', { class: 'now' }, h('a', { href: it.href, dir: 'auto' }, it.title), h('span', { role: 'status' }, s.trouble || (n > 1 ? `${i + 1} of ${n}` : ''))),
    h('div', { class: 'keys' }, key('prev', 'Back', () => s.back()), key('main', s.playing ? 'Pause' : 'Play', () => (s.playing ? s.pause() : s.play())), key('skip', 'Next', () => s.next(), i >= n - 1), key('close', 'Stop reading', hush)));
  if (held) $player.querySelector(`[data-k=${held}]`)?.focus();
}

function page(m) {
  const d = m.data, date = dateOf(d.date);
  return h('main', {},
    h('div', { class: 'back' }, h('button', { class: 'icon', 'aria-label': 'Back', onclick: leave }, icon('back')), h('h1', {}),
      h('button', { class: 'btn bad', onclick: () => remove(m) }, icon('trash'), 'Delete'), h('button', { class: 'btn main', onclick: () => go('#edit/' + m.id) }, icon('edit'), 'Edit')),
    h('article', { class: 'one' },
      h('div', { class: 'date' }, h('b', {}, date.getDate()), h('p', {}, h('bdi', {}, F.month.format(date)), h('br'), h('bdi', {}, F.day.format(date) + (d.time ? ', ' + timeText(d.time) : '')))),
      d.summary && h('p', { class: 'sum', dir: sideOf(d) }, d.summary), chips(d),
      h('section', {}, h('h2', {}, 'Transcript'), h('p', { class: 'full', dir: sideOf(d) }, d.text))));
}
let depth = 0; // screens opened since the app started, so Back never leaves the app
const leave = () => (depth > 0 ? history.back() : go('', true));
async function remove(m) {
  if (await ask('Delete this memo?', 'Its transcript and summary are deleted from all your devices. This cannot be undone.', [['Keep it', false], ['Delete', true, 'bad']])) { await Store.put('memo', m.id, {}, true); go('', true); }
}

// ---------- the menu, the people and the tags ----------
Store.local('size', null); // chosen when the three sizes were each a step larger
const SIZES = ['Small', 'Medium', 'Large'];
const textSize = () => (SIZES.includes(Store.local('text-size')) ? Store.local('text-size') : 'Medium');
const setSize = () => { document.documentElement.dataset.size = textSize(); };
setSize();

// The font of the memos' own text. All of these have Hebrew and Latin letters. One is fetched only when it is chosen.
const FONTS = { Assistant: '', Heebo: '400;600', Rubik: '400;600', 'Varela Round': '400', 'Frank Ruhl Libre': '400;600', 'David Libre': '400;700' };
const textFont = () => (Object.hasOwn(FONTS, Store.local('text-font') || '') ? Store.local('text-font') : 'Assistant');
function setFont() {
  const name = textFont(), href = `https://fonts.googleapis.com/css2?family=${name.replaceAll(' ', '+')}:wght@${FONTS[name]}&display=swap`;
  if (FONTS[name] && ![...document.querySelectorAll('link[data-font]')].some(l => l.dataset.font === name)) document.head.append(h('link', { rel: 'stylesheet', href, 'data-font': name }));
  document.documentElement.style.setProperty('--memo', `'${name}'`);
}
setFont();

// Keeps the screen on while Memoir is in front, when that is switched on in the menu. The browser lets go of it whenever the
// app is left, so it is asked for again on coming back. A phone may refuse, such as when its battery is low.
let lit = null;
async function lightScreen() {
  if (!Store.local('screen-on')) { lit?.release(); lit = null; return; }
  if (document.hidden || (lit && !lit.released)) return;
  try {
    const got = await navigator.wakeLock.request('screen');
    if (Store.local('screen-on') && (!lit || lit.released)) lit = got; else got.release();
  } catch { /* the next tap tries again */ }
}
if ('wakeLock' in navigator) {
  lightScreen();
  document.addEventListener('visibilitychange', lightScreen);
  document.addEventListener('pointerup', lightScreen);
}
async function cutClaude() {
  if (await ask('Disconnect Claude?', 'Claude will no longer see or change your memos. You can connect it again later.', [['Cancel', false], ['Disconnect', true, 'bad']])) {
    try { await Store.claude.disconnect(); } catch (e) { return void ask('Claude is still connected', e.message, [['OK', true, 'main']]); }
  }
  menu();
}
function menu() {
  const open = to => () => { $dialog.close(); go(to); };
  const claude = h('div');
  const tell = on => claude.replaceChildren(on
    ? h('div', { class: 'pick-row' }, icon('claude'), h('bdi', {}, 'Connected to Claude'), h('button', { class: 'btn', onclick: cutClaude }, 'Disconnect'))
    : h('button', { class: 'pick-row', onclick: () => { location.href = 'connect.html'; } }, icon('claude'), h('bdi', {}, 'Connect to Claude')));
  tell(Store.local('claude'));
  Store.claude.linked().then(tell, () => {}); // offline, it says what it last knew
  $dialog.onclose = draw;
  $dialog.className = 'side';
  $dialog.setAttribute('aria-label', 'Menu');
  $dialog.replaceChildren(...[
    h('nav', { class: 'list', 'aria-label': 'Menu' }, h('button', { class: 'pick-row', onclick: () => { $dialog.close(); go('#people'); checkDaily(); } }, icon('people'), h('bdi', {}, 'People'), h('span', {}, names().length)), h('button', { class: 'pick-row', onclick: open('#tags') }, icon('tag'), h('bdi', {}, 'Tags'), h('span', {}, allTags(Store.live('memo')).length))),
    h('div', { class: 'size' }, icon('size'), h('h3', { id: 'size' }, 'Text size'), h('div', { class: 'tabs sizes', role: 'group', 'aria-labelledby': 'size' }, SIZES.map(z => h('button', { 'aria-pressed': String(z === textSize()), onclick: e => {
      Store.local('text-size', z); setSize();
      for (const b of e.target.parentNode.children) b.setAttribute('aria-pressed', String(b === e.target));
    } }, z)))),
    h('div', { class: 'size' }, icon('font'), h('h3', { id: 'font' }, 'Text font'), h('select', { class: 'field', 'aria-labelledby': 'font', onchange: e => { Store.local('text-font', e.target.value); setFont(); } },
      Object.keys(FONTS).map(f => h('option', { value: f, selected: f === textFont() }, f)))),
    'wakeLock' in navigator && h('button', { class: 'pick-row screen', role: 'switch', 'aria-checked': String(!!Store.local('screen-on')), onclick: e => {
      const on = !Store.local('screen-on');
      Store.local('screen-on', on || null);
      e.currentTarget.setAttribute('aria-checked', String(on));
      lightScreen();
    } }, icon('light'), h('bdi', {}, 'Keep screen on'), h('i', { class: 'switch' })),
    (lockable || lockOn()) && h('button', { class: 'pick-row screen', role: 'switch', 'aria-checked': String(lockOn()), onclick: async e => {
      const row = e.currentTarget;
      if (row.disabled) return;
      row.disabled = true;
      await (lockOn() ? turnOff() : turnOn());
      row.disabled = false;
      row.setAttribute('aria-checked', String(lockOn()));
    } }, icon('lock'), h('bdi', {}, 'Screen lock'), h('i', { class: 'switch' })),
    h('div', { class: 'low' }, canInstall() && h('button', { class: 'pick-row', onclick: () => { $dialog.close(); install(); } }, icon('install'), h('bdi', {}, 'Install as an app')), claude),
    h('div', { class: 'who' }, icon('user'), h('p', {}, Store.account?.name ? ['Signed in as ', h('b', { dir: 'auto' }, Store.account.name)] : 'Signed in'), h('button', { class: 'btn', onclick: signOut }, 'Sign out'))].filter(Boolean));
  if (!$dialog.open) $dialog.showModal();
}
// A list to choose from: a row shows its memos in the feed, and the pencil beside it changes its name. link: where a person's contact is.
function listPage(title, rows, none, ...more) {
  return h('main', {},
    h('div', { class: 'back' }, h('button', { class: 'icon', 'aria-label': 'Back', onclick: leave }, icon('back')), h('h1', {}, title)),
    rows.length ? h('div', { class: 'list' }, rows.map(({ name, find, edit, pic, link }) => {
      const n = Store.live('memo').filter(m => matches(m, find)).length;
      return h('div', { class: 'row' }, h('button', { class: 'pick-row', onclick: () => { filter = { ...everything(), ...find }; home(); scrollTo(0, 0); } }, pic, h('bdi', {}, name), h('span', {}, n === 1 ? '1 memo' : n + ' memos')),
        link && h('a', { class: 'icon', href: link, target: '_blank', rel: 'noopener', 'aria-label': `Open ${name} in Google Contacts`, title: 'Open in Google Contacts' }, icon('contact')),
        h('button', { class: 'icon', 'aria-label': `Edit ${name}`, onclick: edit }, icon('edit')));
    })) : h('p', { class: 'hint' }, none), ...more);
}
const peoplePage = () => listPage('People', names().map(p => ({ name: p.data.name, find: { people: [p.id] }, edit: () => editPerson(p), pic: face(p.id, true), link: p.data.google && 'https://contacts.google.com/person/' + encodeURIComponent(p.data.google) })), 'Nobody here yet. Add the people your memos are about.',
  h('form', { class: 'person', style: 'margin-top:18px', onsubmit: e => { e.preventDefault(); const name = new FormData(e.target).get('name'); e.target.reset(); addPerson(name); } }, h('input', { class: 'field', name: 'name', dir: 'auto', placeholder: 'New person', 'aria-label': 'New person', autocomplete: 'off' }), h('button', { class: 'btn' }, 'Add')),
  'contacts' in navigator ? h('button', { class: 'btn phone', onclick: fromPhone }, icon('phone'), 'Add from phone contacts') : null, googleBox());
const tagsPage = () => listPage('Tags', allTags(Store.live('memo')).map(t => ({ name: '#' + t, find: { tags: [t] }, edit: () => editTag(t) })), 'No tags yet. Add them to a memo when you save or edit it.');

// ---------- Google Contacts ----------
// A person can be linked to a contact of the person's Google account. The name and the photo then follow the contact.
// Reading the contacts takes a short trip to Google's page and back, at most once a day when People is opened, or
// with the button. The list of contacts is kept on this device only, so that a memo's form can offer them.
let book = null, bookNote = '';
function googleBox() {
  const on = Store.local('google'), linked = names().filter(p => p.data.google).length;
  return h('section', { class: 'note' }, h('p', { role: 'status' }, bookNote || (on ? `${linked} of ${names().length} linked to Google Contacts. Checked ${on.at ? new Date(on.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : 'never'}.` : 'Connect Google Contacts to link people to their contact. Their names and photos then follow it.')),
    h('button', { class: 'btn', onclick: () => Store.goContacts() }, on ? 'Check now' : 'Connect Google Contacts'),
    on && h('button', { class: 'link', onclick: unhook }, 'Disconnect'));
}
async function unhook() {
  if (!(await ask('Disconnect Google Contacts?', 'The names and photos stay, but the links go away and changes no longer reach Memoir.', [['Keep', false], ['Disconnect', true, 'bad']]))) return draw();
  for (const p of names()) if ('google' in p.data) { const { google, googlePhoto, ...rest } = p.data; await Store.put('person', p.id, rest); }
  Store.local('google', null);
  book = null; bookNote = '';
  await Store.meta.set('book', null);
  draw();
}
function checkDaily() {
  const on = Store.local('google');
  if (!on || !navigator.onLine || rec || speaker || Date.now() - (on.tried || 0) < (book ? 864e5 : 3e5)) return;
  Store.local('google', { ...on, tried: Date.now() });
  Store.goContacts({ quiet: true });
}
async function fromGoogle({ key, sub, wrong, then }) {
  const say = t => { bookNote = t; if (!editing()) draw(); };
  if (wrong) return say(wrong);
  say('Reading your Google contacts…');
  try {
    book = await Store.readContacts(key);
    Store.meta.set('book', book).catch(() => {});
    Store.local('google', { sub, at: Date.now(), tried: Date.now() });
    // Linked people follow their contact. The others are linked to the one contact of the same name, unless unlinked by hand.
    for (const p of names()) {
      const c = p.data.google ? book.find(c => c.id === p.data.google || c.old.includes(p.data.google)) : 'google' in p.data ? null : only(book.filter(c => known([c], p.data.name, x => cleanName(x.name))));
      if (c && !holder(c, p)) await link(p, c);
    }
    say('');
  } catch (e) { return say(e instanceof TypeError ? 'Google could not be reached. Try again later.' : e.message); }
  const p = then && Store.docs.get(then);
  if (p && !p.gone && !editing()) chooseContact(p);
}
// The contacts that fit the typed words and are not people in the list yet. Choosing one adds a person linked to it.
function contactsLike(words) {
  if (!book || !Store.local('google')) return [];
  const mine = names(), begins = c => (c.name.toLocaleLowerCase().startsWith(words) ? 0 : 1);
  return book.filter(c => hasWords(c.name, words) && !holder(c) && !known(mine, cleanName(c.name), p => p.data.name))
    .sort((a, b) => begins(a) - begins(b) || a.name.localeCompare(b.name)).slice(0, 30).map(c => [c.name, () => addPerson(c.name, '', c)]);
}
const only = list => (list.length === 1 ? list[0] : null);
const holder = (c, p) => names().find(x => x.id !== p?.id && x.data.google && (x.data.google === c.id || c.old.includes(x.data.google)));
async function link(p, c) {
  const now = () => Store.docs.get(p.id).data;
  const photo = c.photo && c.photo !== now().googlePhoto ? await fetch(c.photo, { referrerPolicy: 'no-referrer' }).then(r => (r.ok ? r.blob() : null)).then(small).catch(() => '') : '';
  if (Store.docs.get(p.id).gone) return;
  const name = cleanName(c.name), taken = known(names().filter(x => x.id !== p.id), name, x => x.data.name), data = { ...now(), google: c.id };
  if (name && !taken) data.name = name;
  if (photo) Object.assign(data, { photo, googlePhoto: c.photo });
  else if (!c.photo && data.googlePhoto) { delete data.photo; delete data.googlePhoto; }
  if (JSON.stringify(data) !== JSON.stringify(now())) await Store.put('person', p.id, data);
}
function chooseContact(p) {
  const list = h('div', { class: 'list' }), bad = h('p', { class: 'hint', role: 'alert' });
  const free = book.filter(c => !holder(c, p)).sort((a, b) => a.name.localeCompare(b.name));
  const paint = () => {
    const got = free.filter(c => hasWords(c.name, box.value));
    list.replaceChildren(...(got.length ? got.slice(0, 50).map(c => h('div', { class: 'row' }, h('button', { class: 'pick-row', type: 'button', onclick: async () => {
      if (known(names().filter(x => x.id !== p.id), cleanName(c.name), x => x.data.name)) { bad.textContent = `${c.name} is already in your list.`; return; }
      await link(p, c);
      $dialog.close();
    } }, h('bdi', {}, c.name)))) : [h('p', { class: 'hint' }, 'No contact has this name.')]));
  };
  const box = h('input', { class: 'field', type: 'search', dir: 'auto', placeholder: 'Find a contact', 'aria-label': 'Find a contact', autocomplete: 'off', oninput: paint });
  plainDialog();
  $dialog.onclose = draw;
  $dialog.replaceChildren(h('h2', {}, `Contact for ${p.data.name}`), box, bad, list, h('div', { class: 'bar' }, h('button', { class: 'btn', type: 'button', onclick: () => $dialog.close() }, 'Cancel')));
  paint();
  if (!$dialog.open) $dialog.showModal();
  box.focus();
}

// Asks for a new name. save returns what is wrong with it, or nothing once it is done.
function rename(title, name, save, ...more) {
  const box = h('input', { class: 'field', dir: 'auto', value: name, 'aria-label': 'Name', autocomplete: 'off', enterkeyhint: 'done' }), bad = h('p', { class: 'hint', role: 'alert' });
  $dialog.onclose = draw;
  plainDialog();
  $dialog.replaceChildren(h('h2', {}, title), h('form', { onsubmit: async e => {
    e.preventDefault();
    let wrong;
    try { wrong = await save(box.value); } catch { wrong = 'This device has no room to keep the change. Free some space and try again.'; }
    if (wrong) bad.textContent = wrong; else if ($dialog.open) $dialog.close(); else draw();
  } }, box, bad, h('div', { class: 'bar' }, ...more, h('button', { class: 'btn', type: 'button', onclick: () => $dialog.close() }, 'Cancel'), h('button', { class: 'btn main' }, 'Save'))));
  if (!$dialog.open) $dialog.showModal();
  box.focus();
}
function editPerson(p) {
  let photo = p.data.photo || '';
  rename('Edit person', p.data.name, async text => {
    const name = cleanName(text);
    if (!name) return 'Write a name.';
    if (known(names().filter(x => x.id !== p.id), name, x => x.data.name)) return `${name} is already in your list.`;
    const now = Store.docs.get(p.id);
    if (name === now.data.name && photo === (now.data.photo || '')) return;
    const { photo: _, ...rest } = now.data;
    await Store.put('person', p.id, { ...rest, name, ...(photo ? { photo } : {}) });
  }, h('button', { class: 'btn bad', type: 'button', onclick: async () => {
    if (await ask(`Remove ${p.data.name}?`, 'Your memos stay, but no longer show this person.', [['Keep', false], ['Remove', true, 'bad']])) await Store.put('person', p.id, {}, true);
    draw();
  } }, 'Remove'));
  const bad = $dialog.querySelector('[role=alert]'), box = $dialog.querySelector('input'), pic = h('div', { class: 'pic' });
  const linked = !!p.data.google, on = !!Store.local('google');
  if (linked) { box.readOnly = true; bad.before(h('p', { class: 'hint' }, 'The name and photo follow the contact in Google Contacts.')); }
  const paint = () => pic.replaceChildren(...[photo && h('img', { class: 'face', src: photo, alt: 'Photo' }),
    on && h('button', { class: 'btn phone', type: 'button', onclick: () => (book ? chooseContact(p) : Store.goContacts({ then: p.id })) }, icon('contact'), linked ? 'Choose another contact' : 'Choose from Google Contacts'),
    linked && h('button', { class: 'link', type: 'button', onclick: async () => {
      const { googlePhoto, ...rest } = Store.docs.get(p.id).data;
      await Store.put('person', p.id, { ...rest, google: '' });
      editPerson(Store.docs.get(p.id));
    } }, 'Unlink'),
    !linked && !on && 'contacts' in navigator && h('button', { class: 'btn phone', type: 'button', onclick: async () => {
      const [c] = await contacts(false);
      if (!c) return;
      if (c.name) box.value = c.name;
      photo = c.photo || photo;
      bad.textContent = '';
      paint();
    } }, icon('phone'), 'Choose from contacts'),
    !linked && photo && h('button', { class: 'link', type: 'button', onclick: () => { photo = ''; paint(); } }, 'Remove photo')].filter(Boolean));
  paint();
  box.after(pic);
}
function editTag(tag) {
  rename('Edit tag', tag, async text => {
    const name = cleanTag(text), memos = Store.live('memo');
    if (!name) return 'Write a tag.';
    if (name === tag) return;
    const other = known(allTags(memos).filter(t => t !== tag), name);
    if (other && !(await ask(`Join #${tag} with #${other}?`, `There is already a tag #${other}. Memos with either tag will have #${other}. This cannot be undone.`, [['Keep both', false], ['Join them', true, 'main']]))) return;
    for (const m of memos) if (matches(m, { tags: [tag] })) await Store.put('memo', m.id, { ...m.data, tags: renameTag(m.data.tags, tag, other || name) });
    if (draft?.tags.length) { draft.tags = renameTag(draft.tags, tag, other || name); await keepDraft(); }
    filter.tags = renameTag(filter.tags, tag, other || name);
  });
}
async function addPerson(text, photo, contact) {
  const name = cleanName(String(text || ''));
  if (!name) return null;
  const old = known(names(), name, p => p.data.name);
  if (old && (!photo || photo === old.data.photo)) return old.id;
  // A new person is linked at once when one contact has this name. The photo comes a moment later.
  const c = old ? null : contact ? contact : book && Store.local('google') ? only(book.filter(c => known([c], name, x => cleanName(x.name)))) : null, free = c && !holder(c);
  const p = await Store.put('person', old?.id || Store.newId(), { ...old?.data, name, ...(photo ? { photo } : {}), ...(free ? { google: c.id } : {}) });
  if (free) link(p, c).then(() => form?.faces?.());
  return p.id;
}
// The browser shows the contacts, and gives only what is chosen there, once. It has no lasting link to a contact.
async function contacts(multiple) {
  try {
    const can = await navigator.contacts.getProperties?.().catch(() => []) || [];
    const got = await navigator.contacts.select(can.includes('icon') ? ['name', 'icon'] : ['name'], { multiple });
    return await Promise.all(got.map(async c => ({ name: cleanName(c.name?.[0] || ''), photo: await small(c.icon?.[0]) })));
  } catch { return []; }
}
async function fromPhone() {
  const got = [];
  for (const c of await contacts(true)) { const id = await addPerson(c.name, c.photo); if (id) got.push(id); }
  return got;
}
// A photo as a square of 96 dots, small enough to be kept with the name.
async function small(blob) {
  if (!blob) return '';
  try {
    const img = await createImageBitmap(blob), side = Math.min(img.width, img.height), can = h('canvas', { width: 96, height: 96 });
    const pen = can.getContext('2d');
    pen.fillStyle = '#fff'; pen.fillRect(0, 0, 96, 96);
    pen.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 96, 96);
    return can.toDataURL('image/jpeg', .85);
  } catch { return ''; }
}
async function signOut() {
  await Store.sync();
  const lost = [Store.unsent() && 'Some changes have not reached your account yet.', unsaved() && 'You have a memo that is not saved.'].filter(Boolean).join(' ');
  if (lost && !(await ask('Sign out anyway?', lost + ' Signing out removes them from this device.', [['Stay', false], ['Sign out', true, 'bad']]))) return;
  draft = form = null;
  filter = everything();
  await Store.signOut();
  if ($dialog.open) $dialog.close();
  go('', true);
}

// ---------- recording ----------
const keepDraft = () => Store.meta.set('draft', draft).catch(() => {});
async function dropDraft() {
  if (unsaved() && !(await ask('Discard this memo?', 'It has not been saved, so it cannot be brought back.', [['Keep it', false], ['Discard', true, 'bad']]))) return false;
  draft = form = null;
  await keepDraft();
  go('', true);
  return true;
}
const blank = () => ({ pieces: [], text: '', summary: '', date: dayOf(), time: '', people: [], tags: [], made: Date.now() });
// A written memo with nothing in it yet is not worth keeping, or asking about.
const unsaved = () => !!draft && (!draft.typed || !!(draft.text + draft.summary).trim());
// There is one unsaved memo at most. Says whether a new one can start.
async function makeRoom() {
  if (unsaved()) {
    const say = await ask('Finish your last memo first?', 'It has not been saved yet.', [['Discard it', 'drop', 'bad'], ['Continue it', 'on', 'main']]);
    if (say === 'on') go('#review');
    if (say !== 'drop') return false;
  }
  draft = null;
  keepDraft(); // not waited for: phones open the keyboard only right after the tap
  return true;
}
async function writeMemo() {
  if (!(await makeRoom())) return;
  draft = { ...blank(), typed: true };
  history.pushState(null, '', '#review'); depth++;
  draw();
  document.getElementById('text').focus();
}
async function record() {
  if (rec) return;
  hush(); // so it does not record itself
  if (!(await makeRoom())) return;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return void ask('This browser cannot record', 'Open Memoir in an up-to-date Chrome, Safari or Firefox.', [['OK', true, 'main']]);
  const time = h('div', { class: 'clock' }, '0:00'), note = h('p', { role: 'status' }, 'Starting the microphone…'), can = h('canvas', { 'aria-hidden': 'true' });
  const hold = h('button', { class: 'btn', disabled: true, onclick: () => { if (rec.paused) rec.resume(); else rec.pause(); hold.replaceChildren(...(rec.paused ? [icon('play'), 'Resume'] : [icon('pause'), 'Pause'])); note.textContent = rec.paused ? 'Paused' : 'Listening'; } }, icon('pause'), 'Pause');
  const done = h('button', { class: 'btn main', disabled: true, onclick: finish }, icon('done'), 'Done');
  const levels = [];
  draft = blank();
  const mine = draft;
  rec = new Recorder({
    piece: blob => { if (draft === mine) { mine.pieces.push({ blob }); keepDraft(); hear(mine); } },
    level: (l, s) => { time.textContent = clock(s); levels.push(l); bars(can, levels); },
    ended: () => finish(),
  });
  $app.replaceChildren(h('main', { class: 'studio' }, h('div', {}, time, note), can, h('div', { class: 'row' }, h('button', { class: 'btn', onclick: giveUp }, icon('trash'), 'Discard'), hold, done)));
  if (location.hash !== '#record') { history.pushState(null, '', '#record'); depth++; }
  const own = rec;
  try {
    await own.start();
    if (rec !== own) return void own.stop(true);
    note.textContent = 'Listening';
    hold.disabled = done.disabled = false;
  } catch (e) {
    own.stop(true);
    if (rec !== own) return;
    rec = draft = null;
    go('', true);
    const no = e.name === 'NotAllowedError';
    ask(no ? 'Memoir needs the microphone' : 'The microphone did not start', no ? 'Allow the microphone for this site in your browser’s settings, then try again.' : 'Check that a microphone is connected and that no other app is using it.', [['OK', true, 'main']]);
  }
}
function bars(can, levels) {
  const w = can.width = can.clientWidth * devicePixelRatio, t = can.height = can.clientHeight * devicePixelRatio, c = can.getContext('2d'), step = 7 * devicePixelRatio, n = Math.floor(w / step);
  if (levels.length > n) levels.splice(0, levels.length - n);
  c.fillStyle = '#ff7a6d';
  levels.forEach((l, i) => { const y = Math.max(3 * devicePixelRatio, l * t); c.beginPath(); c.roundRect(w - (levels.length - i) * step, (t - y) / 2, step * 0.55, y, step / 3); c.fill(); });
}
async function finish() {
  if (!rec) return;
  const r = rec;
  rec = null;
  await r.stop();
  if (!draft?.pieces.length) { draft = null; await keepDraft(); go('', true); return; }
  go('#review', true);
}
async function giveUp() {
  const r = rec, was = r.paused;
  r.pause();
  if (r.seconds > 3 && !(await ask('Discard this recording?', 'It cannot be brought back.', [['Keep recording', false], ['Discard', true, 'bad']]))) { if (!was && rec === r) r.resume(); return; }
  if (rec !== r) return;
  rec = draft = null;
  await r.stop(true);
  await keepDraft();
  go('', true);
}

// Turns the draft's pieces into text, in order, while the recording may still be going on.
async function hear(d) {
  if (d.hearing) return;
  Object.defineProperty(d, 'hearing', { value: true, configurable: true }); // not kept with the draft
  d.error = '';
  form?.refresh?.();
  try {
    for (let p; (p = d.pieces.find(x => x.text == null)) && draft === d;) {
      try { p.text = await Store.transcribe(p.blob); } catch (e) {
        if (e.status !== 502) throw e;
        const wav = await toWav(p.blob).catch(() => { throw e; });
        p.text = await Store.transcribe(wav);
      }
      delete p.blob;
      if (draft === d) await keepDraft();
      form?.refresh?.();
    }
  } catch (e) { d.error = e.message; }
  delete d.hearing;
  form?.refresh?.();
}

// ---------- the edit screen ----------
// For a new memo it edits the draft, which is kept on this device until it is saved. For a saved one, a copy.
function editor(d, memo) {
  const v = d || { ...structuredClone(memo.data), people: [...(memo.data.people || [])], tags: [...(memo.data.tags || [])] };
  const before = JSON.stringify(v), isNew = !!d;
  let busy = false, undo = null, late = 0, asked = false; // asked: a summary was asked for
  const kept = () => { if (isNew) { clearTimeout(late); late = setTimeout(() => { if (draft === d) keepDraft(); }, 400); } };
  const text = h('textarea', { id: 'text', value: v.text, oninput: () => { v.text = text.value; v.stale = !!v.summary; kept(); refresh(); } });
  const sum = h('textarea', { id: 'sum', value: v.summary, oninput: () => { v.summary = sum.value; undo = null; kept(); refresh(); } });
  const redoText = h('span'), redo = h('button', { class: 'btn', onclick: () => write() }, icon('sum'), redoText), back = h('button', { class: 'link', onclick: () => { v.summary = sum.value = undo; undo = null; kept(); refresh(); } }, 'Undo');
  const say = h('p', { class: 'hint', role: 'status' }), hearNote = h('div', { class: 'note', role: 'status' });
  const save = h('button', { class: 'btn main', onclick: keep }, 'Save');
  const sumPart = [h('div', { class: 'labrow' }, h('label', { class: 'lab', for: 'sum' }, 'Summary'), h('div', { class: 'redo' }, back, redo)), sum, say];
  const textPart = [h('label', { class: 'lab', for: 'text' }, v.typed ? 'Text' : 'Transcript'), text];
  if (v.typed) { text.className = 'long'; text.placeholder = 'What happened?'; sum.placeholder = 'Written for you when you save, unless you write one.'; }
  const body = h('div', {}, v.typed ? [...textPart, ...sumPart] : [...sumPart, ...textPart]);

  async function write() {
    const said = v.text.trim();
    if (busy || !said) return;
    busy = asked = true; say.dataset.bad = ''; refresh();
    try {
      const was = v.summary, got = await Store.summarize(said);
      v.summary = sum.value = got;
      v.stale = v.text.trim() !== said;
      undo = was && was !== got ? was : null;
      kept();
    } catch (e) { say.dataset.bad = `The summary was not written. ${e.message}`; }
    busy = false;
    refresh();
  }
  function refresh() {
    const wait = isNew && v.pieces?.length > 0;
    if (wait && !v.hearing && !v.error && v.pieces.every(p => p.text != null)) {
      // All of it is text now.
      v.text = text.value = v.pieces.map(p => p.text).filter(Boolean).join(' ');
      v.pieces = [];
      if (draft === d) keepDraft();
      if (v.text) return void write();
      return refresh();
    }
    const silent = isNew && !v.typed && !wait && !v.text.trim() && !v.summary;
    hearNote.hidden = !wait && !silent;
    if (wait) hearNote.replaceChildren(v.error ? h('p', {}, `Your recording is safe on this device, but it was not written down yet. ${v.error}`) : h('p', { class: 'busy' }, 'Writing down what you said…'), v.error ? h('button', { class: 'btn main', onclick: () => hear(d) }, 'Try again') : '');
    else if (silent) hearNote.replaceChildren(h('p', {}, 'No words were heard in this recording.'), h('button', { class: 'btn main', onclick: async () => { draft = form = null; await keepDraft(); record(); } }, 'Record again'));
    body.hidden = wait || silent;
    text.dir = sum.dir = sideOf(v);
    sum.disabled = busy;
    redoText.textContent = v.summary ? 'Regenerate' : 'Write summary';
    redo.disabled = busy || !v.text.trim();
    back.hidden = !undo || busy;
    say.className = 'hint' + (busy ? ' busy' : '');
    say.textContent = busy ? 'Summarizing…' : say.dataset.bad || (v.stale ? `The ${v.typed ? 'text' : 'transcript'} changed after this summary was written.` : '');
    save.disabled = wait || silent || busy || !v.text.trim();
  }
  async function keep() {
    // A written memo gets its summary now, if it has none. Without a connection it is saved without one.
    if (v.typed && !v.summary.trim() && !asked) { await write(); if (draft !== d) return; }
    const id = memo?.id || Store.newId(), old = memo?.data || {};
    const data = { ...old, text: v.text.trim(), summary: v.summary.trim(), date: v.date || dayOf(), time: v.time || '', people: v.people, tags: v.tags, made: v.made || Date.now() };
    if (v.stale) data.stale = true; else delete data.stale;
    save.disabled = true;
    try { await Store.put('memo', id, data); } catch { save.disabled = false; return void ask('This memo was not saved', 'This device has no room to keep it. Free some space and try again.', [['OK', true, 'main']]); }
    form = null;
    if (isNew) { draft = null; clearTimeout(late); await keepDraft(); filter = everything(); go('', true); scrollTo(0, 0); } else leave();
  }
  async function quit() {
    if (isNew) return void dropDraft();
    if (JSON.stringify(v) !== before && !(await ask('Leave without saving?', 'Your changes to this memo will be lost.', [['Stay', false], ['Leave', true, 'bad']]))) return;
    form = null;
    leave();
  }
  form = { draft: d, id: memo?.id, refresh };
  refresh();
  if (isNew && v.pieces?.some(p => p.text == null)) hear(d);
  return h('main', {},
    h('div', { class: 'back' }, isNew ? null : h('button', { class: 'icon', 'aria-label': 'Back', onclick: quit }, icon('back')), h('h1', {}, isNew ? 'New memo' : 'Edit memo')), hearNote, body,
    h('div', { class: 'two' },
      h('div', {}, h('label', { class: 'lab', for: 'date' }, 'Date'), h('input', { class: 'field', type: 'date', id: 'date', required: true, value: v.date, onchange: e => { if (!e.target.value) e.target.value = v.date; v.date = e.target.value; kept(); } })),
      h('div', {}, h('label', { class: 'lab', for: 'time' }, 'Time (optional)'), h('input', { class: 'field', type: 'time', id: 'time', value: v.time || '', onchange: e => { v.time = e.target.value; kept(); } }))),
    picker({ label: 'People', hint: 'Find or add a person', list: () => names().map(p => [p.id, p.data.name]), chosen: v.people, add: addPerson, change: kept, phone: true, more: contactsLike }),
    picker({ label: 'Tags', hint: 'Find or add a tag', list: () => [...new Set([...v.tags, ...allTags(Store.live('memo'))])].map(t => [t, '#' + t]), chosen: v.tags, add: async t => known([...v.tags, ...allTags(Store.live('memo'))], cleanTag(t)) || cleanTag(t), change: kept }),
    h('div', { class: 'bar' }, h('button', { class: 'btn' + (isNew ? ' bad' : ''), onclick: quit }, isNew ? 'Discard' : 'Cancel'), save));
}

// Chips to switch on and off, with a box that narrows the list and adds what is missing.
// more: other choices for what is typed, not in the list yet, each [name, what adds it]. With it, nothing but what is chosen
// shows until something is typed.
function picker({ label, hint, list, chosen, add, change, phone, more }) {
  const box = h('input', { class: 'field', dir: 'auto', placeholder: hint, 'aria-label': hint, autocomplete: 'off', enterkeyhint: 'done', oninput: paint, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); put(); } } });
  const row = h('div', { class: 'chips' }), plus = h('button', { class: 'btn', onclick: () => put() }, 'Add');
  const turn = id => { const i = chosen.indexOf(id); if (i < 0) chosen.push(id); else chosen.splice(i, 1); if (more && i < 0) { box.value = ''; box.focus(); } change(); paint(); };
  async function put() {
    // The box is emptied at once, so what is typed next is not lost.
    const typed = box.value;
    box.value = '';
    const id = typed.trim() && await add(typed);
    if (!id) return;
    if (!chosen.includes(id)) chosen.push(id);
    change(); paint();
    // Ready for the next one, unless the person has moved on meanwhile.
    if ([box, plus, document.body].includes(document.activeElement)) box.focus();
  }
  function paint() {
    const q = box.value.trim().replace(/^#/, '').toLocaleLowerCase(), all = list();
    const rest = more && !q ? [] : all.filter(([id, n]) => !chosen.includes(id) && (more ? hasWords(n, q) : n.toLocaleLowerCase().includes(q)));
    row.replaceChildren(...[...all.filter(([id]) => chosen.includes(id)), ...(more ? rest : rest.slice(0, 14))].map(([id, n]) => h('button', { class: 'chip', dir: 'auto', 'aria-pressed': String(chosen.includes(id)), onclick: () => turn(id) }, face(id), n)),
      ...(more && q ? more(q) : []).map(([n, get]) => h('button', { class: 'chip other', dir: 'auto', title: 'From Google Contacts', onclick: async () => turn(await get()) }, icon('contact'), n)),
      ...(more && q && !all.some(([, n]) => known([n], box.value.trim())) ? [h('button', { class: 'chip other', dir: 'auto', onclick: () => put() }, icon('plus'), `Add “${cleanName(box.value)}”`)] : []));
    row.hidden = !row.children.length;
    plus.hidden = !!more || !q;
  }
  paint();
  if (more && form) form.faces = paint;
  return h('section', { class: 'pick' }, h('div', { class: 'person' }, h('h2', { class: 'lab' }, label), box, plus), row,
    phone && 'contacts' in navigator ? h('button', { class: 'btn phone', onclick: async () => { for (const id of await fromPhone()) if (!chosen.includes(id)) chosen.push(id); change(); paint(); } }, icon('phone'), 'Add from phone contacts') : null);
}

// ---------- installing ----------
// The menu, and on a phone the sign-in page too, offer to install Memoir until it is installed. Chrome says when that is
// possible, and does not while it is installed. iPhones never say, so there the button explains how, and can be put away.
const agent = navigator.userAgent, apple = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1);
const phone = apple || /Android/.test(agent);
let offer = null;
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true || Store.local('installed');
const canInstall = () => !installed() && !!(offer || apple);
function installBar() {
  if (!phone || !canInstall()) return null;
  return h('div', { class: 'note' }, h('p', {}, 'Keep Memoir on your home screen.'), h('button', { class: 'btn main', onclick: install }, 'Install as an app'));
}
async function install() {
  if (offer) {
    const o = offer;
    offer = null; // it can be used only once; the browser makes a new one when it is turned down
    await o.prompt();
    await o.userChoice.catch(() => {});
  } else {
    const say = await ask('Install Memoir', 'In your browser, tap Share (it may be behind the ••• button), then Add to Home Screen, then Add. Open Memoir from there and sign in once.', [['It is installed', 'done'], ['OK', 'ok', 'main']]);
    if (say === 'done') Store.local('installed', true);
  }
  refreshHome();
}
const refreshHome = () => { if (!editing()) draw(); };
addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; refreshHome(); });
addEventListener('appinstalled', () => { offer = null; refreshHome(); });

// ---------- starting ----------
addEventListener('hashchange', () => depth++);
// A tap elsewhere, or Escape, closes an open filter.
addEventListener('click', e => { for (const d of document.querySelectorAll('.drop[open]')) if (!d.contains(e.target)) d.open = false; });
addEventListener('keydown', e => { const d = e.key === 'Escape' && document.querySelector('.drop[open]'); if (d) { d.open = false; d.firstChild.focus(); } });
addEventListener('popstate', async () => {
  // Leaving the recording with the browser's Back keeps what was said.
  if (rec && location.hash !== '#record') return void finish();
  if (!location.hash.startsWith('#edit')) form = null;
  draw();
});
addEventListener('beforeunload', e => { if (rec) e.preventDefault(); });
addEventListener('online', () => Store.sync());
document.addEventListener('visibilitychange', () => { if (!document.hidden) { Store.sync(); lookForNew(); } });
const editing = () => rec || form || $dialog.open;

// An installed app can stay open for days, with no reload button. When it is opened again and a newer version has been
// published, it loads that one, but never in the middle of something.
let lockable = false; // whether this device can check who holds it
canLock().then(can => { lockable = can; });
let version = '', outdated = false;
async function lookForNew() {
  try {
    const now = (await Promise.all(['./', 'app.js', 'store.js', 'lib.js', 'lock.js'].map(async f => { const r = await fetch(f, { method: 'HEAD', cache: 'no-cache' }); if (!r.ok) throw r; return r.headers.get('etag'); }))).join();
    outdated ||= !!version && now !== version;
    version = now;
  } catch { /* offline: next time */ }
  renew();
}
const renew = () => { if (outdated && !locked() && !editing() && !speaker && !location.hash.startsWith('#summary')) location.reload(); };
addEventListener('unlocked', () => renew()); // not while the device is asking
navigator.serviceWorker?.addEventListener('message', e => { if (e.data === 'newer') { outdated = true; renew(); } }); // from sw.js

Store.on({
  changed: what => { if (what === 'account') doorNote = 'You were signed out. Sign in again to go on. Nothing on this device was lost.'; if (what === 'account' ? !rec : !editing()) draw(); },
  trouble: t => { if (t !== notice) { notice = t; if (!editing()) draw(); } },
});

(async () => {
  // Draw at once, so a slow answer from the server never leaves an empty page.
  if (location.hash.includes('state=')) doorNote = 'Signing in…';
  try { await Store.load(); draft = (await Store.meta.get('draft')) || null; book = (await Store.meta.get('book')) || null; } catch { notice = 'This browser is not keeping data, so memos may not be saved here. A private window can cause this.'; }
  const back = location.hash.includes('state=');
  if (back) $app.replaceChildren(Store.account ? h('p', { class: 'hint', role: 'status', style: 'padding:24px 0' }, 'Coming back from Google…') : door()); else draw();
  let google;
  if (back) {
    try { google = await Store.arrive(); doorNote = ''; draft = (await Store.meta.get('draft')) || null; } catch (e) { doorNote = e.message; }
    guard();
    if (google?.contacts && Store.account) { history.replaceState(null, '', '#people'); fromGoogle(google); } else draw();
  }
  Store.sync();
  lookForNew();
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();

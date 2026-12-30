// What Claude can do with one person's memos. Memos, people and tags are handled the way the app does it, with the same
// lib.js. Deleting, and changing more than FEW memos in one go, needs two calls: the first only tells what would happen.
import { newestFirst, matches, cleanTag, cleanName, known, allTags, renameTag } from '../../lib.js';
import { fail, hash } from './util.js';

const FEW = 5, MAX_DOC = 200000, MAX_DOCS = 20000, ROOM = 80000;
const arr = (items, description) => ({ type: 'array', items, description }), str = description => ({ type: 'string', description });
const names = arr({ type: 'string' }, 'Names of people, as they are in Memoir. A name that is not there yet is added to the People list, so check the spelling of known names first.');
const tags = arr({ type: 'string' }, 'Tags, without #.');
const ids = arr({ type: 'string' }, 'Memo ids, from search_memos.');
const confirm = str('The code from the preview. Leave it out at first. Send it only after the user has seen the preview and agreed.');
const tool = (name, title, hints, description, properties, required = []) => ({ name, title, description, inputSchema: { type: 'object', properties, required, additionalProperties: false }, annotations: { title, readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false, ...hints } });
const READ = { readOnlyHint: true, idempotentHint: true }, HARM = { destructiveHint: true };

export const TOOLS = [
  tool('search_memos', 'Search memos', READ, 'Find memos, newest first, by words, person, tag and dates, all optional and all of which must fit. With none, lists every memo. Gives ids, dates, people, tags and summaries, and transcripts when asked. When `next_offset` comes back there are more.', {
    words: str('Every one of these words must appear in the transcript, summary, people or tags. Memos can be in any language, so try the words in the language the user writes in.'),
    person: str('A name from the People list.'), tag: str('A tag, without #.'),
    from: str('First day, YYYY-MM-DD.'), to: str('Last day, YYYY-MM-DD.'),
    transcripts: { type: 'boolean', description: 'Give the full transcripts too.' },
    limit: { type: 'integer', minimum: 1, maximum: 200, description: 'How many at most. 50 unless given.' }, offset: { type: 'integer', minimum: 0 },
  }),
  tool('read_memos', 'Read memos', READ, 'Get memos with their full transcripts, by id.', { ids }, ['ids']),
  tool('list_people_and_tags', 'List people and tags', READ, 'All people and tags with the number of memos of each, the number of memos, and the first and last day with one.', {}),
  tool('add_memos', 'Add memos', {}, 'Write new memos. Use the user\'s own words in their language for the transcript, and do not add facts.', {
    memos: arr({ type: 'object', additionalProperties: false, required: ['date', 'transcript', 'summary'], properties: { date: str('YYYY-MM-DD.'), time: str('HH:MM, 24 hours. Leave out when not known.'), transcript: str('The memo itself.'), summary: str('One to three short sentences in the language of the transcript, from the user\'s point of view.'), people: names, tags } }),
  }, ['memos']),
  tool('edit_memos', 'Edit memos', HARM, `Change memos. Each edit applies to all the memos in its ids, and changes only what it names. When more than ${FEW} memos would change, the first call only gives a preview and a confirm code.`, {
    edits: arr({ type: 'object', additionalProperties: false, required: ['ids'], properties: {
      ids, date: str('YYYY-MM-DD.'), time: str('HH:MM, 24 hours, or empty to remove it.'),
      transcript: str('Replaces the whole transcript. For one memo only. Give a new summary with it when the meaning changes.'), summary: str('Replaces the summary. For one memo only.'),
      replace: arr({ type: 'object', additionalProperties: false, required: ['find', 'with'], properties: { find: str('Exact text, capitals included.'), with: { type: 'string' } } }, 'Text to replace wherever it is in the transcript and summary, such as a misspelled name.'),
      people: { ...names, description: 'Replaces the list of people. ' + names.description }, add_people: names, remove_people: arr({ type: 'string' }, 'Names to take off these memos.'),
      tags: { ...tags, description: 'Replaces the list of tags, without #.' }, add_tags: tags, remove_tags: tags,
    } }), confirm,
  }, ['edits']),
  tool('delete_memos', 'Delete memos', HARM, 'Delete memos for good, on all the user\'s devices. The first call only gives a preview and a confirm code.', { ids, confirm }, ['ids']),
  tool('add_people', 'Add people', {}, 'Add names to the People list. Memos can then be about them, and recordings recognise their names.', { names: arr({ type: 'string' }) }, ['names']),
  tool('rename_person', 'Rename a person', HARM, 'Change a person\'s name everywhere. The text of memos stays: use replace in edit_memos for that.', { name: str('The name now.'), new_name: { type: 'string' } }, ['name', 'new_name']),
  tool('remove_person', 'Remove a person', HARM, 'Take a person off the People list and off all memos. The memos stay. The first call only gives a preview and a confirm code.', { name: { type: 'string' }, confirm }, ['name']),
  tool('rename_tag', 'Rename a tag', HARM, `Change a tag in all memos that have it. When the new name is another tag's, the two are joined. The first call only gives a preview and a confirm code when tags are joined or more than ${FEW} memos change.`, { tag: { type: 'string' }, new_tag: { type: 'string' }, confirm }, ['tag', 'new_tag']),
];

export async function use(env, sub, name, a) {
  const { results } = await env.DB.prepare('SELECT id, kind, data, last FROM docs WHERE sub = ? AND gone = 0').bind(sub).all();
  const all = results.map(r => ({ ...r, data: JSON.parse(r.data) }));
  const box = { env, sub, memos: all.filter(d => d.kind === 'memo'), people: all.filter(d => d.kind === 'person'), fresh: [] };
  return DO[name](box, a);
}

const DO = {
  search_memos(box, a) {
    const person = given(a.person) && someone(box, a.person).id, from = given(a.from) && day(a.from), to = given(a.to) && day(a.to);
    const words = given(a.words) ? word(a.words, 'words').toLocaleLowerCase().split(/\s+/).filter(Boolean) : [];
    const hits = box.memos.filter(m => {
      if ((from && m.data.date < from) || (to && m.data.date > to) || !matches(m, { person, tag: given(a.tag) && cleanTag(word(a.tag, 'tag')) })) return false;
      const said = words.length && [m.data.text, m.data.summary, ...called(box, m), ...(m.data.tags || [])].join('\n').toLocaleLowerCase();
      return words.every(w => said.includes(w));
    }).sort(newestFirst);
    const start = whole(a.offset, 0, 0, 1e9), some = fill(hits.slice(start, start + whole(a.limit, 50, 1, 200)), m => show(box, m, a.transcripts === true));
    return { found: hits.length, memos: some, ...(start + some.length < hits.length ? { next_offset: start + some.length } : {}) };
  },
  read_memos(box, a) {
    const list = pick(box, a.ids), some = fill(list, m => show(box, m, true));
    return { memos: some, ...(some.length < list.length ? { not_read_yet: list.slice(some.length).map(m => m.id) } : {}) };
  },
  list_people_and_tags(box) {
    const count = f => box.memos.filter(m => matches(m, f)).length, days = box.memos.map(m => m.data.date).sort();
    return {
      memos: box.memos.length, first_day: days[0], last_day: days.at(-1),
      people: box.people.map(p => ({ name: p.data.name, memos: count({ person: p.id }) })).sort((x, y) => y.memos - x.memos),
      tags: allTags(box.memos).map(t => ({ tag: t, memos: count({ tag: t }) })),
    };
  },
  async add_memos(box, a) {
    const now = Date.now();
    const rows = list(a.memos, 'memos').map((m, i) => ({ id: crypto.randomUUID(), kind: 'memo', data: {
      text: full(m?.transcript, 'transcript'), summary: full(m.summary, 'summary'), date: day(m.date), time: given(m.time) ? hour(m.time) : '',
      people: persons(box, m.people || []), tags: labels(box, m.tags || []), made: now + i,
    } }));
    await save(box, rows);
    return { added: rows.map(r => show(box, r)), ...news(box) };
  },
  async edit_memos(box, a) {
    const now = new Map(); // id -> the memo as it would be
    for (const e of list(a.edits, 'edits')) {
      const on = pick(box, e?.ids);
      if (on.length > 1 && (given(e.transcript) || given(e.summary))) throw fail('A transcript or summary can only be set for one memo at a time.');
      const add = persons(box, e.add_people || []), set = e.people && persons(box, e.people), drop = list(e.remove_people || [], 'remove_people', true).map(n => someone(box, n).id);
      const less = list(e.remove_tags || [], 'remove_tags', true).map(t => cleanTag(word(t, 'tag'))), more = labels(box, e.add_tags || []), only = e.tags && labels(box, e.tags);
      const swaps = list(e.replace || [], 'replace', true).map(r => { if (typeof r?.find !== 'string' || !r.find || typeof r.with !== 'string') throw fail('Each replace needs find and with.'); return r; });
      for (const m of on) {
        const old = now.get(m.id) || m.data, d = { ...old };
        if (given(e.date)) d.date = day(e.date);
        if (typeof e.time === 'string') d.time = e.time ? hour(e.time) : '';
        if (given(e.transcript)) d.text = full(e.transcript, 'transcript');
        if (given(e.summary)) d.summary = full(e.summary, 'summary');
        for (const r of swaps) { d.text = (d.text || '').split(r.find).join(r.with); d.summary = (d.summary || '').split(r.find).join(r.with); }
        if (!d.text.trim() && old.text?.trim()) throw fail('That would leave a memo without a transcript.');
        // The same mark the app sets when the transcript changed after the summary was written.
        if (given(e.summary)) delete d.stale; else if (given(e.transcript) && d.text !== old.text && d.summary) d.stale = true;
        d.people = [...new Set([...(set || d.people || []), ...add])].filter(p => !drop.includes(p));
        d.tags = [...(only || d.tags || []), ...more].filter((t, i, ts) => !known(less, t) && ts.findIndex(x => known([x], t)) === i);
        now.set(m.id, d);
      }
    }
    const rows = box.memos.filter(m => now.has(m.id) && JSON.stringify(canon(m.data)) !== JSON.stringify(canon(now.get(m.id)))).map(m => ({ ...m, was: m.last, data: now.get(m.id) }));
    if (!rows.length) throw fail('Nothing would change. Check the ids, and that text to replace is written exactly as it is in the memo.');
    const wait = rows.length > FEW && await ask(box, a.confirm, `${rows.length} memos would change.`, rows, rows.map(r => ({ before: brief(box, box.memos.find(m => m.id === r.id)), after: brief(box, r) })));
    if (wait) return wait;
    return { ...await save(box, rows), ...news(box) };
  },
  async delete_memos(box, a) {
    const rows = pick(box, a.ids).map(m => ({ ...m, was: m.last, gone: true }));
    return await ask(box, a.confirm, `${many(rows.length)} would be deleted for good.`, rows, rows.map(r => brief(box, r))) || save(box, rows, 'deleted');
  },
  async add_people(box, a) {
    const had = box.people.length;
    persons(box, list(a.names, 'names'));
    if (box.people.length === had) return { note: 'They are all in the list already.' };
    await save(box, []);
    return news(box);
  },
  async rename_person(box, a) {
    const p = someone(box, a.name), name = cleanName(full(a.new_name, 'new_name')), other = known(box.people.filter(x => x !== p), name, x => x.data.name);
    if (other) throw fail(`${other.data.name} is already in the People list, and two people cannot have the same name.`);
    await save(box, [{ ...p, was: p.last, data: { ...p.data, name } }]);
    return { renamed: { from: p.data.name, to: name } };
  },
  async remove_person(box, a) {
    const p = someone(box, a.name), n = box.memos.filter(m => matches(m, { person: p.id })).length, rows = [{ ...p, was: p.last, gone: true }];
    const wait = await ask(box, a.confirm, `${p.data.name} would be taken off the People list and off ${many(n)}. The memos stay.`, rows);
    if (wait) return wait;
    await save(box, rows);
    return { removed: p.data.name };
  },
  async rename_tag(box, a) {
    const tag = cleanTag(word(a.tag, 'tag')), to = cleanTag(word(a.new_tag, 'new_tag')), every = allTags(box.memos), now = known(every, tag), other = known(every.filter(t => t !== now), to);
    if (!now) throw fail(`There is no tag ${tag}.`);
    if (!to) throw fail('Give the new tag.');
    const rows = box.memos.filter(m => matches(m, { tag })).map(m => ({ ...m, was: m.last, data: { ...m.data, tags: renameTag(m.data.tags, tag, other || to) } }));
    const wait = (other || rows.length > FEW) && await ask(box, a.confirm, other ? `#${now} would be joined into #${other} in ${many(rows.length)}. They cannot be told apart afterwards.` : `#${now} would become #${to} in ${many(rows.length)}.`, rows);
    return wait || save(box, rows);
  },
};

// ---------- what Claude sees ----------
const many = n => (n === 1 ? '1 memo' : n + ' memos');
const cut = (t, n) => (t.length > n ? t.slice(0, n) + '…' : t);
const called = (box, m) => (m.data.people || []).map(id => box.people.find(p => p.id === id)?.data.name).filter(Boolean);
function show(box, m, whole) {
  const d = m.data, t = d.text || '';
  return {
    id: m.id, date: d.date, ...(d.time ? { time: d.time } : {}), people: called(box, m), tags: d.tags || [], summary: d.summary || '', ...(d.stale ? { summary_older_than_transcript: true } : {}),
    ...(whole ? { transcript: cut(t, ROOM), ...(t.length > ROOM ? { transcript_cut: 'Too long to give whole. Change it only with replace.' } : {}) } : d.summary ? {} : { transcript_start: cut(t, 300) }),
  };
}
const brief = (box, m) => { const s = show(box, m); return { ...s, summary: cut(s.summary || s.transcript_start || '', 160), transcript_start: undefined }; };
// As many as fit in one answer, and always one.
function fill(list, f) {
  const out = [];
  let room = ROOM;
  for (const m of list) { const s = f(m); if ((room -= JSON.stringify(s).length) < 0 && out.length) break; out.push(s); }
  return out;
}
const news = box => (box.fresh.length ? { new_people: box.fresh.map(p => p.data.name) } : {});

// Nothing once the code fits, or else the preview to answer with. The code belongs to exactly this change to exactly
// these copies: when something changed in between, it no longer fits and there is a new preview.
async function ask(box, code, what, rows, list = []) {
  const right = (await hash(JSON.stringify([box.sub, what, rows.map(r => [r.id, r.was, r.gone ? 0 : canon({ ...r.data, people: r.kind === 'memo' ? called(box, r) : 0 })])]))).slice(0, 12);
  if (code === right) return null;
  return { done: false, preview: what, ...(code ? { note: 'That code does not fit this change. The memos or the arguments are not the same as in the preview.' } : {}), ...(list.length ? { memos: list.slice(0, 30), ...(list.length > 30 ? { and_more: list.length - 30 } : {}) } : {}),
    confirm: right, next: 'Nothing has changed. Tell the user what would happen and ask. Only when they agree, call again with the same arguments and this confirm code.' };
}

// ---------- what Claude sends ----------
const given = v => v !== undefined && v !== null && v !== '';
const canon = d => Object.fromEntries(Object.entries(d).sort(([x], [y]) => (x < y ? -1 : 1)));
function list(v, name, none) { if (!Array.isArray(v) || (!none && !v.length)) throw fail(`${name} must be a list${none ? '' : ' with something in it'}.`); return v; }
function word(v, name) { if (typeof v !== 'string') throw fail(`${name} must be text.`); return v; }
function full(v, name) { const t = word(v, name).trim(); if (!t) throw fail(`${name} cannot be empty.`); return t; }
const whole = (v, none, min, max) => (Number.isInteger(v) ? Math.min(max, Math.max(min, v)) : none);
function day(v) {
  const t = /^\d{4}-\d\d-\d\d$/.test(v) && new Date(v + 'T00:00:00Z');
  if (!t || Number.isNaN(+t) || t.toISOString().slice(0, 10) !== v) throw fail(`${v} is not a date. Write it as YYYY-MM-DD.`);
  return v;
}
function hour(v) { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw fail(`${v} is not a time. Write it as HH:MM.`); return v; }
function pick(box, v) {
  const want = [...new Set(list(v, 'ids'))], got = want.map(id => box.memos.find(m => m.id === id)), lost = want.filter((_, i) => !got[i]);
  if (lost.length) throw fail(`There is no memo with the id ${lost.slice(0, 5).join(', ')}. Search again.`);
  return got;
}
function someone(box, name) {
  const p = known(box.people, cleanName(word(name, 'name')), x => x.data.name);
  if (!p) throw fail(`${name} is not in the People list. See list_people_and_tags.`);
  return p;
}
// The ids of these names. Those not in the list yet join it, and are saved together with the memos.
function persons(box, v) {
  return [...new Set(list(v, 'people', true).map(n => {
    const name = cleanName(full(n, 'name'));
    let p = known(box.people, name, x => x.data.name);
    if (!p) { p = { id: crypto.randomUUID(), kind: 'person', data: { name } }; box.people.push(p); box.fresh.push(p); }
    return p.id;
  }))];
}
function labels(box, v) {
  const every = allTags(box.memos);
  return list(v, 'tags', true).map(t => cleanTag(full(t, 'tag'))).filter(Boolean).map(t => known(every, t) || t).filter((t, i, ts) => known(ts, t) === t && ts.indexOf(t) === i);
}

// ---------- saving ----------
// One statement, so it happens as a whole. A record that changed on a device since it was read here (its last is not
// what it was) is left alone and reported. Each gets its own seq, which is what devices go by to fetch what is new.
const SAVE = `INSERT INTO docs (sub, id, kind, data, last, gone, seq)
  SELECT ?1, json_extract(j.value, '$.id'), json_extract(j.value, '$.kind'), json_extract(j.value, '$.data'), json_extract(j.value, '$.last'), json_extract(j.value, '$.gone'), s.top + j.key + 1
  FROM json_each(?2) AS j JOIN (SELECT COALESCE(MAX(seq), 0) AS top FROM docs WHERE sub = ?1) AS s LEFT JOIN docs AS d ON d.sub = ?1 AND d.id = json_extract(j.value, '$.id')
  WHERE d.last IS json_extract(j.value, '$.was')
  ON CONFLICT (sub, id) DO UPDATE SET data = excluded.data, last = excluded.last, gone = excluded.gone, seq = excluded.seq
  RETURNING id`;
async function save(box, rows, verb = 'changed') {
  const all = [...box.fresh, ...rows], now = Date.now(), parts = [[]];
  let size = 0;
  for (const r of all) {
    const data = JSON.stringify(r.gone ? {} : r.data);
    if (data.length > MAX_DOC) throw fail('A memo is too long to save.');
    if ((size += data.length) > 3e5) { parts.push([]); size = data.length; } // a statement's values have a size limit
    parts.at(-1).push({ id: r.id, kind: r.kind, data, last: Math.max(now, (r.was || 0) + 1), gone: r.gone ? 1 : 0, was: r.was ?? null });
  }
  if (all.some(r => r.was === undefined)) {
    const { n } = await box.env.DB.prepare('SELECT COUNT(*) AS n FROM docs WHERE sub = ?').bind(box.sub).first();
    if (n + all.filter(r => r.was === undefined).length > MAX_DOCS) throw fail('Memoir is full.');
  }
  const got = await box.env.DB.batch(parts.map(p => box.env.DB.prepare(SAVE).bind(box.sub, JSON.stringify(p))));
  const kept = new Set(got.flatMap(g => g.results.map(r => r.id))), lost = rows.filter(r => !kept.has(r.id)).map(r => r.id);
  return { [verb]: rows.length - lost.length, ...(lost.length ? { not_done: lost, note: 'These changed on a device at the same moment, so they were left alone. Read them again.' } : {}) };
}

// `node check.js`: checks the small functions, and the server from sign-in to summaries, with a database in memory.
import assert from 'node:assert/strict';
import { byDay, matches, cleanTag, allTags, renameTag, monthDays, newer, clock, langOf, sayable, gather } from './lib.js';
import worker from './sync/src/index.js';
import { testEnv } from './sync/dev.js';

let n = 0;
const check = async (what, f) => { try { await f(); n++; } catch (e) { console.error(`FAILED: ${what}\n`, e); process.exitCode = 1; } };
const memo = (date, time, made, more) => ({ data: { date, time, made, ...more } });

await check('the feed is newest first', () => {
  const list = [memo('2026-01-02', '', 5), memo('2026-01-03', '08:00', 1), memo('2026-01-02', '09:00', 2), memo('2026-01-03', '21:15', 0), memo('2026-01-02', '', 9)];
  assert.deepEqual([...byDay(list)].map(([d, ms]) => [d, ms.map(m => m.data.made)]), [['2026-01-03', [0, 1]], ['2026-01-02', [2, 9, 5]]]);
});
await check('filters', () => {
  const m = memo('2026-01-02', '', 1, { people: ['p1'], tags: ['Work'] });
  assert(matches(m, {}) && matches(m, { people: ['p1'], tags: ['work'] }) && matches(m, { people: ['p2', 'p1'], tags: ['home', 'work'] }));
  assert(matches(m, { person: 'p1', tag: 'work' }) && !matches(m, { person: 'p2' }) && !matches(m, { tag: 'home' }));
  assert(!matches(m, { people: ['p2', 'p3'] }) && !matches(m, { people: ['p1'], tags: ['home'] }));
});
await check('renaming a tag', () => {
  assert.deepEqual(renameTag(['a', 'Work', 'b'], 'work', 'Job'), ['a', 'Job', 'b']);
  assert.deepEqual(renameTag(['Job', 'work'], 'work', 'Job'), ['Job']);
  assert.deepEqual(renameTag(['work'], 'work', 'Work'), ['Work']);
});
await check('tags', () => {
  assert.equal(cleanTag('  ##big   idea '), 'big idea');
  assert.deepEqual(allTags([memo('', '', 0, { tags: ['b', 'Work'] }), memo('', '', 0, { tags: ['work'] })]), ['Work', 'b']);
});
await check('the language to read in', () => {
  assert.equal(langOf('Lunch with דנה', 'en-US'), 'en'); assert.equal(langOf('נפגשתי עם Dana היום', 'en-US'), 'he');
  assert.equal(langOf('Lunch', 'he-IL'), 'en'); assert.equal(langOf('Déjeuner', 'fr'), 'fr'); assert.equal(langOf('12', 'en'), 'en');
});
await check('speech in short pieces, nothing lost', () => {
  assert.deepEqual(sayable('One. Two is 3.5!  Three\nfour'), ['One.', 'Two is 3.5!', 'Three', 'four']);
  const long = 'word '.repeat(100) + 'x'.repeat(450), got = sayable(long);
  assert(got.every(p => p.length <= 200)); assert.equal(got.join('').replace(/ /g, ''), long.replace(/ /g, ''));
});
await check('many memos as one text', () => {
  const list = [memo('2026-01-02', '', 1, { text: 'b'.repeat(50), summary: 'B' }), memo('2026-01-03', '08:00', 1, { text: 'new', summary: 'N' }), memo('2026-01-01', '', 1, { text: 'a'.repeat(50) })];
  assert.deepEqual(gather(list.slice(1, 2)), { text: '[2026-01-03 08:00]\nnew', used: 1 });
  assert.equal(gather(list).used, 3);
  assert.deepEqual(gather(list, 45), { text: '[2026-01-02]\nB\n\n[2026-01-03 08:00]\nnew', used: 2 });
});
await check('the calendar', () => {
  const feb = monthDays(2026, 1, 0), mon = monthDays(2027, 0, 1);
  assert.equal(feb.length, 28); assert.equal(feb[0].day, '2026-02-01');
  assert.equal(mon[0].day, '2026-12-28'); assert(mon[0].out); assert.equal(mon.length % 7, 0);
});
await check('the newer copy stays', () => assert(newer(null, { last: 1 }) && newer({ last: 1 }, { last: 2 }) && !newer({ last: 3 }, { last: 2 })));
await check('clock', () => assert.equal(clock(65.4), '1:05'));

const env = testEnv();
const call = async (path, { body, token, origin = 'https://posener.github.io', raw } = {}) => {
  const r = await worker.fetch(new Request('https://x' + path, { method: body !== undefined ? 'POST' : 'GET', headers: { origin, ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: raw ? body : body && JSON.stringify(body) }), env);
  return { status: r.status, cors: r.headers.get('access-control-allow-origin'), ...(await r.json()) };
};
const a = await call('/dev-login', { body: { sub: 'a' } }), b = await call('/dev-login', { body: { sub: 'b' } });
const doc = (id, last, text, more) => ({ id, kind: 'memo', data: { text }, last, ...more });

await check('memos need a sign-in', async () => {
  for (const [p, body] of [['/docs'], ['/docs', { docs: [] }], ['/transcribe', 'x'], ['/summarize', { text: 'x' }], ['/overview', { text: 'x' }]]) assert.equal((await call(p, { body })).status, 401);
  assert.equal((await call('/login', { body: { credential: 'a.b.c', nonce: 'x' } })).status, 401);
});
await check('only the app may call', async () => { assert.equal((await call('/docs', { token: a.token, origin: 'https://evil.example' })).cors, null); assert.equal((await call('/docs', { token: a.token })).cors, 'https://posener.github.io'); });
await check('each account sees only its own', async () => {
  await call('/docs', { token: a.token, body: { docs: [doc('m1', 10, 'one'), doc('m2', 10, 'two')] } });
  assert.deepEqual((await call('/docs', { token: a.token })).docs.map(d => d.data.text), ['one', 'two']);
  await call('/docs', { token: b.token, body: { docs: [doc('m1', 99, 'mine')] } });
  assert.equal((await call('/docs', { token: a.token })).docs[0].data.text, 'one');
  assert.notEqual(a.user, b.user);
});
await check('only news is sent, the newer wins, deletions travel', async () => {
  const { seq } = await call('/docs', { token: a.token });
  await call('/docs', { token: a.token, body: { docs: [doc('m1', 5, 'old')] } });
  assert.equal((await call('/docs?since=' + seq, { token: a.token })).docs.length, 0);
  await call('/docs', { token: a.token, body: { docs: [doc('m1', 20, 'new'), doc('m2', 21, 'x', { gone: true })] } });
  const got = await call('/docs?since=' + seq, { token: a.token });
  assert.deepEqual(got.docs.map(d => [d.id, d.data.text, d.gone]), [['m1', 'new', false], ['m2', undefined, true]]);
});
await check('more than one page of memos', async () => {
  for (let i = 0; i < 3; i++) await call('/docs', { token: b.token, body: { docs: Array.from({ length: 100 }, (_, k) => doc(`n${i}-${k}`, 1, 'x')) } });
  const one = await call('/docs', { token: b.token }), two = await call('/docs?since=' + one.seq, { token: b.token });
  assert(one.more && !two.more); assert.equal(one.docs.length + two.docs.length, 301);
});
await check('bad records are refused', async () => { for (const d of [null, doc('a b', 1, ''), doc('x', 'now', ''), { ...doc('x', 1, ''), kind: 'y' }, doc('x', 1, 'x'.repeat(3e5))]) assert((await call('/docs', { token: a.token, body: { docs: [d] } })).status >= 400); });
await check('voice becomes text, text a summary', async () => {
  assert.match((await call('/transcribe', { token: a.token, body: new Uint8Array(50000), raw: true })).text, /^Spoken part 1/);
  assert.match((await call('/summarize', { token: a.token, body: { text: 'Hello' } })).summary, /Hello/);
  assert.equal((await call('/summarize', { token: a.token, body: { text: ' ' } })).status, 400);
});
await check('one summary of many memos', async () => {
  assert.match((await call('/overview', { token: a.token, body: { text: '[2026-01-01] Hello', about: 'Dana\n#work' } })).summary, /Hello/);
  assert.match(env.asked.at(-1).messages[0].content, /chosen by: Dana #work$/);
});
await check('the speech model gets the names, most used first, only of this account', async () => {
  const c = await call('/dev-login', { body: { sub: 'c' } }), hear = async () => { await call('/transcribe', { token: c.token, body: new Uint8Array(99), raw: true }); return env.asked.at(-1).initial_prompt; };
  assert.equal(await hear(), undefined);
  const person = (id, last, name, more) => ({ id, kind: 'person', data: { name }, last, ...more });
  await call('/docs', { token: b.token, body: { docs: [person('x1', 1, 'Stranger')] } });
  await call('/docs', { token: c.token, body: { docs: [person('p1', 1, 'Noa'), person('p2', 2, 'Yiftach'), person('p3', 3, 'Gone', { gone: true }), { id: 'q1', kind: 'memo', data: { text: 'x', people: ['p1'] }, last: 1 }] } });
  assert.equal(await hear(), 'Noa, Yiftach.');
  await call('/docs', { token: c.token, body: { docs: Array.from({ length: 100 }, (_, i) => person('r' + i, 9, 'Somebody ' + i)) } });
  const hint = await hear();
  assert(hint.startsWith('Noa, ') && hint.length <= 402);
});
await check('a daily limit', async () => { for (let i = 0; i < 400; i++) await call('/summarize', { token: b.token, body: { text: 'x' } }); assert.equal((await call('/summarize', { token: b.token, body: { text: 'x' } })).status, 429); });
await check('signing out', async () => { await call('/logout', { token: a.token, body: {} }); assert.equal((await call('/docs', { token: a.token })).status, 401); });
console.log(`${n} checks passed`);

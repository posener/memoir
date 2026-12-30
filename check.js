// `node check.js`: checks the small functions, and the server from sign-in to summaries, with a database in memory.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { byDay, matches, cleanTag, allTags, renameTag, monthDays, newer, clock, langOf, dirOf, hasWords, sayable, gather } from './lib.js';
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
  assert(hasWords('Lunch at the Café', ' cafe LUN ') && hasWords('שָׁלוֹם לכולם', 'שלום') && hasWords('anything', '') && !hasWords('Lunch', 'lunch dinner'));
  assert(dirOf('פגישה עם Dana') === 'rtl' && dirOf('Met דנה at noon') === 'ltr' && dirOf('') === 'ltr');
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
// ---------- Claude ----------
const BACK = 'https://claude.ai/api/mcp/auth_callback', verifier = 'v'.repeat(50);
const challenge = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))).toString('base64url');
const web = (path, init) => worker.fetch(new Request('https://x' + path, init), env);
const trade = async f => { const r = await web('/token', { method: 'POST', body: new URLSearchParams(f) }); return { status: r.status, ...(await r.json()) }; };
const allow = async token => new URL((await call('/connect', { token, body: { redirect: BACK, state: 's1', challenge } })).to);
const rpc = (token, method, params, more = {}) => web('/mcp', { method: 'POST', headers: { ...(token ? { authorization: 'Bearer ' + token } : {}), 'content-type': 'application/json', ...more }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
const connect = async sub => { const app = await call('/dev-login', { body: { sub } }); return { app: app.token, ...(await trade({ grant_type: 'authorization_code', code: (await allow(app.token)).searchParams.get('code'), code_verifier: verifier, redirect_uri: BACK, client_id: 'claude' })) }; };
const toolOf = token => async (name, args = {}) => { const { result } = await (await rpc(token, 'tools/call', { name, arguments: args })).json(); return result.isError ? { error: result.content[0].text } : JSON.parse(result.content[0].text); };

await check('Claude finds the way in', async () => {
  const r = await rpc(null, 'initialize', {});
  assert.equal(r.status, 401);
  const at = /resource_metadata="https:\/\/x([^"]+)"/.exec(r.headers.get('www-authenticate'))[1], res = await (await web(at)).json();
  assert.equal(res.resource, 'https://x/mcp');
  const as = await (await web('/.well-known/oauth-authorization-server')).json();
  assert.equal(as.issuer, res.authorization_servers[0]);
  const reg = await web('/register', { method: 'POST', body: JSON.stringify({ redirect_uris: [BACK] }) }), { client_id } = await reg.json();
  assert.equal(reg.status, 201);
  for (const id of [client_id, 'https://claude.ai/oauth/some-metadata']) {
    const go = await web('/authorize?' + new URLSearchParams({ client_id: id, response_type: 'code', redirect_uri: BACK, code_challenge: challenge, code_challenge_method: 'S256', state: 'a&b', resource: 'https://x/mcp' }));
    assert.equal(go.status, 302);
    const to = new URL(go.headers.get('location')); assert.equal(to.pathname, '/connect.html');
    assert.deepEqual(Object.fromEntries(new URLSearchParams(to.hash.slice(1))), { redirect: BACK, state: 'a&b', challenge });
  }
});
await check('nobody but Claude gets a code', async () => {
  const c = await call('/dev-login', { body: { sub: 'cl' } });
  for (const redirect of ['https://evil.example/', BACK + '/x', 'http://localhost:1/callback', undefined]) {
    assert.equal((await call('/connect', { token: c.token, body: { redirect, state: '', challenge } })).status, 400);
    assert.equal((await web('/authorize?' + new URLSearchParams({ client_id: 'claude', response_type: 'code', redirect_uri: redirect, code_challenge: challenge, code_challenge_method: 'S256' }))).status, 400);
    assert.equal((await web('/register', { method: 'POST', body: JSON.stringify({ redirect_uris: [redirect] }) })).status, 400);
  }
  assert.equal((await call('/connect', { body: { redirect: BACK, state: '', challenge } })).status, 401);
  assert.equal(new URL((await call('/connect', { body: { redirect: BACK, state: 'z', challenge, deny: true } })).to).search, '?error=access_denied&state=z&iss=https%3A%2F%2Fx');
});
await check('codes work once, tokens turn, and the two kinds of sign-in stay apart', async () => {
  const c = await call('/dev-login', { body: { sub: 'cl' } }), to = await allow(c.token), code = to.searchParams.get('code'), f = { grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: BACK };
  assert.equal(to.origin + to.pathname, BACK); assert.equal(to.searchParams.get('state'), 's1'); assert.equal(to.searchParams.get('iss'), 'https://x');
  const wrong = (await allow(c.token)).searchParams.get('code');
  assert.equal((await trade({ ...f, code: wrong, code_verifier: 'w'.repeat(50) })).error, 'invalid_grant');
  assert.equal((await trade({ ...f, code: wrong })).error, 'invalid_grant');
  const one = await trade(f);
  assert.equal(one.token_type, 'Bearer'); assert.equal((await trade(f)).error, 'invalid_grant');
  assert.equal((await rpc(one.access_token, 'ping')).status, 200);
  assert.equal((await call('/docs', { token: one.access_token })).status, 401);
  assert.equal((await rpc(c.token, 'ping')).status, 401);
  assert.equal((await rpc(one.access_token, 'ping', {}, { origin: 'https://evil.example' })).status, 403);
  const two = await trade({ grant_type: 'refresh_token', refresh_token: one.refresh_token });
  assert.equal((await rpc(one.access_token, 'ping')).status, 401); assert.equal((await rpc(two.access_token, 'ping')).status, 200);
  const three = await trade({ grant_type: 'refresh_token', refresh_token: one.refresh_token }); // the answer was lost: still fine for a minute
  assert.equal((await rpc(three.access_token, 'ping')).status, 200);
  await env.DB.prepare('UPDATE claude_links SET turned = 0').run();
  assert.equal((await trade({ grant_type: 'refresh_token', refresh_token: two.refresh_token })).error, 'invalid_grant'); // a copy used late ends the connection
  assert.equal((await rpc(three.access_token, 'ping')).status, 401);
  const four = await connect('cl');
  assert.equal((await call('/connection', { token: c.token })).connected, true);
  await env.DB.prepare('UPDATE claude_links SET until = 0').run();
  assert.equal((await rpc(four.access_token, 'ping')).status, 401);
  const five = await trade({ grant_type: 'refresh_token', refresh_token: four.refresh_token });
  await call('/disconnect', { token: c.token, body: {} });
  assert.equal((await rpc(five.access_token, 'ping')).status, 401);
  assert.equal((await trade({ grant_type: 'refresh_token', refresh_token: five.refresh_token })).error, 'invalid_grant');
});
await check('the protocol', async () => {
  const { access_token: t } = await connect('proto');
  const init = (await (await rpc(t, 'initialize', { protocolVersion: '2025-06-18' })).json()).result;
  assert.equal(init.protocolVersion, '2025-06-18'); assert(init.capabilities.tools);
  assert.equal((await (await rpc(t, 'initialize', { protocolVersion: '2099-01-01' })).json()).result.protocolVersion, '2025-11-25');
  assert.equal((await rpc(t, 'server/discover', {}, { 'mcp-protocol-version': '2026-07-28' })).status, 400);
  assert.equal((await web('/mcp', { method: 'POST', headers: { authorization: 'Bearer ' + t }, body: '{"jsonrpc":"2.0","method":"notifications/initialized"}' })).status, 202);
  assert.equal((await web('/mcp', { headers: { authorization: 'Bearer ' + t } })).status, 405);
  const { tools } = (await (await rpc(t, 'tools/list')).json()).result;
  for (const x of tools) { assert(x.description && x.inputSchema.type === 'object' && x.annotations.title); assert.equal(typeof x.annotations.readOnlyHint, 'boolean'); }
  assert.equal((await (await rpc(t, 'nope')).json()).error.code, -32601);
  assert.equal((await (await rpc(t, 'tools/call', { name: 'constructor' })).json()).error.code, -32602);
});
await check('Claude adds, finds, reads and edits memos, and the app gets them', async () => {
  const c = await connect('m'), use = toolOf(c.access_token), app = () => call('/docs', { token: c.app });
  const add = await use('add_memos', { memos: [{ date: '2026-12-01', time: '09:30', transcript: 'Lunch with Dana at the harbour', summary: 'Lunch with Dana.', people: ['Dana', 'dana'], tags: ['#Food'] }, { date: '2026-12-05', transcript: 'נפגשתי עם נועה', summary: 'פגישה עם נועה', people: ['נועה'], tags: ['food'] }] });
  assert.deepEqual(add.new_people, ['Dana', 'נועה']); assert.deepEqual(add.added[1].tags, ['food']);
  const docs = (await app()).docs, seqs = await env.DB.prepare('SELECT DISTINCT seq FROM docs WHERE sub = ?').bind('dev:m').all();
  assert.equal(docs.length, 4); assert.equal(seqs.results.length, 4);
  const saved = docs.find(d => d.data.date === '2026-12-01');
  assert.deepEqual({ ...saved.data, made: 0, people: 0 }, { text: 'Lunch with Dana at the harbour', summary: 'Lunch with Dana.', date: '2026-12-01', time: '09:30', people: 0, tags: ['Food'], made: 0 });
  assert.equal((await use('search_memos')).memos[0].date, '2026-12-05');
  for (const f of [{ words: 'HARBOUR lunch' }, { person: 'dana', tag: 'FOOD' }, { to: '2026-12-01' }]) assert.deepEqual((await use('search_memos', f)).memos.map(m => m.id), [saved.id]);
  assert.equal((await use('search_memos', { words: 'נועה' })).found, 1);
  const page = await use('search_memos', { limit: 1 }); assert.equal(page.next_offset, 1); assert.equal((await use('search_memos', { offset: 1 })).memos.length, 1);
  assert.match((await use('read_memos', { ids: [saved.id] })).memos[0].transcript, /harbour/);
  assert.equal((await use('edit_memos', { edits: [{ ids: [saved.id], replace: [{ find: 'Dana', with: 'Danah' }], add_tags: ['trip'], remove_tags: ['food'], time: '' }] })).changed, 1);
  const now = (await app()).docs.find(d => d.id === saved.id);
  assert.equal(now.data.text, 'Lunch with Danah at the harbour'); assert.deepEqual([now.data.tags, now.data.time, now.data.made], [['trip'], '', saved.data.made]); assert(now.last > saved.last); assert(!now.data.stale);
  await use('edit_memos', { edits: [{ ids: [saved.id], transcript: 'Dinner' }] });
  assert.equal((await app()).docs.find(d => d.id === saved.id).data.stale, true);
  const other = toolOf((await connect('stranger')).access_token);
  assert.equal((await other('search_memos')).found, 0); assert.match((await other('read_memos', { ids: [saved.id] })).error, /no memo/);
});
await check('Claude is stopped before it deletes or changes a lot', async () => {
  const c = await connect('many'), use = toolOf(c.access_token), live = async () => (await use('search_memos', { limit: 200 })).memos;
  await use('add_memos', { memos: Array.from({ length: 8 }, (_, i) => ({ date: '2026-11-0' + (i + 1), transcript: 'x' + i, summary: 's' + i, people: ['Noa'], tags: i ? ['a'] : ['b'] })) });
  const ids = (await live()).map(m => m.id), edits = [{ ids, add_tags: ['z'], add_people: ['New'] }], first = await use('edit_memos', { edits });
  assert.equal(first.done, false); assert((await live()).every(m => !m.tags.includes('z'))); assert.equal((await use('list_people_and_tags')).people.length, 1);
  assert.equal((await use('edit_memos', { edits: [{ ids, add_tags: ['y'] }], confirm: first.confirm })).done, false);
  assert.equal((await use('edit_memos', { edits, confirm: first.confirm })).changed, 8); assert((await live()).every(m => m.tags.includes('z') && m.people.includes('New')));
  const del = await use('delete_memos', { ids: ids.slice(0, 1) });
  assert.equal((await live()).length, 8);
  await use('edit_memos', { edits: [{ ids: ids.slice(0, 1), summary: 'other' }] });
  const again = await use('delete_memos', { ids: ids.slice(0, 1), confirm: del.confirm }); // it changed since the preview
  assert.equal(again.done, false);
  assert.equal((await use('delete_memos', { ids: ids.slice(0, 1), confirm: again.confirm })).deleted, 1);
  const gone = (await call('/docs', { token: c.app })).docs.find(d => d.id === ids[0]); assert.deepEqual([gone.gone, gone.data], [true, {}]);
  const join = await use('rename_tag', { tag: 'b', new_tag: 'A' }); assert.match(join.preview, /joined/);
  assert.equal((await use('rename_tag', { tag: 'b', new_tag: 'A', confirm: join.confirm })).changed, 1);
  assert.deepEqual((await use('list_people_and_tags')).tags.map(t => t.tag).sort(), ['a', 'z']);
  assert.match((await use('rename_person', { name: 'noa', new_name: 'NEW' })).error, /same name/);
  await use('rename_person', { name: 'noa', new_name: 'Noah' });
  const off = await use('remove_person', { name: 'Noah' }); await use('remove_person', { name: 'Noah', confirm: off.confirm });
  assert.deepEqual((await live())[0].people, ['New']);
});
await check('a change made on a device meanwhile is not overwritten', async () => {
  const c = await connect('race'), use = toolOf(c.access_token), { added } = await use('add_memos', { memos: [{ date: '2026-01-01', transcript: 't', summary: 's' }] }), batch = env.DB.batch;
  env.DB.batch = async list => { env.DB.batch = batch; await call('/docs', { token: c.app, body: { docs: [{ id: added[0].id, kind: 'memo', data: { text: 'from the phone', date: '2026-01-01' }, last: Date.now() + 9e6 }] } }); return batch(list); };
  const got = await use('edit_memos', { edits: [{ ids: [added[0].id], summary: 'from Claude' }] });
  assert.deepEqual([got.changed, got.not_done], [0, [added[0].id]]);
  assert.equal((await use('read_memos', { ids: [added[0].id] })).memos[0].transcript, 'from the phone');
});
await check('what Claude gets wrong is told, and changes nothing', async () => {
  const use = toolOf((await connect('bad')).access_token), memo = { date: '2026-01-01', transcript: 't', summary: 's' };
  for (const bad of [{ date: '2026-02-30' }, { date: undefined }, { time: '25:00' }, { transcript: ' ' }, { transcript: 5 }, { people: 'Dana' }, { tags: [1] }]) assert((await use('add_memos', { memos: [{ ...memo, ...bad }] })).error, JSON.stringify(bad));
  for (const [t, args] of [['add_memos', {}], ['add_memos', { memos: [null] }], ['edit_memos', { edits: [{}] }], ['delete_memos', { ids: ['x'] }], ['search_memos', { person: 'Nobody' }], ['rename_tag', { tag: 'no', new_tag: 'x' }]]) assert.doesNotMatch((await use(t, args)).error, /failed/, t);
  assert.equal((await use('search_memos')).found, 0);
});
await check('the installed app has an identity of its own on the shared address', async () => {
  // A browser reads the id from the root of the address, not from the app's folder.
  const m = JSON.parse(readFileSync(new URL('./manifest.webmanifest', import.meta.url))), page = 'https://posener.github.io/memoir/';
  assert.equal(new URL(m.id, new URL(m.start_url, page).origin).href, page);
});
console.log(`${n} checks passed`);

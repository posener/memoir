// The account, and the memos and people. They live on the server; this device keeps a copy, so the app opens at
// once and can be read offline. A change is kept here first, marked dirty, and sent when the server answers.
import { newer } from './lib.js';

// The address is shared with other apps of posener.github.io, so every key carries the app's name.
export const local = (k, v) => {
  k = 'memoir.' + k;
  if (v === undefined) try { return JSON.parse(localStorage.getItem(k)); } catch { return null; }
  if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v));
};
export const SERVER = local('server') || 'https://memoir.chess-e72.workers.dev'; // a test server can stand in
const GOOGLE = '508692825189-agj1p786slssl0lpu2e2no40kfmji92f.apps.googleusercontent.com'; // public, like on every page with a Google button

// ---------- this device's database ----------
const opened = new Promise((ok, no) => {
  const r = indexedDB.open('memoir', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('docs', { keyPath: 'id' }); r.result.createObjectStore('meta'); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function tx(store, mode, f) {
  const t = (await opened).transaction(store, mode), r = f(t.objectStore(store));
  return new Promise((ok, no) => { t.oncomplete = () => ok(r?.result); t.onabort = t.onerror = () => no(t.error); });
}
export const meta = {
  get: k => tx('meta', 'readonly', s => s.get(k)),
  set: (k, v) => tx('meta', 'readwrite', s => (v == null ? s.delete(k) : s.put(v, k))),
};

// ---------- the account ----------
export let account = local('account');
export const docs = new Map(); // id -> {id, kind, data, last, gone, dirty}
let changed = () => {}, trouble = () => {};
export const on = h => { changed = h.changed; trouble = h.trouble; };

// Signing in is a trip to Google's page and back. Google returns its signed token in the address's #fragment,
// which never reaches a web server. The trip's state must come back unchanged, and its one-time nonce is sealed
// inside the token. Only a fragment that carries `state` is an answer from Google; the rest are the app's pages.
// back: a page of the app to open afterwards instead of the feed, for connect.html.
function toGoogle(ask, keep) {
  const code = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  const t = { state: code(), nonce: code(), ...keep };
  local('trip', t);
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: GOOGLE, redirect_uri: new URL('./', location.href).href, nonce: t.nonce, state: t.state, ...ask });
}
export function goSignIn(back) {
  location.href = toGoogle({ response_type: 'id_token', scope: 'openid profile', prompt: 'select_account' }, { back });
}
// The same trip, asking to read the contacts. Google asks the person only the first time; a quiet trip never shows
// anything, and comes back with an error if Google would have to ask. then: the person to choose a contact for afterwards.
const READ = 'https://www.googleapis.com/auth/contacts.readonly';
export function goContacts({ quiet, then } = {}) {
  const who = local('google')?.sub;
  location.replace(toGoogle({ response_type: 'token id_token', scope: 'openid ' + READ, ...(who ? { login_hint: who } : {}), ...(quiet ? { prompt: 'none' } : who ? {} : { prompt: 'select_account' }) }, { contacts: true, quiet, then }));
}
// What came back from that trip. The key to the contacts lasts an hour and is never stored, here or on the server.
function gotKey(back, trip) {
  const out = { contacts: true, then: trip.then };
  const no = wrong => ({ ...out, wrong });
  if (trip.quiet && back.has('error')) return no('Google wants you to confirm this again. Press "Check now".');
  if (back.get('error') === 'access_denied') return no('Google Contacts was not connected.');
  if (!back.get('access_token') || !back.get('id_token')) return no('Connecting to Google Contacts did not finish. Try again.');
  if (!(back.get('scope') || '').split(' ').includes(READ)) return no('Memoir was not allowed to see your contacts. Try again, and tick the box about contacts on Google\'s page.');
  let id;
  try { id = JSON.parse(atob(back.get('id_token').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch { /* checked below */ }
  if (!id || id.nonce !== trip.nonce) return no('Connecting to Google Contacts did not finish. Try again.');
  const was = local('google')?.sub;
  if (was && was !== id.sub) return no('That is not the Google account whose contacts are connected. Disconnect first to use another one.');
  return { ...out, key: back.get('access_token'), sub: id.sub };
}
// All the contacts saved in the Google account: [{id, old, name, photo}]. old: IDs the contact had before.
export async function readContacts(key) {
  const all = [];
  let page = '';
  do {
    const res = await fetch('https://people.googleapis.com/v1/people/me/connections?' + new URLSearchParams({ personFields: 'names,photos,metadata', pageSize: 1000, ...(page ? { pageToken: page } : {}) }), { headers: { authorization: 'Bearer ' + key } });
    if (!res.ok) throw new Error('Google did not give the contacts. Try again later.');
    const got = await res.json(), id = n => n.replace('people/', '');
    for (const c of got.connections || []) {
      const name = (c.names?.find(n => n.metadata?.primary) || c.names?.[0])?.displayName;
      if (name) all.push({ id: id(c.resourceName), old: (c.metadata?.previousResourceNames || []).map(id), name, photo: c.photos?.find(p => !p.default)?.url || '' });
    }
    page = got.nextPageToken || '';
  } while (page);
  return all;
}
export async function arrive() {
  const back = new URLSearchParams(location.hash.slice(1)), trip = local('trip');
  if (!back.has('state') || !(back.has('id_token') || back.has('error'))) return;
  history.replaceState(null, '', location.pathname + location.search);
  local('trip', null);
  if (trip?.contacts && back.get('state') === trip.state) return gotKey(back, trip);
  if (back.get('error') === 'access_denied') throw new Error('Signing in was cancelled.');
  if (!trip || back.get('state') !== trip.state || !back.get('id_token')) throw new Error('Signing in did not finish. Try again.');
  await enter(await call('/login', { credential: back.get('id_token'), nonce: trip.nonce }));
  if (trip.back) { location.replace(trip.back); await new Promise(() => {}); }
}
export async function enter({ token, name, user }) {
  // Memos of another account that used this device are not shown to this one, nor sent to it.
  if (user !== local('user')) await wipe();
  local('user', user);
  account = { token, name };
  local('account', account);
}
async function wipe() {
  docs.clear();
  local('seq', null);
  local('user', null);
  local('claude', null);
  local('google', null);
  local('lock', null);
  await tx('docs', 'readwrite', s => s.clear());
  await meta.set('draft', null);
  await meta.set('book', null);
}
export const unsent = () => [...docs.values()].filter(d => d.dirty).length;
export async function signOut() {
  const token = account?.token;
  account = null;
  local('account', null);
  await wipe();
  if (token) fetch(SERVER + '/logout', { method: 'POST', headers: { authorization: 'Bearer ' + token } }).catch(() => {});
}

async function call(path, body) {
  const raw = body instanceof Blob;
  let res;
  try {
    res = await fetch(SERVER + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'content-type': raw ? 'application/octet-stream' : 'application/json', ...(account ? { authorization: 'Bearer ' + account.token } : {}) },
      body: raw ? body : body && JSON.stringify(body),
    });
  } catch { throw Object.assign(new Error('You seem to be offline.'), { offline: true }); }
  const out = await res.json().catch(() => ({}));
  if (res.status === 401 && account) {
    // What this device holds stays, for when the same person signs in again.
    account = null;
    local('account', null);
    changed('account');
  }
  if (!res.ok) throw Object.assign(new Error(out.error || 'The server failed.'), { status: res.status });
  return out;
}
export const transcribe = async blob => (await call('/transcribe', blob)).text;
export const summarize = async text => (await call('/summarize', { text })).summary;
export const overview = async (text, about) => (await call('/overview', { text, about })).summary; // of many memos
// Letting Claude in, for connect.js and the menu. Whether it is connected is kept here too, so the menu knows at once.
const keepLinked = on => { local('claude', on || null); return on; };
export const claude = {
  allow: ask => call('/connect', ask),
  linked: async () => keepLinked((await call('/connection')).connected),
  disconnect: async () => { await call('/disconnect', {}); keepLinked(false); },
};

// ---------- memos and people ----------
export const load = async () => { for (const d of await tx('docs', 'readonly', s => s.getAll())) docs.set(d.id, d); };
export const live = kind => [...docs.values()].filter(d => d.kind === kind && !d.gone);
export const newId = () => crypto.randomUUID();

export async function put(kind, id, data, gone = false) {
  // Always newer than the copy it replaces, even when this device's clock is behind.
  const last = Math.max(Date.now(), (docs.get(id)?.last || 0) + 1);
  const doc = { id, kind, data: gone ? {} : data, last, gone, dirty: true }, was = docs.get(id);
  // In memory first, so that a sync running meanwhile sees that its copy is no longer the latest.
  docs.set(id, doc);
  try { await tx('docs', 'readwrite', s => s.put(doc)); } catch (e) { if (docs.get(id) === doc) { if (was) docs.set(id, was); else docs.delete(id); } throw e; }
  changed('docs');
  sync();
  return doc;
}

let running = null, again = false;
export async function sync() {
  if (!account) return;
  if (running) { again = true; return running; }
  const { token } = account, mine = () => { if (account?.token !== token) throw new Error('Signed out.'); };
  running = (async () => {
    try {
      const out = [...docs.values()].filter(d => d.dirty);
      for (let i = 0; i < out.length; i += 20) {
        const some = out.slice(i, i + 20);
        await call('/docs', { docs: some.map(({ dirty, ...d }) => d) });
        mine();
        // A record changed again meanwhile stays marked.
        const now = some.filter(d => docs.get(d.id) === d), sent = now.map(d => ({ ...d, dirty: false }));
        await tx('docs', 'readwrite', s => { for (const d of sent) s.put(d); });
        sent.forEach((d, i) => { if (docs.get(d.id) === now[i]) docs.set(d.id, d); });
      }
      let news = false;
      for (let more = true; more;) {
        const got = await call('/docs?since=' + (local('seq') || 0));
        mine();
        const take = got.docs.filter(d => newer(docs.get(d.id), d));
        await tx('docs', 'readwrite', s => { for (const d of take) s.put(d); });
        for (const d of take) { if (!newer(docs.get(d.id), d)) continue; if (docs.get(d.id)?.last !== d.last) news = true; docs.set(d.id, d); }
        local('seq', got.seq);
        more = got.more;
      }
      if (news) changed('docs');
      trouble('');
    } catch (e) {
      if (account?.token === token) trouble(e.offline ? (unsent() ? 'Offline. Your changes are kept here and will be saved when you are back online.' : 'Offline. Showing the memos kept on this device.') : e.status ? `Saving to your account failed: ${e.message}` : 'This device could not keep your memos.');
    }
  })();
  await running;
  running = null;
  if (again) { again = false; return sync(); }
}

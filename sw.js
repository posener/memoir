// Lets the app open offline. The page and its files come from the network when it answers
// within 3 seconds, so changes show at once; otherwise from the copy kept here. Fonts come
// from the copy once they have been fetched.
const KEEP = 'memoir-v1';
const FILES = ['./', 'app.js', 'store.js', 'recorder.js', 'speaker.js', 'lib.js', 'lock.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(KEEP).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('memoir-') && k !== KEEP).map(k => caches.delete(k)))).then(() => self.clients.claim())));

// One page, so one copy is kept, without what follows the ?.
const name = r => (r.mode === 'navigate' ? r.url.split('?')[0] : r);
const keep = (r, res) => { if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(KEEP).then(c => c.put(name(r), copy)); } return res; };
const kept = r => caches.match(name(r), { ignoreSearch: r.mode !== 'navigate' }).then(m => m || (r.mode === 'navigate' ? caches.match('./') : undefined));

// Always asks the server (a quick check when nothing changed). When the answer is late and turns out to be newer than
// the copy that was used meanwhile, the page is told, so that it can load again.
const tag = res => res.headers.get('etag');
function fresh(e, r) {
  let used;
  const net = fetch(r.url, { cache: 'no-cache' }).then(res => {
    if (used && res.ok && tag(res) !== tag(used)) self.clients.matchAll().then(all => { for (const c of all) c.postMessage('newer'); });
    return keep(r, res);
  });
  e.waitUntil(net.catch(() => {}));
  const slow = new Promise(ok => setTimeout(ok, 3000)).then(() => kept(r)).then(m => (used = m) || net);
  return Promise.race([net, slow]).catch(() => kept(r).then(m => m || Response.error()));
}

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
  if (u.origin === location.origin) e.respondWith(fresh(e, r));
  else if (/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => keep(r, res))));
});

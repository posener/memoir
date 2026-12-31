// The screen lock. When it is switched on, Memoir is covered until the device has checked the person's fingerprint, face
// or screen lock, as it does for passkeys (WebAuthn). It hides the memos from someone who holds the open device. It does
// not encrypt them, and the server is not part of it. Both pages that show or give away memos load this file.
import { local, account } from './store.js';

const AWAY = 60e3; // how long Memoir can be out of sight, or another window in use, before it locks
const on = () => !!local('lock') && !!account;
const random = n => crypto.getRandomValues(new Uint8Array(n));
const text = b => btoa(String.fromCharCode(...new Uint8Array(b))), bytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));

// Kept for this tab only: when it was last in use, so that loading the page again right away does not ask again.
const seen = v => { try { if (v === undefined) return +sessionStorage.getItem('memoir.seen'); if (v) sessionStorage.setItem('memoir.seen', v); else sessionStorage.removeItem('memoir.seen'); } catch { /* it asks more often */ } };
const recent = t => t > 0 && Date.now() - t >= 0 && Date.now() - t < AWAY;

export const canLock = async () => { try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; } };
export const lockOn = () => !!local('lock');

let asking = null, ended = 0; // the check that is on the screen, and when the last one ended; a new one replaces it
async function check() {
  asking?.abort();
  const mine = asking = new AbortController();
  let got;
  try {
    got = await navigator.credentials.get({ signal: mine.signal, publicKey: { challenge: random(32), timeout: 120e3, userVerification: 'required', allowCredentials: [{ type: 'public-key', id: bytes(local('lock')), transports: ['internal'] }] } });
  } finally { if (asking === mine) { asking = null; ended = Date.now(); } }
  // The third bit says that the device checked who it is, not only that someone touched it.
  if (!got || !(new Uint8Array(got.response.authenticatorData)[32] & 4)) throw new Error('Not checked.');
}
// Both answer whether it was done.
export async function turnOn() {
  try {
    const got = await navigator.credentials.create({ publicKey: {
      challenge: random(32), timeout: 120e3, rp: { name: 'Memoir' }, user: { id: random(16), name: 'Memoir', displayName: 'Memoir screen lock' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'discouraged', userVerification: 'required' },
    } });
    if (!got) return false;
    local('lock', text(got.rawId));
    open = true;
    left = 0;
    if (away()) leave();
    return true;
  } catch { return false; }
}
export async function turnOff() {
  try { await check(); } catch { return false; }
  local('lock', null);
  return true;
}

// ---------- the cover ----------
const style = document.createElement('style');
style.textContent = `html.locked body>:not(#lock){visibility:hidden!important}
#lock{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:24px;border:0;border-radius:0;background:var(--bg);color:var(--ink)}
#lock[open]{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;text-align:center}
#lock::backdrop{background:var(--bg)}
#lock svg{width:56px;height:56px;fill:none;stroke:var(--deep);stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
#lock h2{font-size:26px;line-height:1.25;margin:0}
#lock p{margin:0;max-width:340px;color:var(--soft);font-size:15px}
#lock button{min-height:50px;padding:10px 34px;border:0;border-radius:12px;background:var(--deep);color:var(--on);font:inherit;font-weight:600;cursor:pointer}
#lock summary{cursor:pointer;color:var(--soft);font-size:15px;min-height:44px;align-content:center}`;
const cover = document.createElement('dialog');
cover.id = 'lock';
cover.setAttribute('aria-label', 'Memoir is locked');
cover.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9.500" rx="2.500"/><path d="M8 11V8a4 4 0 0 1 8 0v3M12 15v2"/></svg>
<h2>Memoir is locked</h2><button type="button">Unlock</button><p role="status"></p>
<details><summary>Can't unlock?</summary><p>In your browser's settings, clear the data of the site ${location.hostname}, and sign in with Google again. Saved memos come back from your account. This also clears the other apps of that site on this device.</p></details>`;
document.head.append(style);
document.body.append(cover);
const say = t => { cover.querySelector('[role=status]').textContent = t; };

let open = recent(seen());
export const locked = () => on() && !open;
async function unlock(byHand) {
  say('');
  const mine = check();
  try { await mine; } catch (e) {
    if (e.name !== 'AbortError' && byHand) say('It was not unlocked. Try again.');
    return;
  }
  open = true;
  if (away()) leave(); // the device's question can still have the focus
  document.documentElement.classList.remove('locked');
  cover.close();
  dispatchEvent(new Event('unlocked'));
}
cover.querySelector('button').onclick = () => unlock(true);
cover.addEventListener('cancel', e => e.preventDefault());
cover.addEventListener('close', () => { if (on() && !open) cover.showModal(); }); // the browser may close it all the same

// Covers the page if it has to be. ask: also show the device's own question, which the browser may refuse before a tap.
export function guard(ask = true) {
  if (!on() || open) return;
  seen(0);
  document.documentElement.classList.add('locked');
  // Shown last, so that it is above any other dialog.
  if (!cover.open) { say(''); cover.showModal(); }
  // The device's own question can take the page out of sight. When it comes back from a refusal, it does not ask again by itself.
  if (ask && !away() && !asking && Date.now() - ended > 1500) unlock(false);
}
// A dialog that opens meanwhile, such as after a trip to Google, would lie above the cover and block it.
new MutationObserver(all => { if (cover.open && all.some(m => m.target !== cover && m.target.localName === 'dialog' && m.target.open)) { cover.close(); cover.showModal(); } }).observe(document.body, { subtree: true, attributeFilter: ['open'] });
// Away: out of sight, or another window has the focus, as when working in another app beside it.
const away = () => document.hidden || !document.hasFocus();
let left = 0, late = 0; // since when it is away, or 0
const lockUp = () => { left = 0; if (on()) { open = false; guard(false); } };
function leave(since) {
  if (!open || left) return;
  left = since > 0 ? since : Date.now();
  seen(left);
  clearTimeout(late);
  late = setTimeout(lockUp, Math.max(0, left + AWAY - Date.now()));
}
function back() {
  clearTimeout(late);
  if (left && !recent(left)) open = false;
  left = 0;
  guard();
}
// In sight again but without the focus is still away.
const look = () => { if (!away()) back(); else { if (left && !recent(left)) lockUp(); leave(); } };
document.addEventListener('visibilitychange', look);
addEventListener('blur', () => { if (away()) leave(); }); // not when the focus only went into a frame of the page
addEventListener('focus', look);
addEventListener('pointerdown', () => { if (left) back(); }, true); // in use, whatever the browser says about the focus
addEventListener('pagehide', () => leave());
addEventListener('pageshow', e => { if (e.persisted) look(); });
guard();
if (open && on() && away()) leave(seen());

// connect.html: Claude's request to use the memos comes here in the address's #fragment, from the server's /authorize.
// Opened from the menu, it sends the person to Claude to connect it, or disconnects it.
import * as Store from './store.js';
import './lock.js'; // a locked Memoir cannot be connected either

const $ = id => document.getElementById(id), q = new URLSearchParams(location.hash.slice(1));
const ask = q.has('redirect') && { redirect: q.get('redirect'), state: q.get('state') || '', challenge: q.get('challenge') };
const note = t => { $('note').textContent = t; };
const doing = async f => {
  note('');
  for (const b of document.querySelectorAll('button')) b.disabled = true;
  try { await f(); } catch (e) { note(e.status === 401 ? 'You were signed out. Sign in again.' : e.message); show(); }
  for (const b of document.querySelectorAll('button')) b.disabled = false;
};
function show() {
  const view = !Store.account ? 'door' : ask ? 'allow' : 'about';
  for (const id of ['door', 'allow', 'about']) $(id).hidden = id !== view;
  $('name').textContent = Store.account?.name ? `Signed in to Memoir as ${Store.account.name}.` : '';
  return view;
}
// The server checks that the address to go back to is Claude's, and adds the code to it.
const answer = more => doing(async () => {
  const { to } = await Store.claude.allow({ ...ask, ...more });
  location.replace(to);
  await new Promise(() => {});
});

// Claude's own link to its form for adding a connector, filled in. The person still presses Add there.
const address = Store.SERVER + '/mcp';
$('go').href = 'https://claude.ai/customize/connectors?' + new URLSearchParams({ modal: 'add-custom-connector', connectorName: 'Memoir', connectorUrl: address });
$('address').textContent = address;
$('google').onclick = () => Store.goSignIn('connect.html' + location.hash);
$('copy').onclick = () => navigator.clipboard.writeText(address).then(() => { $('copy').textContent = 'Copied'; }, () => note('Copying did not work. Select the address instead.'));
const linked = on => { $('linked').hidden = !on; $('unlinked').hidden = on; };
$('cut').onclick = () => doing(async () => { await Store.claude.disconnect(); linked(false); });
if (ask) {
  try { $('host').textContent = new URL(ask.redirect).host; } catch { /* the server refuses it */ }
  $('yes').onclick = () => answer({});
  for (const b of document.querySelectorAll('.no')) { b.hidden = false; b.onclick = () => answer({ deny: true }); }
}
// Inside another site's frame, a click could be tricked out of the person.
if (window.top !== window) note('Open this page in its own tab.');
else if (show() === 'about') {
  const look = async () => linked(await Store.claude.linked());
  linked(!!Store.local('claude'));
  doing(look);
  // Coming back from Claude's tab.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Store.account) look().catch(() => {}); });
}

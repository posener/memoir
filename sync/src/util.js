// Small helpers the parts of the server share.
export const json = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', ...headers } });
export const fail = (message, status = 400) => Object.assign(new Error(message), { status });
export const bearer = req => (/^Bearer (\S+)$/i.exec(req.headers.get('authorization') || '') || [])[1];
export const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), c => c.charCodeAt(0));
export const text = s => new TextDecoder().decode(bytes(s));
export function base64(a) {
  if (a.toBase64) return a.toBase64();
  let s = '';
  for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768));
  return btoa(s);
}
export const b64url = a => btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const secret = () => b64url(crypto.getRandomValues(new Uint8Array(32)));
export const sha256 = async t => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
export const hash = async t => [...await sha256(t)].map(b => b.toString(16).padStart(2, '0')).join('');
export async function body(req) {
  const t = await req.text();
  if (t.length > 3e6) throw fail('Too big.', 413);
  try { return JSON.parse(t); } catch { throw fail('Bad request.'); }
}

// Shared sign-in and API helper for the home and play pages.
import * as identity from 'https://cdn.jsdelivr.net/npm/@netlify/identity@2.0.0/+esm';
export { identity };

export async function api(path, method = 'GET', body) {
  const r = await fetch('/api/' + path, {
    method, credentials: 'same-origin',
    headers: { 'content-type': 'application/json', 'x-tetrarch': '1' }, // the API rejects changes without this header
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || `Something went wrong (${r.status}).`), { status: r.status });
  return data;
}

// { user, player, unread, requests } when signed in, else null. player is null until a username is picked.
export async function currentAccount() {
  const user = await identity.getUser();
  if (!user) return null;
  try { return Object.assign({ user }, await api('me')); } catch { return { user, player: null }; }
}

export function squareAvatar(file) {
  return createImageBitmap(file).then(img => {
    const c = document.createElement('canvas'), s = Math.min(img.width, img.height);
    c.width = c.height = 80;
    c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 80, 80);
    return c.toDataURL('image/jpeg', 0.82);
  });
}

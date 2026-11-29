// Sign-in and the friends/chat "API" for the home and play pages, on Firebase Auth + Firestore.
// The pages call api('route', method, body) the same way they did with the old server; the routes run here.
// Who may read or write what is enforced by firestore.rules, not by this file.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, GoogleAuthProvider, signInWithPopup } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import { getFirestore, doc, getDoc, getDocs, collection, query, where, limit, writeBatch, addDoc, deleteDoc, setDoc, documentId } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';

const app = initializeApp({
  apiKey: 'AIzaSyD2pyhtXXffzoTWlMEL_1SywEc-autt9TY',
  authDomain: 'tetrarch-a4e72.firebaseapp.com',
  projectId: 'tetrarch-a4e72',
  storageBucket: 'tetrarch-a4e72.firebasestorage.app',
  messagingSenderId: '494435431567',
  appId: '1:494435431567:web:b16fc7d7ff9d6ee2916cfa',
});
const auth = getAuth(app), db = getFirestore(app);
const ready = auth.authStateReady();

const FRIENDLY = {
  'auth/invalid-credential': 'Wrong email or password.', 'auth/wrong-password': 'Wrong email or password.', 'auth/user-not-found': 'Wrong email or password.',
  'auth/email-already-in-use': 'That email already has an account. Log in instead.', 'auth/weak-password': 'Use at least 6 characters for the password.',
  'auth/invalid-email': 'That email address looks wrong.', 'auth/too-many-requests': 'Too many tries. Wait a minute and try again.',
  'auth/popup-closed-by-user': 'Sign-in window was closed.', 'auth/unauthorized-domain': 'This site is not on the Firebase authorized domains list yet.',
  'auth/operation-not-allowed': 'This sign-in method is turned off in Firebase.', 'permission-denied': 'Not allowed.',
};
const nice = fn => async (...a) => { try { return await fn(...a); } catch (e) { throw new Error(FRIENDLY[e.code] || e.message); } };

// Same shape the pages used with Netlify Identity.
export const identity = {
  login: nice((email, pass) => signInWithEmailAndPassword(auth, email, pass)),
  signup: nice(async (email, pass) => { await createUserWithEmailAndPassword(auth, email, pass); return { confirmedAt: true }; }),
  oauthLogin: nice(() => signInWithPopup(auth, new GoogleAuthProvider()).then(() => location.reload())),
  getSettings: async () => ({ external: { google: true } }),
  logout: () => signOut(auth),
  getUser: async () => { await ready; return auth.currentUser; },
  handleAuthCallback: async () => null,
};

const USERNAME = /^[a-z0-9_]{3,20}$/;
const pairId = (x, y) => (x < y ? x + '_' + y : y + '_' + x);
const fail = msg => { throw new Error(msg); };
const pub = d => ({ username: d.username, displayName: d.displayName, avatar: d.avatar || '' });
const rows = async q => (await getDocs(q)).docs;
async function playersByUid(uids) {
  const out = {};
  for (let i = 0; i < uids.length; i += 30) // Firestore "in" takes at most 30 values
    (await rows(query(collection(db, 'players'), where(documentId(), 'in', uids.slice(i, i + 30))))).forEach(d => { out[d.id] = d.data(); });
  return uids.filter(u => out[u]).map(u => ({ ...pub(out[u]), uid: u }));
}
async function uidOf(username) {
  const d = typeof username === 'string' && await getDoc(doc(db, 'usernames', username.toLowerCase()));
  return d && d.exists() ? d.data().uid : null;
}
const unreadQuery = me => query(collection(db, 'messages'), where('to', '==', me), where('read', '==', false));

async function route(path, method, body) {
  const user = await identity.getUser();
  if (!user) fail('Sign in first.');
  const me = user.uid, url = new URL(path, 'http://x/'), parts = url.pathname.split('/').filter(Boolean), r = method + ' ' + parts[0];
  const mine = await getDoc(doc(db, 'players', me));

  if (r === 'GET me') {
    if (!mine.exists()) return { player: null, email: user.email };
    const unread = (await getDocs(unreadQuery(me))).size, requests = (await getDocs(query(collection(db, 'requests'), where('to', '==', me)))).size;
    return { player: pub(mine.data()), email: user.email, unread, requests };
  }
  if (r === 'PUT me') {
    const username = String(body.username ?? mine.data()?.username ?? '').toLowerCase();
    const displayName = String(body.displayName ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 18);
    const avatar = typeof body.avatar === 'string' && body.avatar.length < 20000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(body.avatar) ? body.avatar : '';
    if (!USERNAME.test(username)) fail('Usernames are 3 to 20 characters: lowercase letters, digits and _.');
    if (!displayName) fail('Pick a display name.');
    const owner = await uidOf(username);
    if (owner && owner !== me) fail('That username is taken.');
    const b = writeBatch(db), old = mine.data()?.username;
    if (old && old !== username) b.delete(doc(db, 'usernames', old));
    b.set(doc(db, 'usernames', username), { uid: me });
    b.set(doc(db, 'players', me), { username, displayName, avatar });
    await b.commit().catch(() => fail('That username is taken.'));
    return { player: { username, displayName, avatar } };
  }
  if (!mine.exists()) fail('Create your profile first.');

  if (r === 'GET search') {
    const q = (url.searchParams.get('q') ?? '').toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (q.length < 2) return { players: [] };
    const found = (await rows(query(collection(db, 'usernames'), where(documentId(), '>=', q), where(documentId(), '<', q + ''), limit(11)))).map(d => d.data().uid).filter(u => u !== me);
    const blocked = new Set();
    for (const u of found) if ((await getDoc(doc(db, 'blocks', u + '_' + me))).exists() || (await getDoc(doc(db, 'blocks', me + '_' + u))).exists()) blocked.add(u);
    return { players: await playersByUid(found.filter(u => !blocked.has(u)).slice(0, 10)) };
  }
  if (r === 'GET friends') {
    const [fr, inc, out, bl, unread] = await Promise.all([
      rows(query(collection(db, 'friends'), where('members', 'array-contains', me))),
      rows(query(collection(db, 'requests'), where('to', '==', me))),
      rows(query(collection(db, 'requests'), where('from', '==', me))),
      rows(query(collection(db, 'blocks'), where('blocker', '==', me))),
      rows(unreadQuery(me)),
    ]);
    const counts = {}; unread.forEach(m => { counts[m.data().from] = (counts[m.data().from] || 0) + 1; });
    const byName = (a, b) => a.username.localeCompare(b.username);
    return {
      friends: (await playersByUid(fr.map(d => d.data().members.find(u => u !== me)))).map(p => ({ ...p, unread: counts[p.uid] || 0 })).sort(byName),
      incoming: await playersByUid(inc.map(d => d.data().from)),
      outgoing: await playersByUid(out.map(d => d.data().to)),
      blocked: (await playersByUid(bl.map(d => d.data().blocked))).sort(byName),
    };
  }

  if (r === 'GET conversations') {
    // shortcut: reads every message you are in; fine for small groups, add a per-pair summary doc if chats get huge.
    const last = {}, unread = {};
    (await rows(query(collection(db, 'messages'), where('members', 'array-contains', me)))).forEach(d => {
      const m = d.data(), other = m.from === me ? m.to : m.from;
      if (!last[other] || m.at > last[other].at) last[other] = m;
      if (m.to === me && !m.read) unread[other] = (unread[other] || 0) + 1;
    });
    const people = await playersByUid(Object.keys(last));
    return { conversations: people.map(p => ({ ...p, body: last[p.uid].body, mine: last[p.uid].from === me, at: last[p.uid].at, unread: unread[p.uid] || 0 })).sort((a, b) => b.at - a.at) };
  }

  // Everything below acts on one other player, named by username.
  const other = await uidOf(parts[0] === 'requests' || parts[0] === 'blocks' ? body?.username ?? parts[1] : parts[1]);
  if (!other || other === me) fail('No player with that username.');
  const pid = pairId(me, other), friendRef = doc(db, 'friends', pid);

  if (r === 'POST requests' && !parts[2]) {
    if ((await getDoc(doc(db, 'blocks', other + '_' + me))).exists() || (await getDoc(doc(db, 'blocks', me + '_' + other))).exists()) fail('No player with that username.');
    if ((await getDoc(friendRef)).exists()) return { status: 'friends' };
    const theirs = doc(db, 'requests', other + '_' + me);
    if ((await getDoc(theirs)).exists()) { await setDoc(friendRef, { members: [me, other].sort() }); await deleteDoc(theirs); return { status: 'friends' }; }
    await setDoc(doc(db, 'requests', me + '_' + other), { from: me, to: other });
    return { status: 'requested' };
  }
  if (method === 'POST' && parts[0] === 'requests') {
    if (parts[2] === 'accept') {
      const theirs = doc(db, 'requests', other + '_' + me);
      if (!(await getDoc(theirs)).exists()) fail('That request is gone.');
      await setDoc(friendRef, { members: [me, other].sort() }); await deleteDoc(theirs);
      return { status: 'friends' };
    }
    await deleteDoc(doc(db, 'requests', parts[2] === 'cancel' ? me + '_' + other : other + '_' + me));
    return { status: 'none' };
  }
  if (r === 'DELETE friends') { await deleteDoc(friendRef); return { status: 'none' }; }
  if (r === 'POST blocks') {
    await setDoc(doc(db, 'blocks', me + '_' + other), { blocker: me, blocked: other });
    await Promise.all([deleteDoc(friendRef), deleteDoc(doc(db, 'requests', me + '_' + other)), deleteDoc(doc(db, 'requests', other + '_' + me))]);
    return { status: 'blocked' };
  }
  if (r === 'DELETE blocks') { await deleteDoc(doc(db, 'blocks', me + '_' + other)); return { status: 'none' }; }

  if (parts[0] === 'messages') {
    if (!(await getDoc(friendRef)).exists()) fail('You can only message friends.');
    if (method === 'GET') {
      const b = writeBatch(db); let n = 0;
      (await rows(unreadQuery(me))).forEach(d => { if (d.data().from === other) { b.update(d.ref, { read: true }); n++; } });
      if (n) await b.commit();
      const ms = (await rows(query(collection(db, 'messages'), where('members', 'array-contains', me), where('pair', '==', pid))))
        .map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.at - b.at).slice(-100);
      return { messages: ms.map(m => ({ id: m.id, mine: m.from === me, body: m.body, invite: m.invite, at: m.at, read: m.read })) };
    }
    const text = String(body?.body ?? '').trim().slice(0, 500);
    const invite = typeof body?.invite === 'string' && /^[A-Z0-9]{5}$/.test(body.invite) ? body.invite : null;
    if (!text) fail('Write a message first.');
    const m = await addDoc(collection(db, 'messages'), { from: me, to: other, members: [me, other].sort(), pair: pid, body: text, invite, at: Date.now(), read: false });
    return { id: m.id };
  }
  fail('Unknown request.');
}
export const api = (path, method = 'GET', body) => nice(route)(path, method, body);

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

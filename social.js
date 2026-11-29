// Bottom-left dock shared by every page: your profile, plus Friends / Messages / Settings pop-ups.
import { api, currentAccount } from './account.js?v=3';

const css = `
.dock{margin-top:auto;display:flex;flex-direction:column;gap:6px}
.dock .me-row{display:flex;align-items:center;gap:10px;padding:8px;border-radius:6px;font-weight:700;font-size:15px;text-decoration:none;color:var(--fg);min-width:0}
.dock .me-row span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dock .me-row:hover{background:#ffffff10}
.dock .me-row .sav{width:28px;height:28px}
.dock .icons{display:flex;gap:2px}
.dock .icons button{position:relative;width:38px;height:36px;border-radius:6px;display:grid;place-items:center;color:#a5a29b;font-size:17px;padding:0}
.dock .icons button:hover,.dock .icons button.on{background:#ffffff14;color:var(--fg)}
.dock .dot{position:absolute;top:1px;right:1px;min-width:17px;height:17px;border-radius:9px;background:#e0443a;color:#fff;font-size:11px;font-weight:800;display:grid;place-items:center;padding:0 4px;line-height:1}
.sav{width:36px;height:36px;border-radius:4px;background:var(--green);display:grid;place-items:center;font-weight:800;color:#1b1a18;flex:none;overflow:hidden}
.sav img{width:100%;height:100%;object-fit:cover}
.pop{position:fixed;left:170px;bottom:8px;width:min(370px,calc(100vw - 20px));height:min(560px,calc(100vh - 20px));background:#262421;border:1px solid #3d3a35;border-radius:8px;box-shadow:0 12px 40px #000a;display:flex;flex-direction:column;z-index:50;overflow:hidden}
.pop[hidden]{display:none}
.pop .ptabs{display:grid;grid-template-columns:1fr 1fr;border-bottom:1px solid #3d3a35}
.pop .ptabs button{padding:14px;font-weight:800;font-size:15px;color:var(--mute);border-bottom:3px solid transparent;display:flex;gap:6px;justify-content:center;align-items:center}
.pop .ptabs button.on{color:var(--fg);border-color:#d7d4cd}
.pop .pbody{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:4px}
.pop .pfoot{border-top:1px solid #3d3a35;padding:12px 14px;display:flex;gap:8px;align-items:center}
.pop .pfoot button,.pop .pfoot a{font-weight:700;display:flex;gap:8px;align-items:center;text-decoration:none;color:var(--fg)}
.pop .search{position:relative;margin-bottom:6px}
.pop .search > :first-child{position:absolute;left:11px;top:50%;transform:translateY(-50%);color:var(--mute)}
.pop .search input{font:inherit;color:var(--fg);background:#1c1b19;border:1px solid #3d3a35;border-radius:6px;padding:9px 10px 9px 34px;width:100%}
.pop .prow{display:flex;align-items:center;gap:10px;padding:7px 6px;border-radius:6px;min-width:0}
.pop .prow:hover{background:#ffffff0a}
.pop .prow .who{flex:1;min-width:0}.pop .prow b,.pop .prow small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pop .prow small{color:var(--mute);font-size:12.5px}.pop .prow time{color:var(--mute);font-size:12px;white-space:nowrap}
.pop .ib{width:34px;height:34px;border-radius:6px;background:#3a3834;display:grid;place-items:center;color:#d7d4cd;flex:none}
.pop .ib:hover{background:#4a4742}.pop .ib.go{background:#5a8a2a;color:#fff}.pop .ib.warn:hover{color:#ff8a80}
.pop h4{margin:10px 6px 2px;font-size:12px;color:var(--mute);text-transform:uppercase;letter-spacing:.06em}
.pop .empty{margin:auto;text-align:center;color:var(--mute);display:flex;flex-direction:column;align-items:center;gap:6px}
.pop .empty i{font-size:42px;color:#6e6a63}.pop .empty b{color:var(--fg);font-size:16px}
.pop .unread{width:8px;height:8px;border-radius:50%;background:#e0443a;flex:none}
.pop .chead{display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid #3d3a35;font-weight:800}
.pop .msg{max-width:80%;background:#33312d;border-radius:12px;padding:7px 11px;line-height:1.4;word-wrap:break-word}
.pop .msg.mine{align-self:flex-end;background:#3d5a26}.pop .msg small{display:block;color:var(--mute);font-size:11px;margin-top:2px}
.pop .msg a{display:inline-block;margin-top:6px;background:#5a8a2a;padding:4px 9px;border-radius:5px;font-weight:700;text-decoration:none;color:#fff}
.pop form{display:flex;gap:8px;padding:10px;border-top:1px solid #3d3a35}
.pop form input{font:inherit;color:var(--fg);background:#1c1b19;border:1px solid #3d3a35;border-radius:6px;padding:9px 10px;flex:1;min-width:0}
.pop .err{color:#ff8a80;padding:0 6px}
@media (max-width:980px){
  .dock{margin:0 0 0 8px;flex-direction:row;align-items:center}.dock .me-row span{display:none}
  .pop{left:10px;right:10px;width:auto;top:60px;bottom:10px;height:auto}
}`;
document.head.append(Object.assign(document.createElement('style'), { textContent: css }));

const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const k in attrs) k === 'text' ? e.textContent = attrs[k] : k.startsWith('on') ? e.addEventListener(k.slice(2), attrs[k]) : e.setAttribute(k, attrs[k]); kids.forEach(c => c != null && e.append(c)); return e; };
const icon = name => el('i', { class: 'fa-solid fa-' + name, 'aria-hidden': 'true' });
const av = p => { const d = el('div', { class: 'sav' }); if (p.avatar) d.append(el('img', { src: p.avatar, alt: '' })); else d.textContent = (p.displayName || p.username || '?')[0].toUpperCase(); return d; };
const ago = t => { const s = (Date.now() - t) / 1000; return s < 60 ? 'now' : s < 3600 ? Math.floor(s / 60) + ' min ago' : s < 86400 ? Math.floor(s / 3600) + ' h ago' : Math.floor(s / 86400) + ' days ago'; };
const accountUrl = 'index.html#account';

const nav = document.querySelector('nav');
const oldMe = document.getElementById('meBtn') || document.getElementById('meNav');
if (oldMe) oldMe.style.display = 'none';
const dock = el('div', { class: 'dock' }), pop = el('div', { class: 'pop', hidden: '', role: 'dialog' });
nav.append(dock); document.body.append(pop);

let acct = null, data = null, convos = [], panel = null, tab = { friends: 'friends', messages: 'messages' }, chatWith = null, chatTimer = 0, query = '';
const counts = () => ({ requests: data ? data.incoming.length : acct?.requests || 0, unread: data ? data.friends.reduce((n, f) => n + f.unread, 0) : acct?.unread || 0 });

function drawDock() {
  const me = acct && acct.player, local = { displayName: localStorage.getItem('tt-name') || 'Guest', avatar: (localStorage.getItem('tt-avatar') || '').startsWith('data:image/') ? localStorage.getItem('tt-avatar') : '' };
  const row = el('a', { class: 'me-row', href: accountUrl, title: me ? 'Your profile' : 'Log in or sign up' }, av(me || local), el('span', { text: me ? me.username : acct ? 'Pick a username' : 'Log in' }));
  const c = counts(), btn = (name, ic, label, n) => el('button', { class: panel === name ? 'on' : '', title: label, 'aria-label': label, onclick: () => toggle(name) }, icon(ic), n ? el('span', { class: 'dot', text: n > 99 ? '99+' : n }) : null);
  dock.replaceChildren(row, ...(me ? [el('div', { class: 'icons' }, btn('friends', 'user-group', 'Friends', c.requests), btn('messages', 'envelope', 'Messages', c.unread), el('button', { title: 'Settings', 'aria-label': 'Settings', onclick: () => { location.href = accountUrl; } }, icon("gear")))] : []));
}

function toggle(name) {
  clearTimeout(chatTimer); chatWith = null;
  panel = panel === name ? null : name;
  pop.hidden = !panel; drawDock();
  if (panel) { drawPanel(); reload(); }
}
document.addEventListener('pointerdown', e => { if (panel && !pop.contains(e.target) && !dock.contains(e.target)) toggle(panel); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && panel) toggle(panel); });

async function reload() {
  try {
    data = await api('friends');
    if (panel === 'messages' && !chatWith) convos = (await api('conversations')).conversations;
  } catch (e) { showErr(e); }
  const c = counts(), total = c.requests + c.unread;
  if (lastTotal >= 0 && total > lastTotal && window.sfx) sfx('notify'); // new message or friend request
  lastTotal = total;
  drawDock(); if (panel && !chatWith) drawPanel();
}
let lastTotal = -1;
const showErr = e => pop.querySelector('.pbody')?.prepend(el('p', { class: 'err', role: 'alert', text: e.message }));
const doThen = fn => async e => { e.currentTarget.disabled = true; try { await fn(); } catch (x) { showErr(x); } reload(); };
const tabs = (key, list) => el('div', { class: 'ptabs' }, ...list.map(([t, label, n]) => el('button', { class: tab[key] === t ? 'on' : '', onclick: () => { tab[key] = t; drawPanel(); } }, label, n ? el('span', { class: 'dot', style: 'position:static', text: n }) : null)));
const person = (p, sub, ...btns) => el('div', { class: 'prow' }, av(p), el('div', { class: 'who' }, el('b', { text: p.username }), el('small', { text: sub ?? p.displayName })), ...btns);
const ib = (ic, label, fn, cls = '') => el('button', { class: 'ib ' + cls, title: label, 'aria-label': label, onclick: fn }, icon(ic));

function drawPanel() {
  const f = data || { friends: [], incoming: [], outgoing: [], blocked: [] };
  if (panel === 'friends') {
    const body = el('div', { class: 'pbody' });
    if (tab.friends === 'friends') {
      const input = el('input', { placeholder: 'Search friends or find players', value: query, autocomplete: 'off', 'aria-label': 'Search friends or find players' });
      const list = el('div', { style: 'display:flex;flex-direction:column;gap:2px' }), found = el('div', { style: 'display:flex;flex-direction:column;gap:2px' });
      const draw = () => {
        const q = query.toLowerCase(), mine = f.friends.filter(p => !q || p.username.includes(q) || p.displayName.toLowerCase().includes(q));
        list.replaceChildren(...mine.map(p => person(p, null, ib('message', 'Message ' + p.username, () => { panel = 'messages'; openChat(p); }), ib('user-minus', 'Unfriend ' + p.username, doThen(() => api('friends/' + p.username, 'DELETE'))), ib('ban', 'Block ' + p.username, doThen(() => api('blocks', 'POST', { username: p.username })), 'warn'))));
        if (!f.friends.length && !q) list.replaceChildren(el('div', { class: 'empty', style: 'margin-top:40px' }, icon('user-group'), el('b', { text: 'No friends yet' }), el('span', { text: 'Type a username above to find players.' })));
      };
      let timer = 0;
      const search = async () => {
        if (query.length < 2) return found.replaceChildren();
        const { players } = await api('search?q=' + encodeURIComponent(query));
        const known = u => f.friends.some(x => x.username === u) || f.outgoing.some(x => x.username === u) || f.incoming.some(x => x.username === u);
        const extra = players.filter(p => !known(p.username));
        found.replaceChildren(...(extra.length ? [el('h4', { text: 'Players' }), ...extra.map(p => person(p, null, ib('user-plus', 'Add ' + p.username, doThen(() => api('requests', 'POST', { username: p.username })), 'go')))] : []));
      };
      input.oninput = () => { query = input.value.trim(); draw(); clearTimeout(timer); timer = setTimeout(() => search().catch(showErr), 250); };
      draw(); search().catch(() => {});
      body.append(el('div', { class: 'search' }, icon('magnifying-glass'), input), list, found);
    } else {
      if (f.incoming.length) body.append(el('h4', { text: 'Friend requests' }), ...f.incoming.map(p => person(p, null, ib('check', 'Accept ' + p.username, doThen(() => api(`requests/${p.username}/accept`, 'POST')), 'go'), ib('xmark', 'Decline ' + p.username, doThen(() => api(`requests/${p.username}/decline`, 'POST'))))));
      if (f.outgoing.length) body.append(el('h4', { text: 'Sent' }), ...f.outgoing.map(p => person(p, 'Waiting for answer', ib('xmark', 'Cancel request to ' + p.username, doThen(() => api(`requests/${p.username}/cancel`, 'POST'))))));
      if (f.blocked.length) body.append(el('h4', { text: 'Blocked' }), ...f.blocked.map(p => person(p, 'Blocked', ib('rotate-left', 'Unblock ' + p.username, doThen(() => api('blocks/' + p.username, 'DELETE'))))));
      if (!body.children.length) body.append(el('div', { class: 'empty' }, icon('inbox'), el('b', { text: 'No requests' }), el('span', { text: 'Friend requests show up here.' })));
    }
    pop.replaceChildren(tabs('friends', [['friends', 'Friends'], ['requests', 'Requests', f.incoming.length]]), body, el('div', { class: 'pfoot' }, el('span', { style: 'color:var(--mute)', text: f.friends.length + (f.friends.length === 1 ? ' friend' : ' friends') })));
  }
  if (panel === 'messages' && !chatWith) {
    const body = el('div', { class: 'pbody' });
    if (tab.messages === 'messages') {
      convos.forEach(c => body.append(el('div', { class: 'prow', style: 'cursor:pointer', role: 'button', tabindex: '0', onclick: () => openChat(c), onkeydown: e => e.key === 'Enter' && openChat(c) },
        av(c), el('div', { class: 'who' }, el('b', { text: c.username }), el('small', { text: (c.mine ? 'You: ' : '') + c.body })), el('div', { style: 'display:flex;flex-direction:column;align-items:flex-end;gap:5px' }, el('time', { text: ago(c.at) }), c.unread ? el('span', { class: 'unread' }) : null))));
      if (!convos.length) body.append(el('div', { class: 'empty' }, icon('comment'), el('b', { text: 'No messages yet' }), el('span', { text: 'Start one with New message.' })));
    } else {
      f.friends.forEach(p => body.append(person(p, null, ib('message', 'Message ' + p.username, () => openChat(p), 'go'))));
      if (!f.friends.length) body.append(el('div', { class: 'empty' }, icon('user-group'), el('b', { text: 'No friends yet' }), el('span', { text: 'Add friends to message them.' })));
    }
    const unread = convos.reduce((n, c) => n + c.unread, 0);
    pop.replaceChildren(tabs('messages', [['messages', 'Messages', unread], ['new', 'New message']]), body,
      el('div', { class: 'pfoot' }, el('button', { onclick: () => { tab.messages = 'new'; drawPanel(); } }, icon('plus'), 'New message')));
  }
}

// ---------- one conversation, inside the pop-up ----------
function openChat(p) {
  chatWith = p; panel = 'messages'; pop.hidden = false; drawDock();
  const msgs = el('div', { class: 'pbody', 'aria-live': 'polite' }, el('p', { class: 'empty', text: 'Loading…' }));
  const input = el('input', { maxlength: 500, placeholder: 'Message ' + p.username, autocomplete: 'off', 'aria-label': 'Message' });
  const form = el('form', {}, input, el('button', { class: 'ib go', 'aria-label': 'Send' }, icon('paper-plane')));
  form.onsubmit = async e => {
    e.preventDefault(); const text = input.value.trim(); if (!text) return; input.value = '';
    try { await api('messages/' + p.username, 'POST', { body: text }); } catch (x) { input.value = text; msgs.append(el('p', { class: 'err', text: x.message })); }
    poll(true);
  };
  pop.replaceChildren(el('div', { class: 'chead' }, ib('arrow-left', 'Back', () => { clearTimeout(chatTimer); chatWith = null; tab.messages = 'messages'; drawPanel(); reload(); }), av(p), el('span', { text: p.username })), msgs, form);
  input.focus();
  let lastId = null;
  const poll = async first => {
    clearTimeout(chatTimer);
    if (chatWith !== p) return;
    try {
      const { messages } = await api('messages/' + p.username);
      const atBottom = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 40;
      msgs.replaceChildren(...(messages.length ? messages.map(m => el('div', { class: 'msg' + (m.mine ? ' mine' : '') }, m.body,
        m.invite ? el('div', {}, el('a', { href: 'play.html#' + m.invite, text: 'Join table ' + m.invite })) : null,
        el('small', { text: new Date(m.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + (m.mine ? (m.read ? ' · Seen' : ' · Sent') : '') }))) : [el('div', { class: 'empty' }, icon('comment'), el('b', { text: 'Say hi to ' + p.username }))]));
      const newest = messages.length ? messages.at(-1).id : null;
      if (first || atBottom || newest !== lastId) msgs.scrollTop = msgs.scrollHeight;
      lastId = newest;
    } catch (e) { msgs.append(el('p', { class: 'err', text: e.message })); }
    chatTimer = setTimeout(poll, 3000);
  };
  poll(true);
}

async function refresh() {
  try { acct = await currentAccount(); } catch { acct = null; }
  drawDock();
  if (acct && acct.player) reload();
}
window.addEventListener('tetrarch-account', refresh); // the home page fires this after log in, log out or a profile save
refresh();
setInterval(() => { if (acct && acct.player && !document.hidden && !chatWith) reload(); }, 20000);

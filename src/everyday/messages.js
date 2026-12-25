/* Messages from chat apps: a notice as private as the user wants, and a tab that shows them whole. */

Object.assign(P, { chat: '<path d="M4 5h16v11h-9l-4 4v-4H4z"/><path d="M8 9h8M8 12h5"/>', open: '<path d="M13 5h6v6M19 5l-8 8M10 6H5v13h13v-5"/>' });
const CHAT_BRANDS = ['whatsapp', 'teams', 'slack', 'discord', 'telegram', 'signal', 'messenger', 'instagram', 'googlechat'];
let chatMessages = [], announced = null;
const seenMessages = new Set();

const avatar = (app, sender) => `<span class="sourced"><span class="avatar">${sender ? esc([...sender.replace(/^[#@]/, '')][0]?.toUpperCase() ?? '') : I('chat')}</span>${brandLogo(app, 'source')}</span>`;
const readingTab = () => S.exp === 'hub' && S.tab === 'msgs';
const heardChats = () => chatMessages.filter(message => !cfg.chats.muted.includes(message.app));
const unreadMessages = () => heardChats().filter(message => !seenMessages.has(message.id));

/* ---------- the notice ---------- */
function discreet({ app, sender, text }) {
  if (cfg.chatprivacy === 'full') return { sender, title: sender, text };
  if (cfg.chatprivacy === 'sender') return { sender, title: sender, text: tr('chat.new_message') };
  return { sender: '', title: BRAND_NAMES[app], text: tr('chat.new_message') };
}
const unreadCount = () => { const count = unreadMessages().length; return count > 1 ? `<span class="count">${count}</span>` : '' };
V.message = () => {
  const { message } = S.note.data, shown = discreet(message);
  return `<div class="x r note message" style="--w:420px">${avatar(message.app, shown.sender)}<button class="g said" data-do="msgs"><b>${esc(shown.title)}</b><span>${esc(shown.text)}</span></button>${unreadCount()}${bt('openmsg:' + message.id, 'open', tr('chat.open', { app: BRAND_NAMES[message.app] }), 'sm')}</div>`;
};
N.message = ({ message }) => { const shown = discreet(message); return [I('chat'), esc(shown.title), esc(shown.text), bt('msgs', 'chat', tr('chat.see'), 'sm')] };
listen('messages', list => {
  chatMessages = list;
  // What was already waiting when the island started is not news.
  if (!announced) list.forEach(message => seenMessages.add(message.id));
  const fresh = announced ? heardChats().filter(message => !announced.has(message.id)) : [];
  announced = new Set(list.map(message => message.id));
  if (fresh.length && !readingTab()) flash('message', 7000, { message: fresh.at(-1) });
  dropGoneNotice();
  draw();
});
/* read on the phone or in the app: the notice has nothing left to say */
function dropGoneNotice() {
  const gone = notice => notice?.k === 'message' && !announced.has(notice.data.message.id);
  waiting = waiting.filter(notice => !gone(notice));
  if (gone(S.note)) next();
}

/* ---------- the tab ---------- */
TABS.splice(3, 0, ['msgs', 'chat']);
/* how many things wait in a tab */
const TAB_BADGES = { msgs: () => unreadMessages().length };
const tabBadge = tab => { const count = TAB_BADGES[tab]?.() ?? 0; return count === true ? '<i class="news-dot"></i>' : count ? `<i class="badge">${count > 9 ? '9+' : count}</i>` : '' };
const messageTime = at => { const day = new Date(at), today = day.toDateString() === new Date().toDateString(); return dateText(day, today ? { hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: '2-digit' }) };
const messageRow = ({ id, app, sender, text, at }) => `<div class="row message">${avatar(app, sender)}<div class="g said"><b>${esc(sender)}</b><span>${esc(text)}</span></div><small>${messageTime(at)}</small>${bt('openmsg:' + id, 'open', tr('chat.open', { app: BRAND_NAMES[app] }), 'n sm')}</div>`;
const invitation = () => `<div class="zone">${tr('chat.invitation')}</div>
  <div class="hint">${tr('chat.how')}</div>
  ${S.messagesBlocked ? `<button class="row" data-do="msgprivacy"><span class="g wrap">${tr('chat.blocked')}</span></button>` : ''}<button class="p a flat" data-do="chats">${tr('chat.start')}</button>`;
const chatOptions = () => line(tr('chat.show'), seg('chatprivacy', [['full', tr('chat.everything')], ['sender', tr('chat.name_only')], ['hidden', tr('chat.nothing')]]))
  + `<div class="chips">${CHAT_BRANDS.map(app => `<button data-do="chatmute:${app}" aria-pressed="${!cfg.chats.muted.includes(app)}" data-tip="${BRAND_NAMES[app]}">${brandLogo(app)}</button>`).join('')}</div>
  <button class="hint" data-do="chats">${tr('chat.stop')}</button>`;
H.msgs = () => {
  if (!cfg.chats.on) return invitation();
  const rows = heardChats().map(messageRow).reverse();
  heardChats().forEach(message => seenMessages.add(message.id));
  return (rows.join('') || `<div class="zone">${tr('chat.empty')}</div>`) + chatOptions();
};
async function readChats() {
  const wanted = chatsOn(), granted = await invoke('read_messages', { on: wanted });
  S.messagesBlocked = wanted && !granted;
  if (S.messagesBlocked) cfg.chats.on = false;
  if (!chatsOn()) { chatMessages = []; announced = null; seenMessages.clear() }
  store('cfg', cfg); draw();
}
Object.assign(A, {
  msgs() { S.exp = 'hub'; A.tab('msgs'); if (S.note?.k === 'message') next() },
  openmsg(id) { invoke('open_message', { id: +id }); seenMessages.add(+id); if (S.note?.k === 'message') next(); S.exp = null },
  chats() { cfg.chats.on = !cfg.chats.on; readChats() },
  chatmute(app) { const { muted } = cfg.chats; cfg.chats.muted = muted.includes(app) ? muted.filter(other => other !== app) : [...muted, app]; store('cfg', cfg) },
  msgprivacy() { invoke('notification_privacy') }
});

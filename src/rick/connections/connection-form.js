/* Adding a system to Rick, or changing how it is reached. A key goes straight to the Credential Manager of Windows, and
   what was typed here is dropped as soon as it is kept there. */

/* what is being written, or null. `id` is of the one being changed. */
let draft = null;
const emptyDraft = () => ({ id: '', way: 'address', access: 'key', name: '', place: '', header: '', key: '', variables: '', json: '', stage: '', wrong: '' });
const DRAFT_FIELDS = ['name', 'place', 'header', 'key', 'variables', 'json'];
const isDraftBegun = () => !!draft && !!(draft.id || draft.stage || DRAFT_FIELDS.some(field => draft[field].trim()));
const WAYS_IN = ['address', 'program', 'json'], ACCESS_BY = ['none', 'key', 'login'];

/* "http" is only taken inside the home (by_address.rs), and there the key can be read on the way */
const goesInTheOpen = place => /^http:\/\/(?!localhost[:/]|127\.0\.0\.1[:/]|\[::1\])/i.test(place.trim());
/* most systems want "Bearer" before the key, and people paste it with and without */
function headersFor({ access, header, key }) {
  const name = header.trim() || 'Authorization', value = key.trim();
  if (access !== 'key' || !value) return {};
  return { [name]: name.toLowerCase() === 'authorization' && !/\s/.test(value) ? `Bearer ${value}` : value };
}
/* NAME=value, one on each line */
const variablesIn = text => Object.fromEntries(text.split('\n').map(line => line.match(/^\s*([\w.]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map(([, name, value]) => [name, value]));
const quoted = piece => /[\s"]|^$/.test(piece) ? `"${piece.replaceAll('"', '')}"` : piece;

/* What other apps use: { mcpServers: { name: { url, headers } | { command, args, env } } }, or what is inside of it.
   Returns [{ name, way, place, access }], or null when it is none of that. */
function connectionsIn(text) {
  let read;
  try { read = JSON.parse(text) } catch { return null }
  const servers = read?.mcpServers ?? read?.servers ?? read?.context_servers ?? read, all = servers?.url || servers?.command ? { [servers.name ?? '']: servers } : servers;
  if (!all || typeof all !== 'object' || Array.isArray(all)) return null;
  const found = Object.entries(all).map(([name, server]) => {
    const { headers, env } = server ?? {}, address = server?.url ?? server?.serverUrl ?? server?.httpUrl;
    if (typeof address === 'string') return { name, way: 'address', place: address, access: { headers: headers ?? {}, variables: {} } };
    // Some write the command and what is given to it in one list.
    const [command, ...given] = [server?.command, server?.args].flat().filter(piece => typeof piece === 'string');
    return command ? { name, way: 'program', place: [command, ...given].map(quoted).join(' '), access: { headers: {}, variables: env ?? {} } } : null;
  });
  return found.length && found.every(Boolean) ? found : null;
}

/* ---------- connecting ---------- */
/* what was copied is on the screen of whoever opens the list of the clipboard */
const dropCopied = secret => { if (secret.trim()) clips = clips.filter(({ text }) => !text?.includes(secret.trim())) };
const whyNotConnected = ({ fail, words }) => [tr('connect.fail_' + fail), words].filter(Boolean).join(' ');

/* Tries it before keeping it. Returns the new connection, or null with the reason in `draft`. */
async function connect({ id, name, way, place, access, isLogin }, stage) {
  const connection = { ...(connectionNamed(id) ?? { notes: '', isOnlyHere: false, isTrusted: false, isOn: true, isOld: false }), id: id || crypto.randomUUID(), name, way, place }, mine = draft;
  // Another key is tried under an id of its own: until it works, the connection keeps the one it has.
  const isTrial = !!id && (!!access || !!isLogin), triedAs = isTrial ? crypto.randomUUID() : connection.id;
  const goOn = next => { mine.stage = next; draw() };
  if (access) await invoke('rick_connection_key', { id: triedAs, access });
  const asked = forRust({ ...connection, id: triedAs, uses: [] });
  let told = {};
  if (isLogin) { goOn('login'); told = await invoke('rick_connection_sign_in', { connection: asked, words: tr('connect.signed_in') }) ?? { fail: 'offline' } }
  if (!told.fail) { goOn(stage); told = await invoke('rick_connection_look', { connection: asked }) ?? { fail: 'offline' } }
  if (isTrial && !told.fail && draft === mine && !await invoke('rick_connection_move', { from: triedAs, to: connection.id })) told = { fail: 'wrong' };
  mine.stage = '';
  if (draft !== mine || told.fail) {
    // Given up or refused, no key stays behind for a connection that does not exist.
    if (!id || isTrial) await invoke('rick_connection_key', { id: triedAs, access: null });
    if (draft === mine) { mine.wrong = whyNotConnected(told); if (told.fail === 'sign_in') mine.access = 'login' }
    return null;
  }
  connectionLooks[connection.id] = {};
  return connections.put({ ...connection, name: name || told.name || tr('connect.unnamed'), isOld: told.is_old, uses: mergedUses(told.uses, connection.uses) });
}
async function connectPasted() {
  const found = connectionsIn(draft.json);
  if (!found) { draft.wrong = tr('connect.fail_json'); return }
  const mine = draft, made = [];
  dropCopied(draft.json);
  for (const one of found) { const connection = await connect({ id: '', ...one }, 'look'); if (connection) made.push(connection); else if (draft !== mine) return }
  if (made.length === found.length || (made.length && draft === mine)) finishDraft(made);
}
async function connectDraft() {
  const { id, way, name, place, access, key, variables } = draft, mine = draft;
  if (!place.trim()) { draft.wrong = tr('connect.fail_place'); return }
  const isAddress = way === 'address', isLogin = isAddress && access === 'login', headers = isAddress ? headersFor(draft) : {}, given = isAddress ? {} : variablesIn(variables);
  // Left empty while changing the place, the key it had stays. To another address it does not go.
  const keeps = id && !Object.keys(headers).length && !Object.keys(given).length && access !== 'none' && connectionNamed(id)?.place === place.trim();
  dropCopied(key);
  const made = await connect({ id, name: name.trim(), way, place: place.trim(), access: isLogin || keeps ? null : { headers, variables: given }, isLogin }, 'look');
  if (made && draft === mine) finishDraft([made]);
}
function finishDraft(made) { draft = null; openConnection = made.length === 1 ? made[0].id : '' }

/* ---------- the form ---------- */
const draftField = (field, label, hint, type = 'text') => `<label class="form-line"><span>${tr(label)}</span><input class="field" type="${type}" data-text="connection" data-part="${field}" value="${esc(draft[field])}" placeholder="${tr(hint)}" autocomplete="off" spellcheck="false"></label>`;
const draftText = (field, label, hint) => `<textarea class="field rules-text" data-text="connection" data-part="${field}" placeholder="${esc(hint)}" spellcheck="false" aria-label="${tr(label)}">${esc(draft[field])}</textarea>`;
const formNote = (text, look = '') => `<div class="form-note ${look}">${text}</div>`;
const JSON_HINT = '{ "mcpServers": { "name": { "url": "https://site.com/mcp" } } }';
const DRAFT_FORMS = {
  address: () => draftField('name', 'connect.name', 'connect.name_hint') + draftField('place', 'connect.address', 'connect.address_hint')
    + `<div class="form-line"><span>${tr('connect.access')}</span>${choiceOf('connectaccess', ACCESS_BY.map(by => [by, tr('connect.access_' + by)]), draft.access)}</div>`
    + (draft.access === 'key' ? draftField('key', 'connect.key', draft.id ? 'connect.key_keeps' : 'connect.key_hint', 'password') + draftField('header', 'connect.header', 'connect.header_hint') : draft.access === 'login' ? formNote(tr('connect.login_hint')) : '')
    + `<div class="form-note warned in-the-open"${goesInTheOpen(draft.place) ? '' : ' hidden'}>${tr('connect.in_the_open')}</div>`,
  program: () => draftField('name', 'connect.name', 'connect.name_hint') + draftField('place', 'connect.command', 'connect.command_hint') + draftText('variables', 'connect.variables', tr(draft.id ? 'connect.key_keeps' : 'connect.variables_hint')) + formNote(tr('connect.program_warning'), 'warned'),
  json: () => draftText('json', 'connect.way_json', JSON_HINT) + formNote(tr('connect.json_hint'))
};
const connectionForm = () => `<div class="part-head">${bt('connectno', 'back', tr('rick.back'), 'n sm')}${partTitle(tr(draft.id ? 'connect.change' : 'connect.new'), tr('connect.new_hint'))}</div>`
  + (draft.stage ? inCard(rowSaying(tr('connect.stage_' + draft.stage), tr(`connect.stage_${draft.stage}_hint`), fixButton(fix('connectstop', tr('check.cancel'))))) : (draft.id ? '' : choiceOf('connectway', WAYS_IN.map(way => [way, tr('connect.way_' + way)]), draft.way))
    + DRAFT_FORMS[draft.way]() + (draft.wrong ? `<div class="form-note failed" role="alert">${esc(draft.wrong)}</div>` : '') + `<div class="form-ends">${fixButton(fix('connectgo', tr('connect.go')), 'a')}</div>`);

document.addEventListener('input', ({ target }) => {
  if (target.dataset?.text !== 'connection' || !draft || !DRAFT_FIELDS.includes(target.dataset.part)) return;
  draft[target.dataset.part] = target.value;
  const warning = view.querySelector('.in-the-open');
  if (warning) warning.hidden = !goesInTheOpen(draft.place);
  html = V[key()]();
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches?.('input[data-text=connection]')) { e.target.blur(); A.connectgo() } });
Object.assign(A, {
  connectnew() { draft = emptyDraft() },
  connectchange(id) { const { name, way, place } = connectionNamed(id); draft = { ...emptyDraft(), id, name, way, place } },
  connectway(way) { Object.assign(draft, { way, place: '', wrong: '' }) },
  connectaccess(access) { draft.access = access },
  connectno() { if (draft.stage) invoke('rick_connection_stop'); draft = null },
  connectstop() { invoke('rick_connection_stop'); draft = { ...draft, stage: '' } },
  async connectgo() { if (!draft || draft.stage) return; draft.wrong = ''; await (draft.way === 'json' ? connectPasted() : connectDraft()); draw() }
});

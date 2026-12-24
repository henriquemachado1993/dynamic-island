/* The other systems the user connected to Rick through MCP: which they are, what each can do, and what the user lets him
   do there. Rust talks to them (src-tauri/src/rick/connections) and keeps the keys, which never come back here. */

P.plug = '<path d="M9 3v5M15 3v5M6.500 8h11v3.500a5.500 5.500 0 0 1-11 0zM12 17v4"/>';
/* { id, name, way: 'address' | 'program', place, isOld, notes, isOnlyHere, isTrusted, isOn, uses }. A use is as Rust tells it,
   with what the user chose: { isOn, does, isDirect } and `news`: 'new' or 'changed' until they look at it */
const connections = collection('rickconnections');
const connectionNamed = id => connections.find(id);
/* how each one answered the last time: { isGoing, fail, words } */
const connectionLooks = {};

const USE_KINDS = ['see', 'change', 'delete', 'unknown'];
/* What was there before keeps its choice. One that changed waits, even if it was on: it may not be what was allowed. */
function mergedUses(found, before) {
  const known = new Map((before ?? []).map(use => [use.id, use]));
  return found.map(({ is_sure, ...use }) => {
    const old = known.get(use.id);
    if (!old) return { ...use, told: use.does, isOn: !before && use.does === 'see' && is_sure, isDirect: use.does === 'see', news: before ? 'new' : '' };
    // Now known to delete, and nobody chose otherwise: it is confirmed as what deletes is.
    const isFoundToDelete = use.does === 'delete' && old.does !== 'delete' && old.does === old.told;
    const kept = { ...use, told: use.does, does: isFoundToDelete ? 'delete' : old.does, isOn: old.isOn, isDirect: !isFoundToDelete && old.isDirect, news: old.news };
    if (old.mark === use.mark) return kept;
    return { ...kept, news: old.isOn ? 'changed' : old.news };
  });
}
const usesInUse = ({ uses }) => uses.filter(({ isOn, news }) => isOn && news !== 'changed');
const toReview = ({ uses }) => uses.filter(({ news }) => news);
/* what nobody can tell counts as a change, so it never goes without a question by itself */
const allowedUse = ({ id, mark, does, isDirect }) => ({ id, mark, does: does === 'unknown' ? 'change' : does, is_direct: !!isDirect });
const forRust = ({ id, name, way, place, isOld, notes, isOnlyHere, isTrusted, ...rest }) => ({ id, name, way, place, is_old: !!isOld, notes: notes ?? '', is_only_here: !!isOnlyHere, is_trusted: !!isTrusted, uses: usesInUse(rest).map(allowedUse) });
const connectionsToTell = () => connections.all().filter(({ isOn }) => isOn).map(forRust);

/* Asks a system again what it can do. Returns whether it answered. */
async function lookAtConnection(id) {
  const asked = connectionNamed(id);
  if (!asked || connectionLooks[id]?.isGoing) return false;
  connectionLooks[id] = { isGoing: true };
  const told = await invoke('rick_connection_look', { connection: forRust(asked) }) ?? { fail: 'offline', words: '' }, now = connectionNamed(id);
  connectionLooks[id] = { fail: told.fail, words: told.words };
  // Changed or removed meanwhile, only what it can do is new.
  if (now && !told.fail) connections.put({ ...now, isOld: told.is_old, uses: mergedUses(told.uses, now.uses) });
  draw();
  return !told.fail;
}
const lookAtConnections = () => connections.all().filter(({ isOn }) => isOn).forEach(({ id }) => lookAtConnection(id));
const isConnectionWaiting = ({ id, isOn, uses }) => isOn && (!!connectionLooks[id]?.fail || uses.some(({ news }) => news === 'changed'));

/* ---------- how they are named ---------- */
const VERBS = { create: 'create', add: 'create', insert: 'create', new: 'create', update: 'update', edit: 'update', change: 'update', patch: 'update', delete: 'delete', remove: 'delete', erase: 'delete', list: 'list', get: 'list', search: 'list', find: 'list', upsert: 'upsert' };
const spacedName = name => name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_\-.]+/g, ' ').trim().toLowerCase();
const withCapital = text => text && text[0].toUpperCase() + text.slice(1);
/* "manage" with ["expense", "delete"] is "Excluir: expense" */
function useName({ tool, title, parts }) {
  if (!parts.length) return withCapital(title || spacedName(tool));
  const verb = parts.find(part => VERBS[part.toLowerCase()]), others = parts.filter(part => part !== verb).map(spacedName).join(', ') || title || spacedName(tool);
  return verb ? `${tr('connect.verb_' + VERBS[verb.toLowerCase()])}: ${others}` : `${withCapital(title || spacedName(tool))}: ${others}`;
}

/* ---------- what he does there, as the user reads it ---------- */
/* `facts` from Rust: { connection, tool, title, parts, does, rows: [{ name, value, record: [[name, value]] | null }] } */
/* "id", "task_id" and "expenseIds", as in seen.rs */
const asksForId = name => /(?:^|_|-)(?:ids?|uuids?)$/i.test(name) || /(?:Ids?|Uuids?|ID|UUID)$/.test(name);
const isNamelessId = ({ name, record }) => !record && asksForId(name);
const plainValue = value => ({ true: tr('connect.yes'), false: tr('connect.no') })[value] ?? value;
const factRow = row => row.record ? [row.record.map(([, value]) => plainValue(value)).join(' · '), spacedName(row.name)] : [plainValue(row.value), isNamelessId(row) ? `${row.name}. ${tr('connect.nameless')}` : spacedName(row.name)];
Object.assign(COMPUTER_ACTIONS, {
  'connection.describe': { level: 0 },
  'connection.use': { level: 2, icon: 'plug', says: (_, facts) => [useName(facts), facts.connection], rows: facts => facts.rows.map(factRow), isTable: true }
});

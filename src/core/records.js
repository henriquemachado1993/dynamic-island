/* What the user writes, such as notes and reminders. Each record has an id of its own and the time it changed, and
   a deleted one leaves a mark behind. That is all a database elsewhere needs to follow along: it would send what
   `changedSince` returns and hand what it has to `merge`. For now everything stays in this computer. */

const THIS_COMPUTER = { read: name => load(name, []), write: store };
const MARK_KEPT_FOR = 180 * 86400000;

function collection(name, place = THIS_COMPUTER) {
  let records = place.read(name).filter(({ deleted, changedAt }) => !deleted || Date.now() - changedAt < MARK_KEPT_FOR);
  function save(next) {
    // Kept in view even when it cannot be written, so nothing typed disappears.
    records = next;
    try { place.write(name, records) } catch (reason) { console.error(name, reason); flash('failed', 8000, { text: tr('records.full') }) }
  }
  const swap = record => [...records.filter(({ id }) => id !== record.id), record];
  const put = record => { const changed = { ...record, changedAt: Date.now() }; save(swap(changed)); return changed };
  return {
    all: () => records.filter(({ deleted }) => !deleted),
    find: id => records.find(record => record.id === id && !record.deleted),
    add: record => put({ id: crypto.randomUUID(), ...record }),
    put,
    remove: id => { put({ id, deleted: true }) },
    changedSince: time => records.filter(({ changedAt }) => changedAt > time),
    /* the newest version of each record wins */
    merge(others) {
      const isNews = other => !(records.find(({ id }) => id === other.id)?.changedAt >= other.changedAt);
      const news = others.filter(isNews);
      if (news.length) save([...records.filter(({ id }) => !news.some(other => other.id === id)), ...news]);
      return news.length;
    }
  };
}

/* What was just deleted or finished can be taken back while its page is open. */
let undoing = null;
const offerUndo = (tab, text, restore) => { undoing = { tab, text, restore } };
const undoRow = tab => undoing?.tab === tab ? `<div class="row undo"><span class="g">${undoing.text}</span><button class="p" data-do="undo">${tr('common.undo')}</button></div>` : '';
A.undo = () => { undoing?.restore(); undoing = null };

/* a page inside a tab: what Backspace leaves first. Returns whether there was one. */
const LEAVE_PAGE = {};
async function typeIn(name) {
  await invoke('focusable', { on: true, back: false });
  const field = view.querySelector(`[data-text="${name}"]`);
  field?.focus();
  return field;
}

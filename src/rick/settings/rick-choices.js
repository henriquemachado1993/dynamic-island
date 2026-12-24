/* What the user chose about Rick. Everything starts turned off. `minds` is [{ id, on, model }], the main one first. */

cfg.rick = { on: false, mode: 'auto', minds: [], leaves: false, mayFree: false, ...cfg.rick };
const saveRick = change => { Object.assign(cfg.rick, change); store('cfg', cfg) };

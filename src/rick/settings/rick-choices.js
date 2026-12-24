/* What the user chose about Rick. Everything starts turned off. `minds` is [{ id, on, model }], the main one first.
   `mayUnlimited`: the warning of the mode without limits was accepted. `mayFree` was of the mode before it, that did less. */

cfg.rick = { on: false, mode: 'auto', minds: [], leaves: false, mayUnlimited: false, ...cfg.rick };
const saveRick = change => { Object.assign(cfg.rick, change); store('cfg', cfg) };

/* What the user chose about Rick. Everything starts turned off. `minds` is [{ id, on, model }], the main one first.
   `learns`: he keeps by himself what matters about the user. `keepsPast` and `pastDays`: the conversations of other days,
   and for how long, zero for good. `knowsPc`: he may tell the AI what this computer is made of.
   `mayUnlimited`: the warning of the mode without limits was accepted. `mayFree` was of the mode before it, that did less. */

cfg.rick = { on: false, mode: 'auto', minds: [], leaves: false, learns: true, keepsPast: true, pastDays: 30, knowsPc: false, mayUnlimited: false, ...cfg.rick };
const saveRick = change => { Object.assign(cfg.rick, change); store('cfg', cfg) };

/* What the user chose about Rick. Everything starts turned off. `minds` is [{ id, on, model }], the main one first.
   `learns`: he keeps by himself what matters about the user. `keepsPast` and `pastDays`: the conversations of other days,
   and for how long, zero for good. `knowsPc`: he may tell the AI what this computer is made of.
   `sees`: he may look at the window in front, and click in it, when a request needs it. The only one that starts on and sends something out.
   `look` and `eyes`: how his ball is drawn (orb-looks.js). `sounds`: the set heard when he is called by the shortcut (rick-sounds.js).
   `mayUnlimited`: the warning of the mode without limits was accepted. `mayFree` was of the mode before it, that did less. */

cfg.rick = { on: false, mode: 'auto', minds: [], leaves: false, learns: true, keepsPast: true, pastDays: 30, knowsPc: false, sees: true, look: 'lights', eyes: false, sounds: 'alive', mayUnlimited: false, ...cfg.rick };
const saveRick = change => { Object.assign(cfg.rick, change); store('cfg', cfg) };

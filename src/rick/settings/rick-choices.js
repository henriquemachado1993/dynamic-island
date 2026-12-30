/* What the user chose about Rick. Everything starts turned off. `minds` is [{ id, on, model }], the main one first.
   `learns`: he keeps by himself what matters about the user. `keepsPast` and `pastDays`: the conversations of other days,
   and for how long, zero for good. `knowsPc`: he may tell the AI what this computer is made of.
   `sees`: he may look at the window in front, and click in it, when a request needs it. The only one that starts on and sends something out.
   `look` and `eyes`: how his ball is drawn (orb-looks.js). `rests` and `gestures`: what it does while he waits (orb-rest.js). `works`, `reacts` and `phones`: what he does beside an agent that works and a song (work-ball.js). `sounds`: the set heard when he is called by the shortcut (rick-sounds.js).
   `mayUnlimited`: the warning of the mode without limits was accepted. `mayFree` was of the mode before it, that did less. */

/* The eyes used to start turned off, and that was kept with everything else. Who never saw `rests` never saw them start on. */
const eyesAtFirst = cfg.rick && !('rests' in cfg.rick) ? { eyes: true } : {};
cfg.rick = { on: false, mode: 'auto', minds: [], leaves: false, learns: true, keepsPast: true, pastDays: 30, knowsPc: false, sees: true, look: 'lights', detail: 'high', eyes: true, rests: 'breathe', gestures: true, works: 'monitor', reacts: true, phones: true, sounds: 'alive', mayUnlimited: false, ...cfg.rick, ...eyesAtFirst };
const saveRick = change => { Object.assign(cfg.rick, change); store('cfg', cfg) };

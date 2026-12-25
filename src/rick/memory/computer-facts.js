/* Letting Rick know this computer. It is off until the user turns it on, and the page shows all that would be sent,
   as Rust reads it (this_computer.rs). */

/* [[name, value]], or null before it is read */
let computerFacts = null;
async function readComputer() { computerFacts = await invoke('rick_computer', { past: pastChoice() }) ?? []; draw() }
const computerFactRows = () => `<div class="folded">${computerFacts ? computerFacts.map(([name, value]) => `<div class="pc-fact"><span>${tr('rick.pc_' + name)}</span><b>${esc(value)}</b></div>`).join('') : tr('rick.looking')}</div>`;
const computerRows = () => rowSaying(tr('rick.knows_pc'), tr('rick.knows_pc_hint'), switchFor('rickpc', cfg.rick.knowsPc, tr('rick.knows_pc'))) + foldRow('pc', tr('rick.pc_see'), '', computerFactRows);
Object.assign(A, {
  rickpc() {
    saveRick({ knowsPc: !cfg.rick.knowsPc });
    // The AI that is open was told before this.
    invoke('rick_hear_anew'); wokenAt = 0;
  }
});

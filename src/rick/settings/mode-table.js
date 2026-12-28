/* What each mode lets Rick do, folded under the modes for whoever wants to know. A test in gate.rs reads the lines below
   and compares them with what the door really does, so this page cannot promise something else. */

/* in the order of RICK_MODES, and then without limits */
const MODE_ANSWERS = {
  see: 'does does does does does',
  act: 'asks asks does does does',
  file: 'asks asks asks does does',
  read: 'asks asks asks asks does',
  sensitive: 'asks asks asks asks does',
  power: 'asks asks asks asks waits',
  delete: 'confirms confirms confirms confirms confirms',
  script: 'never never never never does',
  run: 'never never never never confirms',
  press: 'confirms confirms confirms confirms confirms'
};
const modeColumns = () => [...RICK_MODES, 'free'];
const modeHead = mode => `<th scope="col" style="--tint:${asInk(MODE_COLORS[mode].tint)}"${modeInUse() === mode ? ' class="in-use"' : ''}>${tr('rick.mode_' + mode)}</th>`;
const modeLine = ([kind, answers]) => `<tr><th scope="row">${tr('rick.can_' + kind)}</th>${answers.split(' ').map(answer => `<td class="${answer}">${tr('rick.answer_' + answer)}</td>`).join('')}</tr><tr class="about"><td colspan="${modeColumns().length + 1}">${tr(`rick.can_${kind}_hint`)}</td></tr>`;
const modeTable = () => `<div class="folded"><table class="mode-table"><thead><tr><td></td>${modeColumns().map(modeHead).join('')}</tr></thead><tbody>${Object.entries(MODE_ANSWERS).map(modeLine).join('')}</tbody></table>
  <p>${tr('rick.table_never')}</p><p>${tr('rick.table_plan')}</p><p>${tr('rick.table_outside')}</p></div>`;
const modeTableFold = () => inCard(foldRow('modetable', tr('rick.table'), '', modeTable));

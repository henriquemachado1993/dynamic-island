/* What Rick may do while an agent works, always together with the island. For each scene: where his hands are, what is drawn,
   where he looks and how the ball stands. `lifts` is up on the screen, on any edge of it. A new one is an entry here, its
   drawing in work-drawings.js and its name in the languages: the settings show it by themselves. */

const handAt = (x, y, press = 0) => ({ x, y, press });
/* both hands on something that is typed on, or at rest over it */
const handsTyping = (placeOf, atRest) => ({ isBusy, strokes }) => isBusy ? [0, 1].map(side => handTyping(side, strokes, placeOf)) : atRest;
const WORK_SCENES = {
  monitor: {
    lifts: 0.04, tilt: 3.5, types: true, draw: keyboardDrawn, hands: handsTyping(placeOnKeyboard, [handAt(-8, 14.5), handAt(8, 14.5)]), thinksWith: [9.5, 8.5],
    // He knows the keys by heart, and looks at them only now and then.
    looks: ({ time }) => { const down = upAndDown(3.1, 3.3, 4.2, 4.4, time % 5.2); return [between(readingAt(time), 0.05, down), between(-0.1, -0.75, down)] }
  },
  side: {
    lifts: 0.03, across: -0.085, tilt: 4, types: true, draw: laptopDrawn, hands: handsTyping(placeOnLaptop, [handAt(10.5, 14.2), handAt(14.5, 14.2)]), thinksWith: [8, 8.5],
    looks: ({ time }) => [0.85, -0.3 + 0.1 * Math.sin(time * 2.6)]
  },
  holograms: {
    lifts: 0.03, tilt: 3, draw: hologramsDrawn,
    hands({ time, isBusy, edge }) { const { x, y } = isBusy ? hologramAt(time, edge) : { x: 4, y: 14 }; return [handAt(-12.5 + 1.2 * Math.sin(time * 2), 14.5 + Math.sin(time * 2.7)), handAt(x + 5.5, y + 3.2)] },
    looks: ({ time, edge }) => { const { way } = hologramAt(time, edge); return [between(-0.1, 0.95, way), between(-0.6, 0.05, way)] }
  },
  mug: {
    lifts: 0.01, tilt: 2, draw: mugDrawn,
    hands({ time, isBusy }) { const sip = isBusy ? sipAt(time) : 0; return [handAt(-14, 13 - (isBusy ? Math.abs(Math.sin(time * 5)) * 1.6 * (1 - sip) : 0)), handAt(between(15.2, 8.6, sip), between(13.5, 8.6, sip))] },
    looks: ({ time }) => { const sip = sipAt(time); return [between(readingAt(time), 0.1, sip), between(0.05, 0.35, sip)] },
    closesEyes: ({ time }) => 0.86 * easedBetween(0.4, 0.9, sipAt(time))
  },
  none: null
};
const HANDS_FREE = [handAt(-13, 13), handAt(13, 13)];

/* ---------- the moments ---------- */
const STARTS_IN = 0.45, CHEERS_FOR = 3.4, PUTS_AWAY_AT = 1.9, CHIN_SWAYS = 5, PARTY_TURNS = [0.15, 1.35];
/* `since` is how long this moment has gone on, `before` the one it came from, and `isLow` the island on the bottom edge. Gives
   how the ball stands, in the words of a gesture (orb-rest.js), and what is drawn in front of it and behind. */
const STANDS = () => ({ across: 0, away: 0, wide: 1, tall: 1, tilt: 0, blink: 0, loud: 0, turned: 0, gaze: [0, 0] });
const moveHand = (hand, x, y, part) => handAt(between(hand.x, x, part), between(hand.y, y, part), hand.press * (1 - part));

function standAtWork(pose, scene, seen, thinks) {
  const starts = easedBetween(0, 0.4, seen.since), [across, up] = scene.looks(seen);
  pose.gaze = [across, up].map((look, axis) => between(look, axis ? 0.55 : 0.1, thinks) * starts);
  pose.tilt = between(scene.tilt, -4, thinks) * starts;
  pose.blink = scene.closesEyes?.(seen) ?? 0;
}
/* the agent waits for an answer: he calls, and looks at the island and at who has to answer */
const CALL_AGAIN = 3.6;
function standCalling(pose, hands, { since }) {
  const at = since % CALL_AGAIN, hop = arch(0.02, 0.34, at) + arch(0.36, 0.62, at) * 0.5, raised = easedBetween(0.1, 0.35, since), wave = Math.sin(since * 13) * 2.6;
  Object.assign(pose, { away: pose.away + hop * 0.11, tall: 1 + hop * 0.09, wide: 1 - hop * 0.05, tilt: 5, loud: 0.3 * easedBetween(0, 0.2, since), gaze: [0.85 - 0.85 * upAndDown(1.1, 1.25, 2.6, 2.8, at), 0.42] });
  return [moveHand(hands[0], -18 + wave, -7 - Math.abs(wave) * 0.3, raised), hands[1]];
}
function standCheering(pose, hands, { since, isLow }) {
  const jump = arch(0.25, 0.7, since) + arch(0.76, 1.03, since) * 0.4, lands = upAndDown(0.05, 0.18, 0.2, 0.28, since) + upAndDown(0.68, 0.72, 0.74, 0.84, since), raised = upAndDown(0.12, 0.32, 1.5, 1.85, since), away = jump * 0.16;
  Object.assign(pose, { away: pose.away + away, wide: 1 + lands * 0.12 - jump * 0.04, tall: 1 - lands * 0.13 + jump * 0.08, tilt: since > 0.1 && since < 1.05 ? Math.sin((since - 0.1) * 6) * 5 : 0, turned: SPIN_TURNS * easedBetween(...PARTY_TURNS, since), gaze: [0, 0.3], blink: 0.86 * upAndDown(0.15, 0.3, 1.7, 1.9, since) });
  return hands.map((hand, side) => moveHand(hand, (side ? 17 : -17) * (1 + Math.sin(since * 15) * 0.07), -8 + (isLow ? -1 : 1) * away * 54, raised));
}
/* how much of what he works on is there: it comes in as he begins and is put away after the party */
function shareShown({ moment, before, since }) {
  if (moment === 'work' && !before) return popsIn(since / STARTS_IN);
  return moment === 'done' ? 1 - easedBetween(PUTS_AWAY_AT, PUTS_AWAY_AT + 0.35, since) : 1;
}
function lidOpen({ moment, before, since }) {
  if (moment === 'work') return before === 'work' ? 1 : before ? between(0.6, 1, easedBetween(0, 0.3, since)) : easedBetween(0.15, 0.55, since);
  return moment === 'done' ? 1 - easedBetween(0, 0.25, since) : between(1, 0.6, easedBetween(0, 0.3, since));
}
function sceneAt(name, { moment, before, since, agent, edge, isLow }) {
  const scene = WORK_SCENES[name], pose = STANDS(), began = moment === 'work' ? since - STARTS_IN : -1, isThere = began > 0;
  if (!scene && moment === 'work') return { pose, back: '', front: '' };
  const thinks = isThere && scene?.types ? thinksAt(began) : 0, isBusy = isThere && !thinks, share = scene ? shareShown({ moment, before, since }) : 0;
  const seen = { time: since, since, strokes: isThere ? strokesBy(began) : 0, isBusy, isAsking: moment === 'ask', open: lidOpen({ moment, before, since }), agent, edge };
  let hands = scene ? scene.hands(seen) : HANDS_FREE, said = '', back = '';
  if (scene) { pose.away = (isLow ? 1 : -1) * scene.lifts * share; pose.across = (scene.across ?? 0) * share }
  if (moment === 'work') standAtWork(pose, scene, seen, thinks);
  if (thinks) hands = [hands[0], moveHand(hands[1], scene.thinksWith[0], scene.thinksWith[1] + Math.sin(since * CHIN_SWAYS), thinks)];
  if (moment === 'wait') pose.gaze = [0.6, 0];
  if (moment === 'ask') { hands = standCalling(pose, hands, seen); said = markDrawn(since, popsIn(since / 0.3)) }
  if (moment === 'done') { hands = standCheering(pose, hands, { since, isLow }); back = confettiDrawn((since - 0.32) / 0.85) }
  // Without anything to hold, only the hands come and go.
  const handsShown = scene ? Math.min(1, share) : moment === 'ask' ? easedBetween(0, 0.2, since) : upAndDown(0.1, 0.3, 1.5, 1.85, since);
  const held = share > 0.01 ? `<g transform="translate(0 ${inShort(16 * (1 - share) + 7 * (1 - share))}) scale(${inShort(share)})">${scene.draw({ ...seen, hands })}</g>` : '';
  return { pose, back, front: held + (handsShown > 0.01 ? `<g opacity="${inShort(handsShown)}">${hands.map(handDrawn).join('')}</g>` : '') + said };
}

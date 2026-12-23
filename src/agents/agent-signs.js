/* What moves beside an agent's logo while it works, each as in its own program. The logo itself stays still. */

const AGENT_SIGNS = { claude: 'nodes', codex: 'dots', copilot: 'arc', grok: 'dots', antigravity: 'squares' };
/* a light that goes through the words */
const SHINING_AGENTS = ['codex', 'copilot'];

/* Every path is told in tenths of a second, so the smoothness the user picked (motion.js) divides each of them. */
const evenly = (parts, look) => Array.from({ length: parts + 1 }, (_, i) => `${+(i / parts * 100).toFixed(3)}%{${look(i / parts)}}`).join('');

/* Claude: three balls on a ring that also leans, so they cross and part again */
const BALLS = [1.25, 0.95, 0.7], BALL_SHARE = 0.28, RING_SHARE = 0.42, LEAN = 0.75, NODE_TENTHS = 36;
function ballAt(ball, share) {
  const time = share * 2 * Math.PI, angle = time + ball * 2 * Math.PI / BALLS.length, depth = Math.sin(angle), reach = RING_SHARE / BALL_SHARE * 100;
  return `transform:translate(${(reach * Math.cos(angle)).toFixed(1)}%,${(reach * depth * Math.sin(time * 2) * LEAN).toFixed(1)}%) scale(${(BALLS[ball] * (1 + depth * 0.18)).toFixed(3)})`;
}
/* where the balls stand for who asked Windows for less motion */
const STILL_AT = 0.12;

/* Codex and Grok: the ten characters their terminals go through. The lowest bits of each say which of six dots are lit. */
const DOT_FRAMES = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏', DOTS = [0, 1, 2, 3, 4, 5], UNLIT = 0.16;
const dotLight = (dot, frame) => (DOT_FRAMES.codePointAt(frame % DOT_FRAMES.length) - 0x2800) >> dot & 1 ? 1 : UNLIT;

const ARC_TENTHS = 15, SQUARES = [[8, 8], [56, 8], [56, 56], [8, 56]], SQUARE_STEP_S = 0.3;
const signPaths = () => [
  ...BALLS.map((_, ball) => `@keyframes ball${ball}{${evenly(NODE_TENTHS, share => ballAt(ball, share))}}`),
  ...DOTS.map(dot => `@keyframes dot${dot}{${evenly(DOT_FRAMES.length, share => `opacity:${dotLight(dot, Math.round(share * DOT_FRAMES.length))}`)}}`),
  `@keyframes arc{${evenly(ARC_TENTHS, share => `transform:rotate(${Math.round(share * 360)}deg)`)}}`
].join('\n');
document.head.append(Object.assign(document.createElement('style'), { textContent: signPaths() }));

const SIGN_PARTS = {
  nodes: () => BALLS.map((_, ball) => `<b style="--path:ball${ball};${ballAt(ball, STILL_AT)}"></b>`).join(''),
  dots: () => DOTS.map(dot => `<b style="--path:dot${dot};opacity:${dotLight(dot, 0)};left:${dot < 3 ? 22 : 58}%;top:${10 + dot % 3 * 30}%"></b>`).join(''),
  arc: () => '',
  squares: () => SQUARES.map(([x, y], i) => `<b style="left:${x}%;top:${y}%;animation-delay:${(i * SQUARE_STEP_S).toFixed(1)}s"></b>`).join('')
};
const agentSign = agent => `<span class="sign ${AGENT_SIGNS[agent]} of-${agent}">${SIGN_PARTS[AGENT_SIGNS[agent]]()}</span>`;
const busyDot = agent => `<i class="busy of-${agent}"></i>`;
const shineOf = agent => SHINING_AGENTS.includes(agent) ? ' shine' : '';

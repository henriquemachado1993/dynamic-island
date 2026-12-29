/* Talking to Rick: the microphone opens with a click, stays open while the conversation goes on, and closes by itself.
   What is heard is written down on this computer (src-tauri/src/rick/voice) and treated as if it had been typed. */

cfg.rick.voice = { minutes: 2, speaks: true, pace: 'normal', interrupts: 'headphones', ...cfg.rick.voice };
const saveRickVoice = change => saveRick({ voice: { ...cfg.rick.voice, ...change } });

/* null with the microphone closed, or { stage: 'opening' | 'listening' | 'hearing' | 'writing' | 'speaking', closesAt, hint } */
let rickEars = null;
/* { is_here, speaks: ['pt-BR'], megabytes } from Rust; `took` is what the last opening measured, in ms */
let rickVoice = null, voiceTook = load('rickvoicetook', null), voiceBroken = '';
const localesKnown = () => Object.keys(LANGUAGES).map(localeOf);
async function readRickVoice() { rickVoice = await invoke('rick_voice', { languages: localesKnown(), chosen: speechChosen() }) ?? null; draw() }
/* one the island is not written in is only known by trying */
const speaksIn = language => !!rickVoice && (rickVoice.speaks.includes(language) || !localesKnown().includes(language));
const lacksVoice = () => !!rickVoice && !speaksIn(locale());

const TURNS_COMPUTER_OFF = ['computer.restart', 'computer.shutdown'];
/* a voice may come from the television, so what matters most needs the hand */
const needsClick = ({ items, isDeleting, isRunning, isPressing, isComing, startsAt }) => isDeleting || isRunning || isPressing || !!isComing || !!startsAt || items.some(({ name }) => TURNS_COMPUTER_OFF.includes(name));
/* a text may hide orders, so a yes to what comes after one is said to him by name */
const howToAnswer = ask => ask.isComing ? 'rick.voice_cancel' : needsClick(ask) ? 'rick.voice_click' : ask.hasReadOutside ? 'rick.voice_permit' : 'rick.voice_yes_or_no';

/* Opening and closing reach Rust one at a time, in the order they were asked for: a quick close and open would leave the
   microphone open with the island saying that it is closed. */
let lastEarsOrder = Promise.resolve();
const orderEars = give => lastEarsOrder = lastEarsOrder.then(give, give);

/* `byKeys`: opened by the shortcut, perhaps with a game over the island, so sounds say what the screen would */
async function openEars(byKeys = false) {
  if (rickEars) return;
  const opening = rickEars = { stage: 'opening', closesAt: 0, hint: '', byKeys }; voiceBroken = ''; hearsHimself = false;
  draw();
  wakeRick(); wakeHunch();
  // Closed again before its turn, it does not open.
  const isOpen = await orderEars(() => rickEars !== opening || invoke('rick_listen', { minutes: cfg.rick.voice.minutes, pace: cfg.rick.voice.pace, language: locale(), chosen: speechChosen() }));
  if (!isOpen && rickEars === opening) { rickEars = null; await readRickVoice() }
}
const cueEars = what => { if (rickEars?.byKeys) playCue(what) };
function closeEars() { dropJoining(); cueEars('off'); rickEars = null; sleepHunch(); invoke('rick_quiet'); orderEars(() => invoke('rick_deaf')); leaveEmptyRick() }
/* Words he could not use may come from someone else in the room, so with the island closed they do not open it. */
const hintEars = (text, isForHim = false) => { if (rickEars) rickEars.hint = text; cueEars('unclear'); if (isForHim && !S.exp) showRick() };

/* an order that needs no AI is done at once, and shown like any other answer */
async function doSpoken(text, { name, input }) {
  if (name === 'memory.keep') { tellOrder(text, { name, input }); return rememberAtOnce(text, input, true) }
  const { icon, says, run } = ISLAND_ACTIONS[name], [what, detail] = says(input);
  const undo = await run(input);
  beginTalk({ text, stage: 'done', by: '', acts: [{ icon, what, detail, undo }], ask: null, doneAt: Date.now(), told: { say: '', by: '', refused: false, fail: null } });
  threadToEnd();
  tellOrder(text, { name, input });
  if (name !== 'tab.open') showRick();
  // With a game over the island, only a sound tells that it was done.
  if (S.covered) cueEars('done');
}
function answerAloud(answer, heard) {
  const { ticket } = rickTalk.ask;
  // The lock of the buttons is for clicks. A no is good at any moment, even with the question put away.
  if (answer === 'no') return answerRick(false);
  if (needsClick(rickTalk.ask) || !wasTold(rickTalk.ask)) return hintEars(tr('rick.voice_click'));
  if (rickTalk.ask.hasReadOutside && !permitsByName(heard)) return hintEars(tr('rick.voice_permit'));
  // Put away by a click elsewhere, the question comes back to be seen before a yes to it counts.
  if (S.exp !== 'rick' && !S.covered) { if (S.note?.k === 'rickask') next(); showRick(); return hintEars(tr(howToAnswer(rickTalk.ask))) }
  A.rickanswer(`${ticket},allow`);
  // A list that was not read to the end still waits.
  if (rickTalk.ask?.ticket === ticket) hintEars(tr('ask.read_first'));
}
/* The words of a reminder or a note are free, so a second request said with it would become part of its name. */
const FREE_WORDS = ['reminder.create', 'note.create'], JOINS_REQUESTS = /\s(?:e|and)\s/i;
const mayBeTwoRequests = (text, { name }) => (FREE_WORDS.includes(name) && JOINS_REQUESTS.test(text)) || SECOND_REQUEST.test(` ${plainSentence(text)} `);
async function takeSpoken(heard) {
  if (onlyCalled(heard)) return hintEars(tr('rick.voice_yes'), true);
  const text = cleanSpeech(heard), answer = spokenAnswer(text);
  if (!text) return hintEars(tr('rick.voice_unclear'));
  if (rickTalk?.ask) return answer ? answerAloud(answer, heard) : hintEars(tr(howToAnswer(rickTalk.ask)));
  if (rickBusy()) return answer === 'no' ? A.rickstop() : isJoining ? joinRequest(text) : hintEars(tr('rick.voice_wait'));
  if (answer === 'no') return closeEars();
  if (answer === 'yes') return;
  if (asksToRead(text)) return void readMore();
  const order = readCommand(text);
  if (order?.name && !order.fixed && !whyNot(order) && !(rickReady() && mayBeTwoRequests(text, order))) return doSpoken(text, order);
  return askHereFirst(text, true);
}

/* Said only when he was spoken to, never over a meeting, and over a full screen only if that is where he was called. */
const maySpeak = (language = locale()) => !!rickEars && cfg.rick.voice.speaks && speaksIn(language) && (!S.covered || rickEars.byKeys) && !sys?.mic_app;
/* a yes to what was neither seen nor heard is not a yes */
const wasTold = ask => !S.covered || !!ask.isSaid;
async function askAloud(ask) {
  if (!rickEars?.byKeys || !S.covered) return;
  if (!maySpeak()) return cueEars('ask');
  const what = ask.items.map(lookOf).map(({ what, detail, rows }) => [what, detail, ...rows.map(([name]) => name)].filter(Boolean).join(', ')).join('. ');
  // Heard to the end, or a yes to it would be worth nothing.
  await sayAloud(`${what}. ${tr(howToAnswer(ask))}`, false);
  // The text of a file is not said, and what was only named is not approved without being seen.
  ask.isSaid = !ask.items.some(asked => lookOf(asked).whole.length);
}
/* "Vou mover 3 itens, para Documentos. Diga cancela se não quiser." Returns whether the user knows: heard to the end, or on
   the screen with nothing over the island. */
async function tellWhatComes(ask) {
  const named = ask.items.map(asked => { const { what, detail } = lookOf(asked); return [what, detail].filter(Boolean).join(', ') }), [first] = named;
  // Only what is done to the computer is named by a verb.
  const isVerb = named.length === 1 && ask.items[0].name in COMPUTER_ACTIONS;
  const text = isVerb ? tr('rick.will', { what: first[0].toLowerCase() + first.slice(1) }) : tr('rick.will_do', { what: named.join('. ') });
  if (maySpeak() && await sayAloud(`${text}. ${tr('rick.voice_cancel')}.`, false) != null) return ask.isSaid = true;
  if (S.covered) cueEars('ask');
  return !S.covered;
}
/* What each part of the last answer took, in ms, for the Voice page: { heard, ai, voice }. A question in the middle, or
   going on speaking, waits for the user, so it is not counted. */
let voiceTimes = load('rickvoicetimes', null), heardIn = 0;
/* He answers in the language he was spoken to, and what the island says for him is in its own. */
const languageOfAnswer = ({ say, language }) => say && language ? localeOf(language) : locale();
async function tellAloud(talk) {
  const heard = heardIn, voice = await sayAloud(rickWords(talk.told), true, languageOfAnswer(talk.told));
  if (voice == null || talk.wasAsked || talk.wasJoined || talk.told.fail) return;
  voiceTimes = { heard, ai: talk.aiTook, voice }; store('rickvoicetimes', voiceTimes);
}
/* one thing at a time: the answer may come while he still says that it takes long */
let lastSaid = Promise.resolve();
function sayAloud(text, mayInterrupt = true, language = locale()) {
  const say = () => sayNow(text, mayInterrupt, language);
  return lastSaid = lastSaid.then(say, say);
}
async function sayNow(text, mayInterrupt, language) {
  if (!text || !rickEars) return;
  if (!maySpeak(language)) return cueEars('done');
  rickEars.stage = 'speaking'; saidOverSpeakers = mayInterrupt ? text : ''; draw();
  const beganIn = await invoke('rick_say', { text, language, chosen: speechChosen(), speed: speechSpeed(), interrupts: mayInterrupt ? interruptsNow() : 'never', names: namesToSay(language) });
  saidOverSpeakers = ''; isRickPaused = false;
  if (rickEars?.stage === 'speaking') rickEars.stage = 'listening';
  draw();
  return beganIn;
}

const HEARD_FROM_EARS = {
  ready({ took }) { voiceTook = took; store('rickvoicetook', took); if (rickEars) { rickEars.stage = 'listening'; cueEars('on') } },
  // After a long silence his AI was let go, so it opens again while the user speaks.
  speaking() { pauseRick(); Object.assign(rickEars, { stage: 'hearing', hint: '', closesAt: 0 }); wakeRick(); wakeHunch(); startJoining() },
  noise() { rickEars.stage = 'listening'; letRickGoOn(); dropJoining() },
  writing() { rickEars.stage = 'writing' },
  async said({ text, waited }) { rickEars.stage = 'listening'; heardIn = waited; if (takesTheFloor(text)) await takeSpoken(text); dropJoining() },
  closing({ seconds }) { rickEars.closesAt = Date.now() + seconds * 1000; countEarsDown() },
  stays() { rickEars.closesAt = 0 },
  no_microphone() { hintEars(tr('rick.voice_no_microphone'), true) },
  broken({ why }) { console.error('rick voice', why); voiceBroken = tr('rick.voice_broken'); showVoicePage() },
  closed() { dropJoining(); cueEars('off'); rickEars = null; sleepHunch(); leaveEmptyRick() }
};
const WITHOUT_EARS = ['ready', 'broken', 'closed', 'fetching'];
listen('rick-voice', async told => {
  // Ten times a second while someone speaks: only the ball changes.
  if (told.kind === 'loudness') return hearLoudness(told.loud);
  if (!rickEars && !WITHOUT_EARS.includes(told.kind)) return;
  await HEARD_FROM_EARS[told.kind]?.(told);
  draw();
});
const earsSecondsLeft = () => Math.max(0, Math.ceil((rickEars.closesAt - Date.now()) / 1000));
function countEarsDown() { setTimeout(() => { if (rickEars?.closesAt) { draw(); countEarsDown() } }, 1000) }

/* ---------- how it is shown ---------- */
/* what can be said now, while nothing is being heard */
const mayBeSaid = () => tr(rickTalk?.ask ? howToAnswer(rickTalk.ask) : rickBusy() ? 'rick.voice_wait' : 'rick.voice_listening');
const earsText = () => rickEars.stage !== 'listening' ? tr('rick.voice_' + rickEars.stage) : rickEars.hint || (rickEars.closesAt ? tr('rick.voice_closing', { n: earsSecondsLeft() }) : mayBeSaid());
const earsLine = () => rickEars ? `<small class="ears" role="status">${I('mic')}${esc(earsText())}</small>` : '';

const showVoicePage = () => openRickPart('rickhear');
const talkByKeys = () => A.rickears(true);
A.rickears = async byKeys => {
  if (rickEars) return closeEars();
  if (!cfg.rick.on) return;
  if (!rickVoice) await readRickVoice();
  if (!rickVoice?.is_here) { showVoicePage(); return draw() }
  showRick();
  openEars(byKeys === true);
  draw();
};

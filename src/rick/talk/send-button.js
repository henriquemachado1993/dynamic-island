/* Beside the line that is typed to Rick: the microphone while it is empty, and an arrow that sends once there is something
   to send. A sum keeps the microphone, because its answer is already below. */

P.send = '<path d="M12 19V5.500M6 11l6-6 6 6"/>';
function hasToSend(text) {
  if (!text.trim()) return false;
  const order = typedCommand(text);
  return order ? !order.needs && !whyNot(order) : !answerTo(text) && (rickReady() || answersAlone(text));
}
const talkOrSend = () => hasToSend(question) ? bt('sendtyped', 'send', tr('rick.send'), 'sm send') : speakButton();
/* the line is not drawn again while it is typed in, so only the button changes */
function swapSendButton() {
  const button = view?.querySelector('.ask-line :is([data-do=rickears],[data-do=sendtyped])'), isSending = hasToSend(question);
  if (!button || (button.dataset.do === 'sendtyped') === isSending) return;
  button.outerHTML = talkOrSend();
  view.querySelector('.ask-line [data-do=sendtyped]')?.classList.add('arrives');
}
/* the same as Enter */
A.sendtyped = () => { copyAnswer() };

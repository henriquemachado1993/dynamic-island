/* Each view is as wide as what it shows needs. */

const TAB_WIDTHS = {
  claude: () => CARD_WIDTH,
  msgs: () => cfg.chats.on && heardChats().length ? 580 : 460,
  weather: () => !forecastInView() ? 460 : S.wholeWeather ? 780 : 540,
  shelf: () => shelf.length ? 540 : 460,
  clip: () => clips.length + pins.length ? 540 : 460,
  notes: () => 560,
  sys: () => 520
};
const CARD_WIDTH = 640;
/* conversations get as much room as the screen can spare */
const panelWidth = () => Math.min(1160, Math.floor((Math.min(screen.availWidth, innerWidth) - 60) / cfg.size));
const panelHeight = () => Math.max(260, Math.min(520, Math.floor(Math.min(screen.availHeight, innerHeight) / cfg.size) - 250));
const tabWidth = () => TAB_WIDTHS[S.tab]?.() ?? 460;
const askWidth = ({ detail }) => detail.length > 60 || detail.includes('\n') ? 680 : 560;

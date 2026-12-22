/* Everything is defined: start. */
apply();
draw();
place();
invoke('autostart', {}).then(v => auto = !!v);
control('hello');
register(cfg.keys).then(ok => { if (!ok && cfg.keys) S.keyFail = `${esc(cfg.keys.label)} já é de outro app. Escolha outro atalho.` });
loadWeather();
// The first reading may arrive before the page listens.
setTimeout(askUsage, 1500);

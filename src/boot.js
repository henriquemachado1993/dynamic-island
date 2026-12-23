/* Everything is defined: start. */
apply();
draw();
areaChanges();
place();
invoke('autostart', {}).then(v => auto = !!v);
invoke('agent_hooks', {}).then(on => { S.hooksOn = !!on; followAgents() });
if (cfg.chats.on) readChats();
control('hello');
invoke('hardware');
readOutputs();
if (cfg.power) switchPower();
register(cfg.keys).then(ok => { if (!ok && cfg.keys) S.keyFail = ['keys.taken', cfg.keys.label] });
loadWeather();
lookAtReminders();
startWarnings();
startUpdates();
// The first reading may arrive before the page listens.
setTimeout(askUsage, 1500);
setTimeout(askGithub, 1500);
askFirstUse();

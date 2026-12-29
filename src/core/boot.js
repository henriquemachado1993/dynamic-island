/* Everything is defined: start. */
apply();
draw();
areaChanges();
place();
invoke('autostart', {}).then(v => auto = !!v);
invoke('agent_hooks', { agent: 'claude' }).then(on => { S.hooksOn = !!on; followAgents() });
invoke('agent_hooks', { agent: 'codex' }).then(on => { S.codexHooks = !!on });
if (cfg.chats.on) readChats();
control('hello');
invoke('hardware');
readOutputs();
if (cfg.power) switchPower();
registerAll();
recoverRecording();
goOnInstalling();
loadWeather();
lookAtReminders();
startWarnings();
startUpdates();
// The first reading may arrive before the page listens.
setTimeout(askUsage, 1500);
setTimeout(askGithub, 1500);
askFirstUse();

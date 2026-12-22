/* Everything is defined: start. */
apply();
draw();
place();
invoke('autostart', {}).then(v => auto = !!v);
control('hello');
loadWeather();
// The first reading may arrive before the page listens.
setTimeout(askUsage, 1500);

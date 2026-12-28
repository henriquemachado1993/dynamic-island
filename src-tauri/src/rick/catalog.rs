//! Everything Rick can do: a closed list. What is not here does not exist for the AI, whatever it answers. The kind of
//! each action is written here, so no AI chooses how much permission it needs.

use super::memories::Learned;
use super::actions::KINDS;
use serde_json::{json, Map, Value};

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Kind {
    /// Only looks at something.
    See,
    /// Easy to undo.
    Do,
    /// Makes files or changes where they are, never what is in them.
    File,
    /// Gets in the way of the user, or changes what they wrote.
    Sensitive,
    /// Turns the computer off, with everything that is open in it.
    Power,
    /// Something of the user goes away.
    Delete,
    /// A button in the window of the user that buys, sends, publishes or deletes. Only found out by looking at it.
    Press,
    /// Does whatever is written in it, and nothing here can take it back.
    Run,
}

/// Who wrote what an action brings back. It could hide orders, more in a whole text than in the name of a file.
#[derive(Clone, Copy, PartialEq, PartialOrd, Debug, Default)]
pub enum Source {
    #[default]
    Own,
    Names,
    Texts,
}

#[derive(Clone, Copy)]
enum Field {
    Percent,
    Minutes,
    Seconds,
    /// The number of a pull request or of a port.
    Number,
    /// From 0 to 23.
    Hour,
    Switch,
    Text,
    /// All that is written in a file. How much fits depends on the AI, so it is checked later (`too_long`).
    Whole,
    /// What takes the place of a piece of a file: nothing, to take it out.
    Piece,
    /// How many letters to skip.
    Letters,
    /// Where a file is, as files.find gives it.
    Path,
    Paths,
    Days,
    /// Local time, as 2026-12-24T09:00.
    Time,
    OneOf(&'static [&'static str]),
    /// An object of JSON written as text, because its form is only known by another system.
    Json,
}

pub struct Action {
    pub name: &'static str,
    pub kind: Kind,
    pub source: Source,
    about: &'static str,
    fields: &'static [(&'static str, Field, bool)],
}

const NEEDED: bool = true;
const OPTIONAL: bool = false;
const TABS: &[&str] = &["now", "weather", "focus", "remind", "notes", "claude", "shelf", "clip", "sys", "set", "msgs", "github"];
const REPEATS: &[&str] = &["", "daily", "workdays", "weekly", "monthly", "yearly"];
const LEVELS: &[&str] = &["normal", "attention", "urgent"];
/// The ones of `src/island/themes.js`: a test keeps both the same.
const THEMES: &[&str] = &["dark", "light", "graphite", "midnight", "forest", "wine", "mist", "lilac"];
const SYSTEM_PARTS: &[&str] = &["computer", "sound", "internet", "devices", "ports", "island", "settings"];
/// After the first five, the notices, as in `NOTICES` of `src/settings/settings.js`.
const SETTINGS: &[&str] = &["keep_notices_in_full_screen", "power_by_itself", "timer_sound", "reminder_sound", "answer_time", "vol", "output", "caps", "charge", "battery", "bt", "plugged", "unplugged", "padlow", "fulldrive", "internet", "restart", "update", "downloaded", "limit", "message", "ask", "attention", "agentdone", "review", "cifailed", "mention", "rain", "tdone", "remind"];
const AGENTS: &[&str] = &["claude", "codex", "copilot", "grok", "antigravity"];

const fn action(name: &'static str, kind: Kind, about: &'static str, fields: &'static [(&'static str, Field, bool)]) -> Action {
    Action { name, kind, source: Source::Own, about, fields }
}
const fn names(name: &'static str, kind: Kind, about: &'static str, fields: &'static [(&'static str, Field, bool)]) -> Action {
    Action { name, kind, source: Source::Names, about, fields }
}
const fn texts(name: &'static str, kind: Kind, about: &'static str, fields: &'static [(&'static str, Field, bool)]) -> Action {
    Action { name, kind, source: Source::Texts, about, fields }
}

pub const ACTIONS: &[Action] = &[
    // Names of timers and titles of reminders may have been taken from a file by him, in another conversation.
    names("island.look", Kind::See, "battery of the computer, timers with their ids, volume, brightness, Wi-Fi, Bluetooth and the weather now in the main city", &[]),
    names("reminders.list", Kind::See, "the pending reminders with their ids, or the ones already done", &[("which", Field::OneOf(&["pending", "done"]), OPTIONAL)]),
    texts("notes.search", Kind::See, "notes that have these words, or the newest ones when words is null, with their ids", &[("words", Field::Text, OPTIONAL)]),
    action("talk.find", Kind::See, "what was said on other days, by words, by day such as 2026-12-24, or both", &[("words", Field::Text, OPTIONAL), ("day", Field::Text, OPTIONAL)]),
    texts("music.look", Kind::See, "what is playing", &[]),
    names("system.look", Kind::See, "computer: processor, memory, graphics card; sound: outputs and volume of each program; devices: free space of the drives, and what is connected; ports: what runs on each port; island: what the island and you take; settings: power plan, quiet hours, notices, games", &[("part", Field::OneOf(SYSTEM_PARTS), NEEDED)]),
    action("weather.look", Kind::See, "the weather of any city: now, next hours, 10 days, rain, air, UV, sun and moon; name is null for the main city of the user", &[("name", Field::Text, OPTIONAL)]),
    // Anyone may choose the name they write with, and only the first word of it comes.
    names("messages.look", Kind::See, "who wrote to the user in WhatsApp and other chats, and how many messages, without what they say", &[]),
    names("agents.look", Kind::See, "the coding agents: what is left of each limit and when it renews, and which are working, waiting or finished", &[]),
    // Titles are written by whoever opens them.
    texts("github.look", Kind::See, "the user's pull requests with their checks, reviews waiting for the user and notifications", &[]),
    names("files.find", Kind::See, "files and folders by name, the newest first; days is how recent, 2 for yesterday; a folder alone lists what is in it", &[("words", Field::Text, OPTIONAL), ("kind", Field::OneOf(KINDS), OPTIONAL), ("folder", Field::Path, OPTIONAL), ("days", Field::Days, OPTIONAL), ("order", Field::OneOf(&["newest", "biggest"]), OPTIONAL)]),
    action("windows.list", Kind::See, "programs with a window open now", &[]),
    texts("screen.look", Kind::See, "what can be clicked in the window in front, numbered; only for a request about the screen", &[]),
    action("timer.create", Kind::Do, "start a timer", &[("seconds", Field::Seconds, NEEDED), ("name", Field::Text, OPTIONAL)]),
    action("pomodoro.start", Kind::Do, "start focus and rest cycles, usually 25 and 5", &[("work", Field::Minutes, NEEDED), ("rest", Field::Minutes, NEEDED)]),
    action("stopwatch.start", Kind::Do, "start a stopwatch that counts up; for a given time use timer.create", &[]),
    action("reminder.create", Kind::Do, "remind the user of something; title only with words the user said, morning is 09:00", &[("title", Field::Text, NEEDED), ("when", Field::Time, OPTIONAL), ("repeat", Field::OneOf(REPEATS), OPTIONAL), ("level", Field::OneOf(LEVELS), OPTIONAL)]),
    action("reminder.finish", Kind::Do, "mark a reminder as done", &[("id", Field::Text, NEEDED)]),
    action("note.create", Kind::Do, "write a note", &[("text", Field::Text, NEEDED)]),
    action("volume.set", Kind::Do, "volume of the computer", &[("percent", Field::Percent, NEEDED)]),
    action("sound.mute", Kind::Do, "silence the computer or bring the sound back", &[("on", Field::Switch, NEEDED)]),
    action("brightness.set", Kind::Do, "brightness of every screen", &[("percent", Field::Percent, NEEDED)]),
    action("music.play", Kind::Do, "play (on) or pause the music", &[("on", Field::Switch, NEEDED)]),
    action("music.next", Kind::Do, "next song", &[]),
    action("music.previous", Kind::Do, "previous song", &[]),
    action("microphone.switch", Kind::Do, "turn the microphone on or off", &[("on", Field::Switch, NEEDED)]),
    action("awake.switch", Kind::Do, "keep the computer from sleeping", &[("on", Field::Switch, NEEDED)]),
    action("tab.open", Kind::Do, "show a tab; focus has the timers, claude the AI agents, shelf the files, clip what was copied", &[("tab", Field::OneOf(TABS), NEEDED)]),
    action("timer.change", Kind::Do, "pause a timer, let it go on, end it or add seconds to it; timer is its id or name, or null for the only one", &[("timer", Field::Text, OPTIONAL), ("change", Field::OneOf(&["pause", "resume", "cancel", "add"]), NEEDED), ("seconds", Field::Seconds, OPTIONAL)]),
    action("reminder.putoff", Kind::Do, "put a reminder off until later", &[("id", Field::Text, NEEDED), ("when", Field::Time, NEEDED)]),
    action("reminder.reopen", Kind::Do, "make a done reminder pending again", &[("id", Field::Text, NEEDED)]),
    action("note.change", Kind::Do, "change a piece of a note: old is the piece exactly as it is there and new takes its place, or old null to add new at the end", &[("id", Field::Text, NEEDED), ("old", Field::Text, OPTIONAL), ("new", Field::Piece, NEEDED)]),
    action("note.pin", Kind::Do, "pin or unpin a note", &[("id", Field::Text, NEEDED), ("on", Field::Switch, NEEDED)]),
    action("sound.output", Kind::Do, "make the sound come out of another device", &[("name", Field::Text, NEEDED)]),
    action("app.volume", Kind::Do, "volume of one program that is making sound", &[("app", Field::Text, NEEDED), ("percent", Field::Percent, NEEDED)]),
    action("speed.test", Kind::Do, "measure the internet speed; the island tells the result later", &[]),
    action("port.open", Kind::Do, "open a port of system.look in the browser", &[("port", Field::Number, NEEDED)]),
    action("model.free", Kind::Do, "take the Ollama model out of the memory", &[]),
    action("power.plan", Kind::Do, "power plan of the computer", &[("plan", Field::OneOf(&["ultimate", "high", "balanced", "saver"]), NEEDED)]),
    action("setting.switch", Kind::Do, "turn on or off a setting, or the notice of that name; answer_time is the ping of the internet page", &[("setting", Field::OneOf(SETTINGS), NEEDED), ("on", Field::Switch, NEEDED)]),
    action("quiet.set", Kind::Do, "quiet hours, when notices wait", &[("on", Field::Switch, NEEDED), ("from", Field::Hour, OPTIONAL), ("to", Field::Hour, OPTIONAL)]),
    action("game.break", Kind::Do, "remind of a break in games every so many minutes, 0 for never", &[("minutes", Field::OneOf(&["0", "60", "90", "120"]), NEEDED)]),
    action("theme.set", Kind::Do, "change the colors of the island", &[("theme", Field::OneOf(THEMES), NEEDED)]),
    action("city.add", Kind::Do, "follow the weather of one more city", &[("name", Field::Text, NEEDED)]),
    action("city.main", Kind::Do, "make a city the main one of the weather", &[("name", Field::Text, NEEDED)]),
    action("city.remove", Kind::Do, "take a city out of the weather", &[("name", Field::Text, NEEDED)]),
    action("messages.read", Kind::Do, "read the messages of someone to the user, or the newest when name is null; the island itself shows and says them after your answer and you never get the text, so leave say empty", &[("name", Field::Text, OPTIONAL)]),
    action("agent.open", Kind::Do, "show the conversation of a coding agent in the island", &[("agent", Field::OneOf(AGENTS), NEEDED), ("project", Field::Text, OPTIONAL)]),
    action("github.open", Kind::Do, "open in the browser a pull request or notification of github.look", &[("number", Field::Number, NEEDED), ("repository", Field::Text, OPTIONAL)]),
    action("github.read", Kind::Do, "mark a notification of GitHub as read, by its id in github.look", &[("id", Field::Text, NEEDED)]),
    action("github.rerun", Kind::Do, "run the failed checks of a pull request of the user again", &[("number", Field::Number, NEEDED), ("repository", Field::Text, OPTIONAL)]),
    action("screen.lock", Kind::Do, "lock the computer", &[]),
    action("photo.take", Kind::Do, "take a picture of the screen", &[]),
    action("memory.keep", Kind::Do, "remember a fact or preference for good, only when the user asks you to remember it as something about them, not as a reminder; replaces is the id of the remembered fact it corrects", &[("text", Field::Text, NEEDED), ("replaces", Field::Text, OPTIONAL)]),
    action("file.open", Kind::Do, "open a document or a folder for the user to see", &[("path", Field::Path, NEEDED)]),
    action("program.open", Kind::Do, "open an installed program or game by its name", &[("name", Field::Text, NEEDED)]),
    action("site.open", Kind::Do, "open a page of the web, or a search as https://www.google.com/search?q=words", &[("address", Field::Text, NEEDED)]),
    action("screen.click", Kind::Do, "click a thing of screen.look; name is its whole line, with the number", &[("name", Field::Text, NEEDED)]),
    action("program.show", Kind::Do, "bring the window of a program that is already open to the front", &[("name", Field::Text, NEEDED)]),
    action("program.minimize", Kind::Do, "minimize the windows of a program, or every window when name is null", &[("name", Field::Text, OPTIONAL)]),
    action("folder.create", Kind::File, "make a folder", &[("path", Field::Path, NEEDED)]),
    action("file.create", Kind::File, "write a new file of text or a page, .txt, .md, .csv, .html, .css, .svg, .json, .xml or .yaml, or, only in the mode Unrestricted, a script .ps1, .bat, .cmd, .py or .js; text is the whole of it, complete, up to 20000 letters, and a page has its style and scripts inside; for something short the user wants noted use note.create", &[("path", Field::Path, NEEDED), ("text", Field::Whole, NEEDED)]),
    action("file.change", Kind::File, "change a piece of a file of text, a page or a script that exists: old is the piece exactly as it is in the file, long enough to be there only once, and new is what takes its place; read the file first unless you wrote it in this conversation", &[("path", Field::Path, NEEDED), ("old", Field::Whole, NEEDED), ("new", Field::Piece, NEEDED)]),
    action("file.move", Kind::File, "move files or folders into a folder, which is made if it does not exist", &[("paths", Field::Paths, NEEDED), ("folder", Field::Path, NEEDED)]),
    action("file.copy", Kind::File, "copy files or folders into a folder", &[("paths", Field::Paths, NEEDED), ("folder", Field::Path, NEEDED)]),
    action("file.rename", Kind::File, "give a file or folder another name", &[("path", Field::Path, NEEDED), ("name", Field::Text, NEEDED)]),
    texts("file.read", Kind::Sensitive, "read what is written in a text or Word file, to answer about it or to change it; when goes_on_from comes back there is more, and from continues there", &[("path", Field::Path, NEEDED), ("from", Field::Letters, OPTIONAL)]),
    action("program.close", Kind::Do, "close a program", &[("name", Field::Text, NEEDED)]),
    action("drive.eject", Kind::Sensitive, "take out a USB stick or an external disk safely, never to format or erase it; name is its letter or name", &[("name", Field::Text, NEEDED)]),
    action("port.stop", Kind::Sensitive, "end the program that uses a port of system.look", &[("port", Field::Number, NEEDED)]),
    action("computer.sleep", Kind::Sensitive, "put the computer to sleep", &[]),
    action("computer.restart", Kind::Power, "restart the computer", &[]),
    action("computer.shutdown", Kind::Power, "turn the computer off", &[]),
    action("radio.switch", Kind::Sensitive, "turn Wi-Fi or Bluetooth on or off", &[("radio", Field::OneOf(&["wifi", "bluetooth"]), NEEDED), ("on", Field::Switch, NEEDED)]),
    action("reminder.change", Kind::Do, "change the title or the time of a reminder", &[("id", Field::Text, NEEDED), ("title", Field::Text, OPTIONAL), ("when", Field::Time, OPTIONAL)]),
    names("connection.describe", Kind::See, "the fields of a use of another system, when they were not told", &[("use", Field::Text, NEEDED)]),
    // What it really counts as depends on the use (`connections`): this is for when nobody knows.
    texts("connection.use", Kind::Sensitive, "use another system the user connected; only with a use that was told to you", &[("use", Field::Text, NEEDED), ("fields", Field::Json, NEEDED)]),
    // What it writes back comes from outside, as the text of a file does.
    texts("script.run", Kind::Run, "run a script .ps1, .bat, .cmd, .py or .js that exists, without arguments, only in the mode Unrestricted and when the user asked for it to run; to do something no other action does, first write it with file.create, preferably .ps1", &[("path", Field::Path, NEEDED)]),
    action("reminder.delete", Kind::Delete, "delete a reminder", &[("id", Field::Text, NEEDED)]),
    action("note.delete", Kind::Delete, "delete a note", &[("id", Field::Text, NEEDED)]),
    action("file.delete", Kind::Delete, "send files or folders to the Recycle Bin", &[("paths", Field::Paths, NEEDED)]),
    action("memory.forget", Kind::Delete, "forget something remembered", &[("id", Field::Text, NEEDED)]),
];

/// Longer than any note someone dictates, and short enough to be read before allowing it.
const LONGEST_TEXT: usize = 2000;
const LONGEST_PATH: usize = 400;
const LONGEST_JSON: usize = 20_000;
/// All of them are shown before anything is done, so there cannot be too many to read.
const MOST_PATHS: usize = 50;
const MOST_ACTIONS: usize = 8;
const A_DAY: i64 = 86400;

/// Some models give the object itself.
fn object_in(value: &Value) -> Option<Value> {
    let read = match value { Value::String(text) if text.trim().is_empty() => json!({}), Value::String(text) if text.len() <= LONGEST_JSON => serde_json::from_str(text).ok()?, other => other.clone() };
    read.is_object().then_some(read)
}
fn is_local_time(text: &str) -> bool {
    let form = text.len() == 16 && text.bytes().enumerate().all(|(i, byte)| match i { 4 | 7 => byte == b'-', 10 => byte == b'T', 13 => byte == b':', _ => byte.is_ascii_digit() });
    let part = |from: usize| text[from..from + 2].parse::<u32>().unwrap_or(99);
    form && (1..=12).contains(&part(5)) && (1..=31).contains(&part(8)) && part(11) < 24 && part(14) < 60
}

impl Field {
    /// What the AI is told. Every field is always there, and null means it was not given: the only form all of them accept.
    fn schema(&self, is_needed: bool) -> Value {
        if matches!(self, Field::Paths) { return json!({ "type": "array", "items": { "type": "string" } }) }
        let kind = match self { Field::Percent | Field::Minutes | Field::Seconds | Field::Days | Field::Letters | Field::Number | Field::Hour => "integer", Field::Switch => "boolean", _ => "string" };
        if let Field::OneOf(choices) = self {
            let mut choices: Vec<Value> = choices.iter().map(|choice| json!(choice)).collect();
            if is_needed { return json!({ "type": "string", "enum": choices }) }
            choices.push(Value::Null);
            return json!({ "type": ["string", "null"], "enum": choices });
        }
        if is_needed { json!({ "type": kind }) } else { json!({ "type": [kind, "null"] }) }
    }

    /// The form of the value in words. Local models never see the schema: it only limits what they can write.
    fn form(&self) -> String {
        match self {
            Field::Percent => "0 to 100".into(),
            Field::Minutes => "minutes".into(),
            Field::Seconds => "number of seconds, an hour is 3600".into(),
            Field::Number => "number".into(),
            Field::Hour => "0 to 23".into(),
            Field::Switch => "true or false".into(),
            Field::Text => "text".into(),
            Field::Whole => "the whole text".into(),
            Field::Piece => "text, or '' for nothing".into(),
            Field::Letters => "number of letters".into(),
            Field::Json => "JSON object as text".into(),
            Field::Path => "path".into(),
            Field::Paths => "list of paths".into(),
            Field::Days => "number of days".into(),
            Field::Time => "YYYY-MM-DDTHH:MM".into(),
            Field::OneOf(choices) => choices.iter().filter(|choice| !choice.is_empty()).copied().collect::<Vec<_>>().join("|"),
        }
    }

    fn accepts(&self, value: &Value) -> bool {
        let is_path = |value: &Value| value.as_str().is_some_and(|text| !text.trim().is_empty() && text.chars().count() <= LONGEST_PATH);
        let within = |least, most| value.as_i64().is_some_and(|number| (least..=most).contains(&number));
        match self {
            Field::Percent => within(0, 100),
            Field::Minutes => within(1, 180),
            Field::Seconds => within(1, A_DAY),
            Field::Number => within(1, 10_000_000),
            Field::Hour => within(0, 23),
            Field::Switch => value.is_boolean(),
            Field::Json => object_in(value).is_some(),
            Field::Text => value.as_str().is_some_and(|text| !text.trim().is_empty() && text.chars().count() <= LONGEST_TEXT),
            Field::Whole => value.as_str().is_some_and(|text| !text.trim().is_empty()),
            Field::Piece => value.is_string(),
            Field::Letters => within(0, 10_000_000),
            Field::Path => is_path(value),
            Field::Paths => value.as_array().is_some_and(|paths| (1..=MOST_PATHS).contains(&paths.len()) && paths.iter().all(is_path)),
            Field::Days => within(1, 3650),
            Field::Time => value.as_str().is_some_and(is_local_time),
            Field::OneOf(choices) => value.as_str().is_some_and(|text| choices.contains(&text)),
        }
    }
}

impl Action {
    /// The AI has to hear what came back before it can answer.
    pub fn brings_something(&self) -> bool {
        self.kind == Kind::See || self.source != Source::Own
    }

    /// `names` are the actions with these same fields.
    fn schema(&self, names_alike: &[&str]) -> Value {
        let properties: Map<_, _> = self.fields.iter().map(|(name, field, is_needed)| (name.to_string(), field.schema(*is_needed))).collect();
        let names: Vec<_> = self.fields.iter().map(|(name, ..)| name).collect();
        json!({
            "type": "object", "additionalProperties": false, "required": ["name", "input"],
            "properties": { "name": { "type": "string", "enum": names_alike }, "input": { "type": "object", "additionalProperties": false, "required": names, "properties": properties } }
        })
    }

    /// The input with only what was given, or why it is refused.
    fn check(&self, input: &Value) -> Result<Value, String> {
        let given = input.as_object().ok_or_else(|| format!("{} needs an input object", self.name))?;
        // Nothing to fill in, so whatever came with it means nothing.
        if self.fields.is_empty() { return Ok(json!({})) }
        if let Some(extra) = given.keys().find(|key| !self.fields.iter().any(|(name, ..)| name == key)) {
            return Err(format!("{} has no field {extra}", self.name));
        }
        let mut kept = Map::new();
        for (name, field, is_needed) in self.fields {
            match given.get(*name).filter(|value| !value.is_null()) {
                // An empty text is how some models say that it was not given.
                Some(value) if !is_needed && value.as_str() == Some("") => {}
                Some(value) if field.accepts(value) => { kept.insert(name.to_string(), if matches!(field, Field::Json) { object_in(value).unwrap_or_default() } else { value.clone() }); }
                Some(Value::String(text)) if matches!(field, Field::Text) && text.chars().count() > LONGEST_TEXT => return Err(format!("{}: {name} has {} letters and takes up to {LONGEST_TEXT}", self.name, text.chars().count())),
                Some(_) => return Err(format!("{}: {name} is out of what it accepts", self.name)),
                None if *is_needed => return Err(format!("{} needs {name}", self.name)),
                None => {}
            }
        }
        Ok(Value::Object(kept))
    }
}

/// Actions with the same fields go together: apart, the schema would not fit in a command line.
fn action_schemas() -> Vec<Value> {
    let mut alike: Vec<(Value, &Action, Vec<&str>)> = vec![];
    for action in ACTIONS {
        let form = action.schema(&[]);
        match alike.iter_mut().find(|(other, ..)| *other == form) { Some((.., names)) => names.push(action.name), None => alike.push((form, action, vec![action.name])) }
    }
    alike.iter().map(|(_, action, names)| action.schema(names)).collect()
}
pub fn schema() -> Value {
    json!({
        "type": "object", "additionalProperties": false, "required": ["language", "say", "show", "rows", "actions", "remember", "done"],
        "properties": { "language": { "type": "string" }, "say": { "type": "string" }, "show": { "type": "string" }, "rows": { "type": "array", "items": Row::schema() }, "actions": { "type": "array", "items": { "anyOf": action_schemas() } }, "remember": Learned::schema(), "done": { "type": "boolean" } }
    })
}

/// One line for each action. A single line of text in all, because it may travel as an argument of a batch file.
pub fn described() -> String {
    ACTIONS.iter().map(|action| format!("{}({}): {}", action.name, action.fields.iter().map(|(name, field, is_needed)| format!("{name}{}: {}", if *is_needed { "" } else { " or null" }, field.form())).collect::<Vec<_>>().join(", "), action.about)).collect::<Vec<_>>().join(". ")
}

pub struct Wanted { pub action: &'static Action, pub input: Value }
/// What is read on the screen and not heard, when the answer is longer than what is good to hear.
#[derive(Default, Debug, PartialEq, serde::Serialize)]
pub struct More { pub show: String, pub rows: Vec<Row> }
#[derive(Debug, PartialEq, serde::Serialize)]
pub struct Row { pub name: String, pub value: String }

const LONGEST_SHOWN: usize = 6000;
const LONGEST_CELL: usize = 200;
const MOST_ROWS: usize = 60;
fn cut(text: &str, most: usize) -> String {
    let text = text.trim();
    if text.chars().count() <= most { text.into() } else { text.chars().take(most).chain(['…']).collect() }
}
impl Row {
    fn schema() -> Value { json!({ "type": "object", "additionalProperties": false, "required": ["name", "value"], "properties": { "name": { "type": "string" }, "value": { "type": "string" } } }) }
    /// Some models write a number where a text was asked for.
    fn read(told: &Value) -> Option<Row> {
        let cell = |value: &Value| match value { Value::String(text) => cut(text, LONGEST_CELL), Value::Number(number) => number.to_string(), _ => String::new() };
        let row = Row { name: cell(&told["name"]), value: cell(&told["value"]) };
        (!row.name.is_empty() || !row.value.is_empty()).then_some(row)
    }
}
impl More {
    /// It does nothing but be shown, so what is wrong in it is left out and refuses nothing.
    fn read(answer: &Value) -> More {
        More { show: cut(answer["show"].as_str().unwrap_or_default(), LONGEST_SHOWN), rows: answer["rows"].as_array().into_iter().flatten().filter_map(Row::read).take(MOST_ROWS).collect() }
    }
}

/// `language` is the one of `say`, as "pt", or empty when it was not told.
pub struct Answer { pub say: String, pub language: String, pub more: More, pub wanted: Vec<Wanted>, pub learned: Vec<Learned>, pub is_done: bool }

/// "pt" of "pt-BR". Only the voice depends on it, so a wrong one refuses nothing.
fn language_code(told: &Value) -> String {
    let code = told.as_str().unwrap_or_default().split(['-', '_']).next().unwrap_or_default().trim().to_lowercase();
    if code.len() == 2 && code.bytes().all(|letter| letter.is_ascii_lowercase()) { code } else { String::new() }
}

/// `on: false, name: "a, b"`, as a call is written: each value is of JSON, or a text without its marks.
fn input_of_call(inside: &str) -> Value {
    let (mut fields, mut is_quoted, mut start) = (vec![], false, 0);
    for (at, letter) in inside.char_indices() {
        if letter == '"' { is_quoted = !is_quoted }
        if letter == ',' && !is_quoted { fields.push(&inside[start..at]); start = at + 1 }
    }
    fields.push(&inside[start..]);
    let read = |field: &&str| { let (name, value) = field.split_once(':')?; Some((name.trim().to_string(), serde_json::from_str(value.trim()).unwrap_or_else(|_| json!(value.trim())))) };
    Value::Object(fields.iter().filter_map(read).collect())
}
/// Small models name an action rightly and write it in another form: `{"screen.lock":{}}` or `"screen.lock()"`. What it
/// says is checked all the same.
fn in_our_form(asked: &Value) -> Value {
    if let Some((name, inside)) = asked.as_str().and_then(|call| call.trim().strip_suffix(')')?.split_once('(')) { return json!({ "name": name.trim(), "input": input_of_call(inside) }) }
    if let Some(name) = asked.as_str() { return json!({ "name": name.trim(), "input": {} }) }
    match asked.as_object() {
        Some(fields) if fields.len() == 1 && !fields.contains_key("name") => fields.iter().next().map(|(name, input)| json!({ "name": name, "input": input })).unwrap_or_default(),
        _ => asked.clone(),
    }
}

/// Reads what the AI answered. One wrong action refuses all of them: doing half of it would surprise the user.
pub fn read_answer(answer: &Value) -> Result<Answer, String> {
    let say = answer["say"].as_str().ok_or("say is missing")?.trim().to_string();
    let is_done = answer["done"].as_bool().ok_or("done is missing")?;
    let actions = answer["actions"].as_array().ok_or("actions is missing")?;
    if actions.len() > MOST_ACTIONS {
        return Err(format!("no more than {MOST_ACTIONS} actions at a time"));
    }
    let wanted = actions.iter().map(in_our_form).map(|asked| {
        let name = asked["name"].as_str().unwrap_or_default();
        let action = ACTIONS.iter().find(|action| action.name == name).ok_or_else(|| format!("there is no action {name}"))?;
        // Small models leave the input out when there is nothing to put in it. What is needed is still asked for.
        let input = asked.get("input").cloned().unwrap_or_else(|| json!({}));
        Ok(Wanted { action, input: action.check(&input)? })
    }).collect::<Result<_, String>>()?;
    Ok(Answer { say, language: language_code(&answer["language"]), more: More::read(answer), wanted, learned: Learned::read(answer), is_done })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn answer(name: &str, input: Value) -> Result<Answer, String> {
        read_answer(&json!({ "say": "ok", "done": true, "actions": [{ "name": name, "input": input }] }))
    }

    #[test]
    fn what_is_not_in_the_list_does_not_exist() {
        for name in ["script.execute", "shell.run", "file.erase", "", "volume.set "] {
            assert!(answer(name, json!({})).is_err(), "{name}");
        }
    }

    #[test]
    fn values_out_of_bounds_and_extra_fields_are_refused() {
        assert!(answer("volume.set", json!({ "percent": 20 })).is_ok());
        for input in [json!({ "percent": 101 }), json!({ "percent": -1 }), json!({ "percent": "20" }), json!({ "percent": 20.5 }), json!({}), json!({ "percent": 20, "app": "x" }), json!(null)] {
            assert!(answer("volume.set", input.clone()).is_err(), "{input}");
        }
        for input in [json!({ "paths": [] }), json!({ "paths": "Downloads/a" }), json!({ "paths": [1] }), json!({ "paths": [""] }), json!({ "paths": vec!["Downloads/a"; MOST_PATHS + 1] })] {
            assert!(answer("file.delete", input.clone()).is_err(), "{input}");
        }
        assert!(answer("file.delete", json!({ "paths": ["Downloads/a.pdf"] })).is_ok());
        assert!(answer("tab.open", json!({ "tab": "admin" })).is_err());
        assert!(answer("note.create", json!({ "text": "a".repeat(LONGEST_TEXT + 1) })).err().unwrap().contains("2001 letters and takes up to 2000"));
    }

    #[test]
    fn a_file_takes_more_than_a_note() {
        let make = |text: String| answer("file.create", json!({ "path": "Desktop/a.html", "text": text }));
        assert!(make("a".repeat(LONGEST_TEXT * 9)).is_ok());
        assert!(make(" ".into()).is_err());
        let change = |old: &str, new: Value| answer("file.change", json!({ "path": "Desktop/a.html", "old": old, "new": new })).is_ok();
        assert_eq!([change("a", json!("")), change("", json!("a")), change("a", json!(null))], [true, false, false]);
    }

    #[test]
    fn a_time_has_to_be_a_real_one() {
        for (when, is_good) in [("2026-12-24T09:00", true), ("2026-13-24T09:00", false), ("2026-12-24T24:00", false), ("amanhã", false), ("2026-12-24 09:00", false), ("éééééééé", false)] {
            assert_eq!(answer("reminder.create", json!({ "title": "luz", "when": when })).is_ok(), is_good, "{when}");
        }
    }

    #[test]
    fn what_goes_to_another_system_is_an_object_however_it_is_written() {
        for fields in [json!("{\"a\":{\"b\":null}}"), json!({ "a": { "b": null } })] { assert_eq!(answer("connection.use", json!({ "use": "x.y", "fields": fields })).ok().unwrap().wanted[0].input["fields"], json!({ "a": { "b": null } })) }
        for fields in [json!("[1]"), json!("a"), json!(3), json!(null)] { assert!(answer("connection.use", json!({ "use": "x.y", "fields": fields })).is_err(), "{fields}") }
    }

    #[test]
    fn what_was_not_given_is_left_out() {
        let read = answer("reminder.create", json!({ "title": "luz", "when": null, "repeat": "", "level": null })).ok().unwrap();
        assert_eq!(read.wanted[0].input, json!({ "title": "luz" }));
    }

    #[test]
    fn an_action_written_in_another_form_is_read_and_still_checked() {
        let read = |asked: Value| read_answer(&json!({ "say": "", "done": true, "actions": [asked] })).map(|answer| (answer.wanted[0].action.name, answer.wanted[0].input.clone()));
        for (asked, name, input) in [(json!({ "volume.set": { "percent": 20 } }), "volume.set", json!({ "percent": 20 })), (json!("screen.lock()"), "screen.lock", json!({})), (json!("agents.look"), "agents.look", json!({})), (json!("microphone.switch(on: false)"), "microphone.switch", json!({ "on": false })), (json!("note.create(text: \"milk, eggs\")"), "note.create", json!({ "text": "milk, eggs" })), (json!({ "name": "music.next", "input": { "on": true } }), "music.next", json!({}))] { assert_eq!(read(asked).unwrap(), (name, input)) }
        for asked in [json!("volume.set(percent: 200)"), json!({ "disk.format": {} }), json!("shell.run(line: del)"), json!("volume.set")] { assert!(read(asked.clone()).is_err(), "{asked}") }
    }

    #[test]
    fn every_action_is_once_in_the_schema() {
        let mut told: Vec<_> = action_schemas().iter().flat_map(|one| one["properties"]["name"]["enum"].as_array().unwrap().clone()).map(|name| name.as_str().unwrap().to_string()).collect();
        let mut all: Vec<_> = ACTIONS.iter().map(|action| action.name.to_string()).collect();
        told.sort();
        all.sort();
        assert_eq!(told, all);
    }

    #[test]
    fn an_action_that_needs_nothing_may_come_without_its_input() {
        let bare = |name: &str| read_answer(&json!({ "say": "", "done": true, "actions": [{ "name": name }] })).is_ok();
        assert_eq!(["screen.lock", "volume.set"].map(bare), [true, false]);
    }

    #[test]
    fn one_wrong_action_refuses_the_others() {
        let both = json!({ "say": "", "done": true, "actions": [{ "name": "music.next", "input": {} }, { "name": "disk.format", "input": {} }] });
        assert!(read_answer(&both).is_err());
    }

    #[test]
    fn a_language_that_is_not_told_refuses_nothing() {
        for (told, code) in [(json!("en"), "en"), (json!("pt-BR"), "pt"), (json!("English"), ""), (json!(null), "")] {
            assert_eq!(read_answer(&json!({ "language": told, "say": "ok", "done": true, "actions": [] })).ok().unwrap().language, code);
        }
    }

    #[test]
    fn what_is_only_shown_is_cut_and_never_refuses_the_answer() {
        let shown = |show: Value, rows: Value| read_answer(&json!({ "say": "ok", "done": true, "actions": [], "show": show, "rows": rows })).ok().unwrap().more;
        assert_eq!(shown(json!(" a\nb "), json!([{ "name": "Rent", "value": 20.5 }, { "name": "", "value": "" }, 3])), More { show: "a\nb".into(), rows: vec![Row { name: "Rent".into(), value: "20.5".into() }] });
        assert_eq!(shown(json!(null), json!("none")), More::default());
        assert_eq!(shown(json!("é".repeat(LONGEST_SHOWN + 5)), json!(null)).show.chars().count(), LONGEST_SHOWN + 1);
        assert_eq!(shown(json!(""), json!(vec![json!({ "name": "a", "value": "b" }); 500])).rows.len(), MOST_ROWS);
    }

    #[test]
    fn what_deletes_is_marked_as_such() {
        for action in ACTIONS.iter().filter(|action| ["delete", "forget"].iter().any(|word| action.name.contains(word))) {
            assert_eq!(action.kind, Kind::Delete, "{}", action.name);
        }
        assert!(!described().contains('\n'));
    }
}

//! Everything Rick can do: a closed list. What is not here does not exist for the AI, whatever it answers. The kind of
//! each action is written here, so no AI chooses how much permission it needs.

use serde_json::{json, Map, Value};

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Kind {
    /// Only looks at something.
    See,
    /// Easy to undo.
    Do,
    /// Gets in the way of the user, or changes what they wrote.
    Sensitive,
    /// Something of the user goes away.
    Delete,
}

#[derive(Clone, Copy)]
enum Field {
    Percent,
    Minutes,
    Seconds,
    Switch,
    Text,
    /// Local time, as 2026-12-24T09:00.
    Time,
    OneOf(&'static [&'static str]),
}

pub struct Action {
    pub name: &'static str,
    pub kind: Kind,
    /// What it brings back was written by someone else, or may have been pasted, and could hide orders.
    pub is_from_outside: bool,
    about: &'static str,
    fields: &'static [(&'static str, Field, bool)],
}

const NEEDED: bool = true;
const OPTIONAL: bool = false;
const TABS: &[&str] = &["now", "weather", "focus", "remind", "notes", "claude", "shelf", "clip", "sys", "set", "msgs", "github"];
const REPEATS: &[&str] = &["", "daily", "workdays", "weekly", "monthly", "yearly"];
const LEVELS: &[&str] = &["normal", "attention", "urgent"];

const fn action(name: &'static str, kind: Kind, about: &'static str, fields: &'static [(&'static str, Field, bool)]) -> Action {
    Action { name, kind, is_from_outside: false, about, fields }
}
const fn outside(name: &'static str, about: &'static str, fields: &'static [(&'static str, Field, bool)]) -> Action {
    Action { name, kind: Kind::See, is_from_outside: true, about, fields }
}

pub const ACTIONS: &[Action] = &[
    action("island.look", Kind::See, "timers, weather, battery, volume, brightness and use of the computer", &[]),
    action("reminders.list", Kind::See, "the pending reminders with their ids", &[]),
    outside("notes.search", "notes that have these words, with their ids", &[("words", Field::Text, NEEDED)]),
    outside("music.look", "what is playing", &[]),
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
    action("tab.open", Kind::Do, "show a tab of the island; focus has the timers, claude the AI agents, shelf the files, clip what was copied, sys the system, set the settings", &[("tab", Field::OneOf(TABS), NEEDED)]),
    action("screen.lock", Kind::Do, "lock the computer", &[]),
    action("photo.take", Kind::Do, "take a picture of the screen", &[]),
    action("memory.keep", Kind::Do, "remember a fact or preference for good, only when the user asks you to remember it as something about them, not as a reminder", &[("text", Field::Text, NEEDED)]),
    action("radio.switch", Kind::Sensitive, "turn Wi-Fi or Bluetooth on or off", &[("radio", Field::OneOf(&["wifi", "bluetooth"]), NEEDED), ("on", Field::Switch, NEEDED)]),
    action("reminder.change", Kind::Sensitive, "change the title or the time of a reminder", &[("id", Field::Text, NEEDED), ("title", Field::Text, OPTIONAL), ("when", Field::Time, OPTIONAL)]),
    action("reminder.delete", Kind::Delete, "delete a reminder", &[("id", Field::Text, NEEDED)]),
    action("note.delete", Kind::Delete, "delete a note", &[("id", Field::Text, NEEDED)]),
    action("memory.forget", Kind::Delete, "forget something remembered", &[("id", Field::Text, NEEDED)]),
];

/// Longer than any note someone dictates, and short enough to be read before allowing it.
const LONGEST_TEXT: usize = 2000;
const MOST_ACTIONS: usize = 8;
const A_DAY: i64 = 86400;

fn is_local_time(text: &str) -> bool {
    let form = text.len() == 16 && text.bytes().enumerate().all(|(i, byte)| match i { 4 | 7 => byte == b'-', 10 => byte == b'T', 13 => byte == b':', _ => byte.is_ascii_digit() });
    let part = |from: usize| text[from..from + 2].parse::<u32>().unwrap_or(99);
    form && (1..=12).contains(&part(5)) && (1..=31).contains(&part(8)) && part(11) < 24 && part(14) < 60
}

impl Field {
    /// What the AI is told. Every field is always there, and null means it was not given: the only form all of them accept.
    fn schema(&self, is_needed: bool) -> Value {
        let kind = match self { Field::Percent | Field::Minutes | Field::Seconds => "integer", Field::Switch => "boolean", _ => "string" };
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
            Field::Switch => "true or false".into(),
            Field::Text => "text".into(),
            Field::Time => "YYYY-MM-DDTHH:MM".into(),
            Field::OneOf(choices) => choices.iter().filter(|choice| !choice.is_empty()).copied().collect::<Vec<_>>().join("|"),
        }
    }

    fn accepts(&self, value: &Value) -> bool {
        let within = |least, most| value.as_i64().is_some_and(|number| (least..=most).contains(&number));
        match self {
            Field::Percent => within(0, 100),
            Field::Minutes => within(1, 180),
            Field::Seconds => within(1, A_DAY),
            Field::Switch => value.is_boolean(),
            Field::Text => value.as_str().is_some_and(|text| !text.trim().is_empty() && text.chars().count() <= LONGEST_TEXT),
            Field::Time => value.as_str().is_some_and(is_local_time),
            Field::OneOf(choices) => value.as_str().is_some_and(|text| choices.contains(&text)),
        }
    }
}

impl Action {
    fn schema(&self) -> Value {
        let properties: Map<_, _> = self.fields.iter().map(|(name, field, is_needed)| (name.to_string(), field.schema(*is_needed))).collect();
        let names: Vec<_> = self.fields.iter().map(|(name, ..)| name).collect();
        json!({
            "type": "object", "additionalProperties": false, "required": ["name", "input"],
            "properties": { "name": { "type": "string", "enum": [self.name] }, "input": { "type": "object", "additionalProperties": false, "required": names, "properties": properties } }
        })
    }

    /// The input with only what was given, or why it is refused.
    fn check(&self, input: &Value) -> Result<Value, String> {
        let given = input.as_object().ok_or_else(|| format!("{} needs an input object", self.name))?;
        if let Some(extra) = given.keys().find(|key| !self.fields.iter().any(|(name, ..)| name == key)) {
            return Err(format!("{} has no field {extra}", self.name));
        }
        let mut kept = Map::new();
        for (name, field, is_needed) in self.fields {
            match given.get(*name).filter(|value| !value.is_null()) {
                // An empty text is how some models say that it was not given.
                Some(value) if !is_needed && value.as_str() == Some("") => {}
                Some(value) if field.accepts(value) => { kept.insert(name.to_string(), value.clone()); }
                Some(_) => return Err(format!("{}: {name} is out of what it accepts", self.name)),
                None if *is_needed => return Err(format!("{} needs {name}", self.name)),
                None => {}
            }
        }
        Ok(Value::Object(kept))
    }
}

pub fn schema() -> Value {
    json!({
        "type": "object", "additionalProperties": false, "required": ["say", "actions", "done"],
        "properties": { "say": { "type": "string" }, "actions": { "type": "array", "items": { "anyOf": ACTIONS.iter().map(Action::schema).collect::<Vec<_>>() } }, "done": { "type": "boolean" } }
    })
}

/// One line for each action. A single line of text in all, because it may travel as an argument of a batch file.
pub fn described() -> String {
    ACTIONS.iter().map(|action| format!("{}({}): {}", action.name, action.fields.iter().map(|(name, field, is_needed)| format!("{name}{}: {}", if *is_needed { "" } else { " or null" }, field.form())).collect::<Vec<_>>().join(", "), action.about)).collect::<Vec<_>>().join(". ")
}

pub struct Wanted { pub action: &'static Action, pub input: Value }
pub struct Answer { pub say: String, pub wanted: Vec<Wanted>, pub is_done: bool }

/// Reads what the AI answered. One wrong action refuses all of them: doing half of it would surprise the user.
pub fn read_answer(answer: &Value) -> Result<Answer, String> {
    let say = answer["say"].as_str().ok_or("say is missing")?.trim().to_string();
    let is_done = answer["done"].as_bool().ok_or("done is missing")?;
    let actions = answer["actions"].as_array().ok_or("actions is missing")?;
    if actions.len() > MOST_ACTIONS {
        return Err(format!("no more than {MOST_ACTIONS} actions at a time"));
    }
    let wanted = actions.iter().map(|asked| {
        let name = asked["name"].as_str().unwrap_or_default();
        let action = ACTIONS.iter().find(|action| action.name == name).ok_or_else(|| format!("there is no action {name}"))?;
        Ok(Wanted { action, input: action.check(&asked["input"])? })
    }).collect::<Result<_, String>>()?;
    Ok(Answer { say, wanted, is_done })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn answer(name: &str, input: Value) -> Result<Answer, String> {
        read_answer(&json!({ "say": "ok", "done": true, "actions": [{ "name": name, "input": input }] }))
    }

    #[test]
    fn what_is_not_in_the_list_does_not_exist() {
        for name in ["shell.run", "file.delete", "", "volume.set "] {
            assert!(answer(name, json!({})).is_err(), "{name}");
        }
    }

    #[test]
    fn values_out_of_bounds_and_extra_fields_are_refused() {
        assert!(answer("volume.set", json!({ "percent": 20 })).is_ok());
        for input in [json!({ "percent": 101 }), json!({ "percent": -1 }), json!({ "percent": "20" }), json!({ "percent": 20.5 }), json!({}), json!({ "percent": 20, "app": "x" }), json!(null)] {
            assert!(answer("volume.set", input.clone()).is_err(), "{input}");
        }
        assert!(answer("tab.open", json!({ "tab": "admin" })).is_err());
        assert!(answer("note.create", json!({ "text": "a".repeat(LONGEST_TEXT + 1) })).is_err());
    }

    #[test]
    fn a_time_has_to_be_a_real_one() {
        for (when, is_good) in [("2026-12-24T09:00", true), ("2026-13-24T09:00", false), ("2026-12-24T24:00", false), ("amanhã", false), ("2026-12-24 09:00", false), ("éééééééé", false)] {
            assert_eq!(answer("reminder.create", json!({ "title": "luz", "when": when })).is_ok(), is_good, "{when}");
        }
    }

    #[test]
    fn what_was_not_given_is_left_out() {
        let read = answer("reminder.create", json!({ "title": "luz", "when": null, "repeat": "", "level": null })).ok().unwrap();
        assert_eq!(read.wanted[0].input, json!({ "title": "luz" }));
    }

    #[test]
    fn one_wrong_action_refuses_the_others() {
        let both = json!({ "say": "", "done": true, "actions": [{ "name": "music.next", "input": {} }, { "name": "disk.format", "input": {} }] });
        assert!(read_answer(&both).is_err());
    }

    #[test]
    fn what_deletes_is_marked_as_such() {
        for action in ACTIONS.iter().filter(|action| ["delete", "forget"].iter().any(|word| action.name.contains(word))) {
            assert_eq!(action.kind, Kind::Delete, "{}", action.name);
        }
        assert!(!described().contains('\n'));
    }
}

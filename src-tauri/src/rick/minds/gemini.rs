//! Gemini with a key of the user, from Google AI Studio.

use super::acp::written;
use super::web::{call, client, go_on, place, Said, LISTS_WITHIN, MOST_WRITTEN};
use super::{key_vault, Fail, Maker, Mind, Rules, Stop, AUTOMATIC};
use serde_json::{json, Value};

const ID: &str = "gemini";
pub const MAKER: Maker = Maker { id: ID, is_local: false, open, is_proven: false, needs_key: true, program: || None, models };
const SERVICE: &str = "https://generativelanguage.googleapis.com";
const USUAL: &str = "gemini-3.5-flash-lite";
const WRITES: &str = "generateContent";
const DO_NOT_TALK: &[&str] = &["tts", "image", "audio", "live", "embedding", "robotics", "computer-use"];

/// In a header, never in the address, where it would end up in logs.
fn asking(method: reqwest::Method, path: &str, key: &str) -> reqwest::RequestBuilder {
    client().request(method, format!("{}/v1beta/{path}", place(SERVICE))).header("x-goog-api-key", key)
}

fn talking(list: &Value) -> Vec<String> {
    let writes = |model: &&Value| model["supportedGenerationMethods"].as_array().is_some_and(|methods| methods.iter().any(|method| method == WRITES));
    let mut names: Vec<_> = list["models"].as_array().into_iter().flatten().filter(writes).filter_map(|model| model["name"].as_str()?.strip_prefix("models/")).filter(|id| id.starts_with("gemini-") && !DO_NOT_TALK.iter().any(|word| id.contains(word))).map(String::from).collect();
    names.sort_by(|a, b| b.cmp(a));
    names
}
fn models() -> Vec<String> {
    let list = key_vault::read(ID).map(|key| call(asking(reqwest::Method::GET, "models?pageSize=200", &key).timeout(LISTS_WITHIN), &Stop::default()));
    list.and_then(Result::ok).map(|list| talking(&list)).filter(|names| !names.is_empty()).unwrap_or_else(|| vec![AUTOMATIC.into()])
}

struct Gemini { key: String, model: String, rules: String, past: Vec<Said> }
fn open(model: &str, rules: &Rules) -> Result<Box<dyn Mind>, Fail> {
    let model = if model.is_empty() || model == AUTOMATIC { USUAL } else { model };
    // It becomes part of the address.
    if !model.bytes().all(|byte| byte.is_ascii_alphanumeric() || b"-.".contains(&byte)) { return Err(Fail::Missing) }
    Ok(Box::new(Gemini { key: key_vault::read(ID).ok_or(Fail::SignedOut)?, model: model.into(), rules: written(rules), past: vec![] }))
}

fn body(rules: &str, past: &[Said]) -> Value {
    let contents: Vec<_> = past.iter().map(|one| json!({ "role": if one.is_user { "user" } else { "model" }, "parts": [{ "text": one.text }] })).collect();
    json!({ "systemInstruction": { "parts": [{ "text": rules }] }, "contents": contents, "generationConfig": { "responseMimeType": "application/json", "maxOutputTokens": MOST_WRITTEN } })
}
fn text_of(answer: &Value) -> Option<String> {
    let parts = answer["candidates"][0]["content"]["parts"].as_array()?.iter().filter(|part| part["thought"] != true);
    Some(parts.filter_map(|part| part["text"].as_str()).collect::<String>()).filter(|text| !text.is_empty())
}

impl Mind for Gemini {
    fn keeps_its_place(&self) -> bool { true }
    fn say(&mut self, text: &str, stop: &Stop) -> Result<Value, Fail> {
        stop.writes_unseen();
        let (key, path, rules) = (&self.key, format!("models/{}:{WRITES}", self.model), &self.rules);
        go_on(&mut self.past, text, |past| {
            let answer = call(asking(reqwest::Method::POST, &path, key).header("content-type", "application/json").body(body(rules, past).to_string()), stop)?;
            text_of(&answer).ok_or(Fail::Format)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_side_has_the_name_google_gives_it() {
        let body = body("rules", &[Said { is_user: true, text: "a".into() }, Said { is_user: false, text: "{}".into() }]);
        assert_eq!((&body["contents"][0]["role"], &body["contents"][1]["role"]), (&json!("user"), &json!("model")));
    }

    #[test]
    fn thoughts_are_not_the_answer() {
        assert_eq!(text_of(&json!({ "candidates": [{ "content": { "parts": [{ "text": "hm", "thought": true }, { "text": "{}" }] } }] })).as_deref(), Some("{}"));
        assert_eq!(text_of(&json!({ "promptFeedback": { "blockReason": "OTHER" } })), None);
    }

    #[test]
    fn a_model_cannot_change_the_address() {
        assert_eq!(open("../files?x=", &Rules { system: String::new(), schema: Value::Null }).err(), Some(Fail::Missing));
        let list = json!({ "models": [{ "name": "models/gemini-3.5-flash-lite", "supportedGenerationMethods": ["generateContent"] }, { "name": "models/gemini-tts", "supportedGenerationMethods": ["generateContent"] }, { "name": "models/embedding-1", "supportedGenerationMethods": ["embedContent"] }] });
        assert_eq!(talking(&list), ["gemini-3.5-flash-lite"]);
    }
}

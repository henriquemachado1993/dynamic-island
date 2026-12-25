//! OpenAI with a key of the user, through its Responses API. Nothing is stored there: each request takes the whole
//! conversation.

use super::acp::written;
use super::web::{call, client, go_on, place, Said, LISTS_WITHIN, MOST_WRITTEN};
use super::{key_vault, Fail, Maker, Mind, Rules, Stop, AUTOMATIC};
use serde_json::{json, Value};

const ID: &str = "openai";
pub const MAKER: Maker = Maker { id: ID, is_local: false, open, is_proven: false, needs_key: true, program: || None, models };
const SERVICE: &str = "https://api.openai.com";
/// The quick and cheap one, which got the phrases right through Codex.
const USUAL: &str = "gpt-6-luna";
/// Its list also has those that draw, hear, speak and compare.
const DO_NOT_TALK: &[&str] = &["audio", "realtime", "image", "tts", "transcribe", "search", "embedding", "instruct", "moderation"];

fn asking(method: reqwest::Method, path: &str, key: &str) -> reqwest::RequestBuilder {
    client().request(method, format!("{}{path}", place(SERVICE))).bearer_auth(key)
}

fn talking(list: &Value) -> Vec<String> {
    let mut names: Vec<_> = list["data"].as_array().into_iter().flatten().filter_map(|model| model["id"].as_str()).filter(|id| id.starts_with("gpt-") && !DO_NOT_TALK.iter().any(|word| id.contains(word))).map(String::from).collect();
    names.sort_by(|a, b| b.cmp(a));
    names
}
fn models() -> Vec<String> {
    let list = key_vault::read(ID).map(|key| call(asking(reqwest::Method::GET, "/v1/models", &key).timeout(LISTS_WITHIN), &Stop::default()));
    list.and_then(Result::ok).map(|list| talking(&list)).filter(|names| !names.is_empty()).unwrap_or_else(|| vec![AUTOMATIC.into()])
}

struct OpenAi { key: String, model: String, rules: String, past: Vec<Said> }
fn open(model: &str, rules: &Rules) -> Result<Box<dyn Mind>, Fail> {
    let model = if model.is_empty() || model == AUTOMATIC { USUAL } else { model };
    Ok(Box::new(OpenAi { key: key_vault::read(ID).ok_or(Fail::SignedOut)?, model: model.into(), rules: written(rules), past: vec![] }))
}

fn body(model: &str, rules: &str, past: &[Said]) -> Value {
    let input: Vec<_> = past.iter().map(|one| json!({ "role": if one.is_user { "user" } else { "assistant" }, "content": one.text })).collect();
    json!({ "model": model, "instructions": rules, "input": input, "store": false, "max_output_tokens": MOST_WRITTEN, "text": { "format": { "type": "json_object" } }, "reasoning": { "effort": "low" } })
}
/// What it thought comes before what it says.
fn text_of(answer: &Value) -> Option<String> {
    let says = answer["output"].as_array()?.iter().filter(|item| item["type"] == "message").flat_map(|item| item["content"].as_array().into_iter().flatten()).filter(|part| part["type"] == "output_text");
    Some(says.filter_map(|part| part["text"].as_str()).collect::<String>()).filter(|text| !text.is_empty())
}

impl Mind for OpenAi {
    fn keeps_its_place(&self) -> bool { true }
    fn say(&mut self, text: &str, stop: &Stop) -> Result<Value, Fail> {
        stop.writes_unseen();
        let (key, model, rules) = (&self.key, &self.model, &self.rules);
        go_on(&mut self.past, text, |past| {
            let answer = call(asking(reqwest::Method::POST, "/v1/responses", key).header("content-type", "application/json").body(body(model, rules, past).to_string()), stop)?;
            text_of(&answer).ok_or(Fail::Format)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_conversation_goes_whole_and_nothing_is_stored() {
        let past = [Said { is_user: true, text: "a".into() }, Said { is_user: false, text: "{}".into() }, Said { is_user: true, text: "b".into() }];
        let body = body("gpt-6-luna", "rules in JSON", &past);
        assert_eq!((&body["store"], &body["input"][1]), (&json!(false), &json!({ "role": "assistant", "content": "{}" })));
        assert_eq!(body["input"].as_array().unwrap().len(), 3);
    }

    #[test]
    fn the_answer_is_found_after_the_thoughts() {
        let answer = json!({ "output": [{ "type": "reasoning", "content": [], "summary": [] }, { "type": "message", "content": [{ "type": "output_text", "text": "{\"say\":1}" }] }] });
        assert_eq!(text_of(&answer).as_deref(), Some("{\"say\":1}"));
        assert_eq!(text_of(&json!({ "output": [{ "type": "message", "content": [{ "type": "refusal", "refusal": "no" }] }] })), None);
    }

    #[test]
    fn only_models_that_talk_are_offered() {
        let list = json!({ "data": [{ "id": "gpt-6-luna" }, { "id": "gpt-6-realtime" }, { "id": "text-embedding-4" }, { "id": "gpt-6.3-astra" }, { "id": "gpt-image-3" }] });
        assert_eq!(talking(&list), ["gpt-6.3-astra", "gpt-6-luna"]);
    }
}

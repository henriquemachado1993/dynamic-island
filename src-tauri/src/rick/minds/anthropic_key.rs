//! Claude with a key of the user, through the official library of Anthropic.

use super::acp::written;
use super::web::{wait, why, LISTS_WITHIN, MOST_WRITTEN};
use super::{json_in, key_vault, trouble, Fail, Maker, Mind, Rules, Stop, AUTOMATIC};
use anthropic::types::beta::messages::{BetaCacheControlEphemeral, BetaEffortLevel, BetaFallbacksParam, BetaMessage, BetaMessageParam, BetaOutputConfig, BetaStopReason, BetaTextBlockParam, MessageCreateParams};
use anthropic::types::models::{ModelInfoLifecycle, ModelListParams};
use anthropic::{CallError, Client};
use serde_json::Value;

const ID: &str = "anthropic";
pub const MAKER: Maker = Maker { id: ID, is_local: false, open, is_proven: false, needs_key: true, program: || None, models };
const USUAL: &str = "claude-opus-5-6";
/// When one of these declines a request for safety, Anthropic can answer it with another.
const HAS_FALLBACK: &[&str] = &["claude-opus-5", "claude-sonnet-5-5", "claude-sonnet-5-6", "claude-fable-5-1", "claude-fable-5-2"];
const FALLBACK: &str = "server-side-fallback-2026-07-01";
/// The only one still served that takes no effort.
const TAKES_NO_EFFORT: &str = "claude-haiku-4-5";

fn client() -> Result<Client, Fail> {
    let mut builder = Client::builder().api_key(key_vault::read(ID).ok_or(Fail::SignedOut)?);
    let trial = super::web::place("");
    if !trial.is_empty() { builder = builder.base_url(trial) }
    builder.build().map_err(|_| Fail::SignedOut)
}

fn failed(error: CallError) -> Fail {
    match error {
        CallError::Api(error) => why(error.status().as_u16(), &error.to_string()),
        CallError::Decode(error) => { trouble::note(&error.to_string()); Fail::Format }
        _ => { trouble::note("the service could not be reached"); Fail::Offline }
    }
}

fn names_from(client: Client) -> Result<Vec<String>, Fail> {
    let page = wait(&Stop::default(), async move { client.models().list(ModelListParams::new()).timeout(LISTS_WITHIN).max_retries(0).await })?.map_err(failed)?;
    Ok(page.data.into_iter().filter(|model| model.lifecycle != ModelInfoLifecycle::Retired).map(|model| model.id).collect())
}
fn models() -> Vec<String> {
    client().and_then(names_from).ok().filter(|names| !names.is_empty()).unwrap_or_else(|| vec![AUTOMATIC.into()])
}

struct Anthropic { client: Client, talk: MessageCreateParams }

fn start(model: &str, rules: &Rules) -> MessageCreateParams {
    let model = if model.is_empty() || model == AUTOMATIC { USUAL } else { model };
    // The rules are the same in every request, so from the second on they cost a tenth.
    let system = BetaTextBlockParam::new(written(rules)).cache_control(BetaCacheControlEphemeral::new());
    let mut talk = MessageCreateParams::new(model, Vec::<BetaMessageParam>::new(), MOST_WRITTEN.into()).system([system]);
    if !model.starts_with(TAKES_NO_EFFORT) { talk = talk.output_config(BetaOutputConfig::new().effort(BetaEffortLevel::Low)) }
    if HAS_FALLBACK.iter().any(|start| model.starts_with(start)) { talk = talk.add_beta(FALLBACK).fallbacks(BetaFallbacksParam::Default) }
    talk
}
fn open(model: &str, rules: &Rules) -> Result<Box<dyn Mind>, Fail> {
    Ok(Box::new(Anthropic { client: client()?, talk: start(model, rules) }))
}

/// What came before another model took over is of the one that declined, and is not sent again.
fn without_the_declined(mut answer: BetaMessage) -> BetaMessage {
    if let Some(at) = answer.content.iter().rposition(|block| block.kind() == "fallback") { answer.content.drain(..at); }
    answer
}

impl Mind for Anthropic {
    fn keeps_its_place(&self) -> bool { true }
    fn say(&mut self, text: &str, stop: &Stop) -> Result<Value, Fail> {
        stop.writes_unseen();
        let asked = self.talk.clone().add_message(BetaMessageParam::user(text));
        let (client, request) = (self.client.clone(), asked.clone());
        let answer = without_the_declined(wait(stop, async move { client.beta().messages().create(request).await })?.map_err(failed)?);
        // Declined, or cut in the middle: it is not an answer, and it does not become part of the conversation.
        if answer.stop_reason != Some(BetaStopReason::EndTurn) { trouble::note(&format!("it stopped: {:?}", answer.stop_reason)); return Err(Fail::Format) }
        let read = json_in(&answer.text());
        self.talk = asked.add_message(answer);
        Ok(read)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use anthropic::transport::mock::MockHttpClient;
    use serde_json::json;

    fn rules() -> Rules { Rules { system: "You are Rick.".into(), schema: json!({ "type": "object" }) } }
    fn reply(text: &str, stop: &str) -> String {
        json!({ "id": "msg_1", "type": "message", "role": "assistant", "model": "claude-opus-5-6", "content": [{ "type": "text", "text": text }], "stop_reason": stop, "stop_sequence": null, "usage": { "input_tokens": 1, "output_tokens": 1 } }).to_string()
    }
    fn talk(model: &str) -> (MockHttpClient, Anthropic) {
        let service = MockHttpClient::new();
        let mind = Anthropic { client: service.client(), talk: start(model, &rules()) };
        (service, mind)
    }

    #[test]
    fn the_conversation_grows_and_the_rules_are_kept_ready() {
        let (service, mut mind) = talk("");
        service.push_json(200, reply("{\"say\":\"one\"}", "end_turn"));
        service.push_json(200, reply("{\"say\":\"two\"}", "end_turn"));
        assert_eq!(mind.say("a", &Stop::default()).unwrap()["say"], "one");
        assert_eq!(mind.say("b", &Stop::default()).unwrap()["say"], "two");
        let sent = service.last_request().json();
        assert_eq!((sent["model"].as_str(), sent["messages"].as_array().unwrap().len()), (Some(USUAL), 3));
        assert_eq!((&sent["system"][0]["cache_control"]["type"], &sent["output_config"]["effort"], &sent["fallbacks"]), (&json!("ephemeral"), &json!("low"), &json!("default")));
    }

    #[test]
    fn a_refusal_is_not_an_answer_nor_part_of_the_conversation() {
        let (service, mut mind) = talk("claude-haiku-4-5");
        service.push_json(200, reply("", "refusal"));
        service.push_json(200, reply("{}", "end_turn"));
        assert_eq!(mind.say("a", &Stop::default()), Err(Fail::Format));
        mind.say("b", &Stop::default()).unwrap();
        let sent = service.last_request().json();
        assert_eq!(sent["messages"].as_array().unwrap().len(), 1);
        assert!(sent["output_config"].is_null() && sent["fallbacks"].is_null());
    }

    #[test]
    fn the_models_still_served_are_offered() {
        let model = |id: &str, lifecycle: &str| json!({ "type": "model", "id": id, "display_name": id, "created_at": "2026-10-01T00:00:00Z", "lifecycle": lifecycle, "line": null, "capabilities": null, "deprecated_at": null, "retires_at": null, "max_input_tokens": 1_000_000, "max_tokens": 128_000 });
        let service = MockHttpClient::new();
        service.push_json(200, json!({ "data": [model("claude-opus-5-6", "active"), model("claude-old", "retired")], "has_more": false, "first_id": "a", "last_id": "b" }).to_string());
        let names = names_from(service.client());
        assert_eq!(names, Ok(vec!["claude-opus-5-6".into()]), "{}", trouble::take());
    }

    #[test]
    fn a_wrong_key_says_so() {
        let (service, mut mind) = talk("");
        service.push_json(401, r#"{"type":"error","error":{"type":"authentication_error","message":"invalid x-api-key"}}"#);
        assert_eq!(mind.say("a", &Stop::default()), Err(Fail::SignedOut));
    }
}

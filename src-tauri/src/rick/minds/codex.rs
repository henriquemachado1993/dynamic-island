//! Codex, the user's own, through its `app-server`. Its tools, hooks, plugins and MCP servers are turned off for this
//! conversation alone, and nothing is kept on disk.

use super::rpc::{Heard, Rpc};
use super::{json_in, own_folder, trouble, Fail, Maker, Mind, Rules, Stop};
use crate::installed::find_codex;
use serde_json::{json, Map, Value};
use std::process::Command;

pub const MAKER: Maker = Maker { id: "codex", is_local: false, open, is_proven: true, needs_key: false, program: find_codex, models };

/// What would let it act by itself, or makes it slower to answer. An unknown name is ignored by other versions.
const TURNED_OFF: &[&str] = &[
    "shell_tool", "unified_exec", "shell_snapshot", "code_mode_host", "hooks", "plugins", "remote_plugin", "apps", "tool_suggest", "multi_agent", "goals", "sleep_tool", "view_image", "image_generation",
    "browser_use", "browser_use_external", "computer_use", "in_app_voice", "skill_mcp_dependency_install", "workspace_dependencies",
];
/// All that a conversation without tools is made of. Anything else means it is doing something.
const ONLY_TALK: &[&str] = &["userMessage", "agentMessage", "reasoning", "contextCompaction"];


fn start(stop: &Stop) -> Result<Rpc, Fail> {
    let mut command = Command::new(find_codex().ok_or(Fail::Missing)?);
    command.arg("app-server").args(TURNED_OFF.iter().flat_map(|feature| ["-c".into(), format!("features.{feature}=false")])).args(["-c", "web_search=\"disabled\"", "-c", "project_doc_max_bytes=0"]);
    command.env(crate::agent_pipe::OWN_RUN, "1").current_dir(own_folder("codex"));
    let mut rpc = Rpc::start(command)?;
    rpc.ask("initialize", json!({ "clientInfo": { "name": "dynamic-island", "version": env!("CARGO_PKG_VERSION") } }), stop, why)?;
    rpc.tell("initialized")?;
    Ok(rpc)
}

fn models() -> Vec<String> {
    let stop = Stop::default();
    let list = start(&stop).and_then(|mut rpc| rpc.ask("model/list", json!({}), &stop, why)).unwrap_or_default();
    list["data"].as_array().into_iter().flatten().filter_map(|model| model["id"].as_str().map(String::from)).collect()
}

struct Codex { rpc: Rpc, thread: String, schema: Value }

fn open(model: &str, rules: &Rules) -> Result<Box<dyn Mind>, Fail> {
    let stop = Stop::default();
    let mut rpc = start(&stop)?;
    // A version that does not know the question goes on, and says it later.
    if rpc.ask("account/read", json!({ "refreshToken": false }), &stop, why).is_ok_and(|told| lacks_account(&told)) { return Err(Fail::SignedOut) }
    let settings = rpc.ask("config/read", json!({ "includeLayers": false }), &stop, why)?;
    let mut thread = json!({ "cwd": own_folder("codex"), "ephemeral": true, "sandbox": "read-only", "approvalPolicy": "never", "baseInstructions": rules.system, "config": without_servers(&settings["config"]) });
    if !model.is_empty() { thread["model"] = json!(model) }
    let started = rpc.ask("thread/start", thread, &stop, why)?;
    let thread = started["thread"]["id"].as_str().ok_or(Fail::Offline)?.to_string();
    Ok(Box::new(Codex { rpc, thread, schema: rules.schema.clone() }))
}

/// Each MCP server of the user has to be turned off by its name.
fn without_servers(settings: &Value) -> Map<String, Value> {
    settings["mcp_servers"].as_object().into_iter().flat_map(|servers| servers.keys()).map(|name| (format!("mcp_servers.{name}.enabled"), json!(false))).collect()
}

/// Without an account it tries to connect for 15 seconds before giving up. One that uses another service needs none.
fn lacks_account(told: &Value) -> bool { told["account"].is_null() && told["requiresOpenaiAuth"] == true }

/// Its errors have a name (`codexErrorInfo`), or an object with one when the connection failed.
fn why(error: &Value) -> Fail {
    let info = &error["codexErrorInfo"];
    let name = info.as_str().or_else(|| info.as_object()?.keys().next().map(String::as_str)).unwrap_or_default();
    let is_refused = info.as_object().is_some_and(|named| named.values().any(|about| about["httpStatusCode"] == 401));
    if name == "unauthorized" || is_refused { Fail::SignedOut }
    else if name.ends_with("Exceeded") && name != "contextWindowExceeded" { Fail::Limit }
    else if name == "modelNotFound" { Fail::Missing }
    else { Fail::Offline }
}

impl Mind for Codex {
    fn say(&mut self, text: &str, stop: &Stop) -> Result<Value, Fail> {
        let sent = self.rpc.send("turn/start", json!({ "threadId": self.thread, "input": [{ "type": "text", "text": text }], "effort": "low", "outputSchema": self.schema }))?;
        let mut said = String::new();
        self.rpc.hear(sent, stop, |heard| match heard {
            Heard::Answer(Err(error)) => Some(Err(why(&error))),
            Heard::Answer(Ok(_)) => None,
            Heard::News { method, params } => match method.as_str() {
                "item/started" if !ONLY_TALK.contains(&params["item"]["type"].as_str().unwrap_or_default()) => { trouble::note(&format!("it used {}", params["item"]["type"])); Some(Err(Fail::Meddled)) }
                "item/agentMessage/delta" => { stop.is_writing(); None }
                "item/completed" if params["item"]["type"] == "agentMessage" => { said = params["item"]["text"].as_str().unwrap_or_default().into(); None }
                "turn/completed" if params["turn"]["status"] == "completed" => Some(Ok(())),
                "turn/completed" => Some(Err(why(&params["turn"]["error"]))),
                _ => None,
            },
        })?;
        Ok(json_in(&said))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_failure_says_why() {
        for (info, fail) in [(json!("unauthorized"), Fail::SignedOut), (json!("usageLimitExceeded"), Fail::Limit), (json!("modelNotFound"), Fail::Missing), (json!({ "httpConnectionFailed": {} }), Fail::Offline), (json!({ "httpConnectionFailed": { "httpStatusCode": 401 } }), Fail::SignedOut), (json!({ "httpConnectionFailed": { "httpStatusCode": 503 } }), Fail::Offline), (json!("contextWindowExceeded"), Fail::Offline), (Value::Null, Fail::Offline)] {
            assert_eq!(why(&json!({ "codexErrorInfo": info })), fail, "{info}");
        }
    }

    #[test]
    fn nobody_signed_in_is_known_before_asking() {
        assert!(lacks_account(&json!({ "account": null, "requiresOpenaiAuth": true })));
        for told in [json!({ "account": { "type": "chatgpt" }, "requiresOpenaiAuth": true }), json!({ "account": null, "requiresOpenaiAuth": false }), json!({})] { assert!(!lacks_account(&told), "{told}") }
    }

    #[test]
    fn every_server_of_the_user_is_turned_off() {
        let off = without_servers(&json!({ "mcp_servers": { "one": { "command": "x" }, "two": {} } }));
        assert_eq!(Value::Object(off), json!({ "mcp_servers.one.enabled": false, "mcp_servers.two.enabled": false }));
        assert!(without_servers(&json!({})).is_empty());
    }
}

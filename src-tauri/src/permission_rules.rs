//! What "always allow" would leave written in Claude Code's settings, in words that can be read before choosing it.

use serde_json::Value;

/// Longer than this it is not shown whole, so it cannot be chosen from the island.
const LONGEST: usize = 1000;

/// "Bash(npm run *)", as Claude Code writes it.
fn rule(rule: &Value) -> Option<String> {
    let tool = rule["toolName"].as_str()?;
    Some(rule["ruleContent"].as_str().map_or_else(|| tool.to_string(), |content| format!("{tool}({content})")))
}

/// None for what is not known, which is then shown as it came.
fn read(suggestion: &Value) -> Option<Vec<String>> {
    match suggestion["type"].as_str()? {
        "addRules" if suggestion["behavior"] == "allow" => suggestion["rules"].as_array()?.iter().map(rule).collect(),
        "addDirectories" => suggestion["directories"].as_array()?.iter().map(|folder| folder.as_str().map(str::to_string)).collect(),
        "setMode" => Some(vec![suggestion["mode"].as_str()?.to_string()]),
        _ => None,
    }
}

/// Empty when there is nothing to choose, or too much to show.
pub fn rules_in(suggestions: &Value) -> Vec<String> {
    let told = |suggestion: &Value| read(suggestion).filter(|rules| !rules.is_empty()).unwrap_or_else(|| vec![suggestion.to_string()]);
    let rules: Vec<String> = suggestions.as_array().into_iter().flatten().flat_map(told).collect();
    if rules.iter().map(String::len).sum::<usize>() > LONGEST { vec![] } else { rules }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn every_change_is_told() {
        let suggestions = json!([
            { "type": "addRules", "behavior": "allow", "destination": "localSettings", "rules": [{ "toolName": "Bash", "ruleContent": "npm run *" }, { "toolName": "WebFetch" }] },
            { "type": "addDirectories", "directories": ["D:/other"] }, { "type": "setMode", "mode": "acceptEdits" }
        ]);
        assert_eq!(rules_in(&suggestions), ["Bash(npm run *)", "WebFetch", "D:/other", "acceptEdits"]);
        assert!(rules_in(&Value::Null).is_empty() && rules_in(&json!([])).is_empty());
    }

    #[test]
    fn what_is_not_known_is_shown_as_it_came() {
        for unknown in [json!({ "type": "new" }), json!({ "type": "addRules", "behavior": "allow", "rules": [{}] }), json!({ "type": "addRules", "behavior": "deny", "rules": [{ "toolName": "Bash" }] })] {
            assert_eq!(rules_in(&json!([unknown])), [unknown.to_string()]);
        }
    }

    #[test]
    fn too_much_to_show_cannot_be_chosen() {
        assert!(rules_in(&json!([{ "type": "setMode", "mode": "x".repeat(LONGEST + 1) }])).is_empty());
    }
}

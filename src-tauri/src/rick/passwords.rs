//! Taking out what looks like a password before the AI hears of it, from a note of the user or from another system.

use super::actions::has_secret;
use serde_json::Value;

const HIDDEN: &str = "[hidden by the island: it looks like a password]";

/// Only the lines with one are hidden. A key goes on for many lines, so with it nothing is told.
fn hidden_in(text: &str) -> String {
    if text.contains("PRIVATE KEY-----") { return HIDDEN.into() }
    text.lines().map(|line| if has_secret(line) { HIDDEN } else { line }).collect::<Vec<_>>().join("\n")
}
pub fn without_passwords(value: &mut Value) {
    match value {
        Value::String(text) => if has_secret(text) { *text = hidden_in(text) },
        Value::Array(items) => items.iter_mut().for_each(without_passwords),
        Value::Object(fields) => for (name, value) in fields { if value.as_str().is_some_and(|text| !text.contains('\n') && has_secret(&format!("{name}: {text}"))) { *value = HIDDEN.into() } else { without_passwords(value) } },
        _ => {}
    }
}
pub fn clean(text: &str) -> String {
    match serde_json::from_str::<Value>(text) {
        Ok(mut value) if value.is_object() || value.is_array() => { without_passwords(&mut value); value.to_string() }
        _ => hidden_in(text),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_password_in_a_result_does_not_go_to_the_ai() {
        assert_eq!(serde_json::from_str::<Value>(&clean(r#"[{"password":"hunter22","name":"Ana"}]"#)).unwrap()[0]["name"], "Ana");
        assert!(!clean(r#"[{"password":"hunter22"}]"#).contains("hunter22") && !clean("senha: gato1234\nok").contains("gato1234"));
        let amounts = r#"[{"id":"0f8a1c2e-1b3d-4e5f-8a7b-9c0d1e2f3a4b","value":120.55,"dueDate":"2027-01-08T12:00:00.000Z"}]"#;
        assert_eq!(clean(amounts), amounts);
    }

    #[test]
    fn the_rest_of_a_note_with_a_password_is_still_told() {
        let mut found = json!([{ "id": "n1", "text": "wifi of the house\nsenha: gato1234\nrouter in the kitchen" }]);
        without_passwords(&mut found);
        assert_eq!(found[0]["text"], format!("wifi of the house\n{HIDDEN}\nrouter in the kitchen"));
    }

    #[test]
    fn nothing_of_a_key_of_many_lines_is_told() {
        assert_eq!(clean("mine\n-----BEGIN PRIVATE KEY-----\nMIIEabc\n-----END PRIVATE KEY-----"), HIDDEN);
    }
}

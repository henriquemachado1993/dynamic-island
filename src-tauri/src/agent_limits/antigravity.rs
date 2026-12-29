//! The terminal program of Antigravity has a command for its limits since 1.5.22. Written from what another program
//! expects of it, and never seen for real.

use super::{Reading, HOURS_5, WEEK};
use crate::installed::find_antigravity;
use crate::quiet_run::run_quietly;
use serde_json::Value;
use std::process::Command;
use std::time::Duration;

const PATIENCE: Duration = Duration::from_secs(20);
/// An older one could take the word as a question, and spend the plan answering it.
const SINCE: [u32; 3] = [1, 5, 22];

fn run(arguments: &[&str]) -> Option<String> {
    let mut command = Command::new(find_antigravity()?);
    command.args(arguments).env("AGY_CLI_DISABLE_AUTO_UPDATE", "true").env(crate::agent_pipe::OWN_RUN, "1").current_dir(std::env::temp_dir());
    run_quietly(command, PATIENCE).filter(|said| said.code == Some(0)).map(|said| said.out)
}

/// The first `1.5.22` in what `--version` says.
fn version_in(said: &str) -> Option<[u32; 3]> {
    said.split(|letter: char| !letter.is_ascii_digit() && letter != '.').find_map(|word| {
        let parts: Vec<u32> = word.split('.').map_while(|part| part.parse().ok()).collect();
        parts.get(..3)?.try_into().ok()
    })
}

pub fn ask() -> Option<Vec<Reading>> {
    if version_in(&run(&["--version"])?)? < SINCE { return None }
    run(&["usage", "--output-format", "json"])?.lines().find_map(|line| read(&serde_json::from_str(line.trim()).ok()?))
}

/// Each group of models has its own limits. The ones of Gemini, its main models, speak for all, by the one with least left.
fn read(answer: &Value) -> Option<Vec<Reading>> {
    let command = &answer["command"];
    if answer["status"] != "SUCCESS" || command["name"] != "usage" { return None }
    let groups = command["data"]["groups"].as_array()?;
    let starts = |text: &Value| text.as_str().is_some_and(|text| text.to_lowercase().starts_with("gemini"));
    let limits: Vec<_> = groups.iter().flat_map(|group| group["buckets"].as_array().into_iter().flatten().map(move |limit| (starts(&group["name"]) || starts(&limit["id"]), limit)))
        .filter(|(_, limit)| limit["disabled"] != true).collect();
    let has_main = limits.iter().any(|(is_main, _)| *is_main);
    let least = |window: &str, minutes| {
        let left = limits.iter().filter(|(is_main, limit)| (*is_main || !has_main) && limit["window"] == window).filter_map(|(_, limit)| Some((limit["remaining_fraction"].as_f64()?, &limit["reset_time"])));
        left.min_by(|a, b| a.0.total_cmp(&b.0)).map(|(left, resets)| (Some(minutes), left * 100.0, resets.clone()))
    };
    Some([least("5h", HOURS_5), least("weekly", WEEK)].into_iter().flatten().collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn an_old_version_is_not_asked() {
        assert_eq!(version_in("agy version 1.5.22 (abc)"), Some([1, 5, 22]));
        assert!(version_in("1.10.0").unwrap() > SINCE);
        assert!(version_in("agy 1.5.9").unwrap() < SINCE);
        assert_eq!(version_in("dev"), None);
    }

    #[test]
    fn the_main_models_speak_for_all_by_the_one_with_least_left() {
        let limit = |id: &str, window: &str, left: f64| json!({ "id": id, "window": window, "remaining_fraction": left, "reset_time": "2027-01-01T00:00:00Z" });
        let answer = |groups: Value| json!({ "status": "SUCCESS", "command": { "name": "usage", "data": { "groups": groups } } });
        let both = answer(json!([{ "name": "Gemini", "buckets": [limit("gemini-pro", "5h", 0.75), limit("gemini-flash", "5h", 0.5), limit("gemini-pro", "weekly", 0.25)] }, { "name": "Others", "buckets": [limit("other", "5h", 0.125)] }]));
        assert_eq!(read(&both).unwrap().iter().map(|(minutes, left, _)| (minutes.unwrap(), *left)).collect::<Vec<_>>(), [(HOURS_5, 50.0), (WEEK, 25.0)]);
        assert_eq!(read(&answer(json!([{ "name": "Others", "buckets": [limit("other", "5h", 0.125)] }]))).unwrap()[0].1, 12.5);
        assert_eq!(read(&json!({ "status": "ERROR", "error": "not signed in" })), None);
    }
}

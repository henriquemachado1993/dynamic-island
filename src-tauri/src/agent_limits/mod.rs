//! How much of the plan of each agent is left. Its own program is asked, which spends nothing of the plan; what it last
//! wrote in its conversations is for when it does not answer. Claude Code is asked in `claude.rs`.

mod antigravity;
mod codex;
mod copilot;
mod grok;
mod written;

use crate::agent_log::Agent;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

/// Each answer takes a program opened and a request to who keeps the plan.
const KEPT_FOR: Duration = Duration::from_secs(300);
const HOURS_5: u64 = 300;
const WEEK: u64 = 7 * 24 * 60;
const MONTH: u64 = 30 * 24 * 60;

/// One limit: minutes it takes to renew, percent left and when it renews.
type Reading = (Option<u64>, f64, Value);

#[derive(serde::Serialize, Debug, PartialEq)]
pub struct PlanLimit {
    agent: Agent,
    /// How long the limit takes to renew, when the agent says it: 300 is five hours.
    minutes: Option<u64>,
    percent_left: f64,
    /// Seconds since 1970 or a date in text, as the agent said it. Null when it did not.
    resets: Value,
}

#[derive(Clone)]
struct Kept { asked: Instant, told: Option<Vec<Reading>> }
static KEPT: Mutex<Option<HashMap<Agent, Kept>>> = Mutex::new(None);

fn ask(agent: Agent) -> Option<Vec<Reading>> {
    match agent {
        Agent::Codex => codex::ask(),
        Agent::Copilot => copilot::ask(),
        Agent::Grok => grok::ask(),
        Agent::Antigravity => antigravity::ask(),
        Agent::Claude => None,
    }.filter(|limits| !limits.is_empty())
}

/// One that did not answer is left alone for the same time, and what it said before still counts: a limit that renewed
/// meanwhile is not shown by the page.
fn known(agent: Agent, kept: &mut HashMap<Agent, Kept>, now: Instant, ask: impl FnOnce(Agent) -> Option<Vec<Reading>>) -> Option<Vec<Reading>> {
    let before = kept.get(&agent).cloned();
    if let Some(Kept { asked, told }) = &before { if now.duration_since(*asked) < KEPT_FOR { return told.clone() } }
    let told = ask(agent).or(before.and_then(|kept| kept.told));
    kept.insert(agent, Kept { asked: now, told: told.clone() });
    told
}

/// The page asks only when the limits are on screen, or when Rick is asked about them.
#[tauri::command(async)]
pub fn agent_limits(agents: Vec<Agent>) -> Vec<PlanLimit> {
    let mut all = KEPT.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    let all = all.get_or_insert_default();
    // Together, so the slowest one does not add up to the others.
    let read: Vec<_> = std::thread::scope(|scope| {
        let going: Vec<_> = agents.iter().map(|&agent| {
            let mut own: HashMap<_, _> = all.get(&agent).cloned().map(|kept| (agent, kept)).into_iter().collect();
            scope.spawn(move || { let told = known(agent, &mut own, Instant::now(), ask); (agent, told, own) })
        }).collect();
        going.into_iter().filter_map(|one| one.join().ok()).collect()
    });
    read.into_iter().flat_map(|(agent, told, own)| {
        all.extend(own);
        told.unwrap_or_else(|| written::last_limits(agent)).into_iter().map(move |(minutes, left, resets)| PlanLimit { agent, minutes, percent_left: left.clamp(0.0, 100.0), resets })
    }).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn an_agent_is_asked_again_only_after_a_while_and_a_silence_keeps_what_it_said() {
        let (mut kept, start) = (HashMap::new(), Instant::now());
        let reading = |left: f64| vec![(None, left, json!(1))];
        assert_eq!(known(Agent::Codex, &mut kept, start, |_| Some(reading(50.0))), Some(reading(50.0)));
        assert_eq!(known(Agent::Codex, &mut kept, start + KEPT_FOR / 2, |_| panic!("asked too soon")), Some(reading(50.0)));
        assert_eq!(known(Agent::Codex, &mut kept, start + KEPT_FOR, |_| None), Some(reading(50.0)));
        assert_eq!(known(Agent::Codex, &mut kept, start + KEPT_FOR * 2, |_| Some(reading(20.0))), Some(reading(20.0)));
        assert_eq!(known(Agent::Copilot, &mut kept, start, |_| None), None);
        assert_eq!(known(Agent::Copilot, &mut kept, start, |_| panic!("one that does not answer is not insisted on")), None);
    }

    /// What is left right now on this computer: `cargo test limits_now -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn limits_now() {
        for agent in [Agent::Codex, Agent::Copilot, Agent::Grok, Agent::Antigravity] {
            let start = Instant::now();
            println!("{agent:?} said {:?} in {:?}; wrote {:?}", ask(agent), start.elapsed(), written::last_limits(agent));
        }
        println!("{:?}", agent_limits(vec![Agent::Codex, Agent::Copilot]));
    }
}

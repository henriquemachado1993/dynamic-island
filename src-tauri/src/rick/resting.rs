//! An AI that reached its limit, or that nothing reaches, is left alone for a while: trying it first in every request
//! would only make the user wait for the one that answers.

use super::minds::Fail;
use super::request::Choice;
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

const AT_ITS_LIMIT: Duration = Duration::from_secs(600);
const UNREACHED: Duration = Duration::from_secs(60);

/// Who did not answer, and why. The user is told once.
#[derive(Clone, Debug, PartialEq, serde::Serialize)]
pub struct Gone { pub id: String, pub fail: Fail }

struct Rest { choice: Choice, fail: Fail, until: Instant, is_told: bool }
#[derive(Default)]
struct Rests { of: Vec<Choice>, all: Vec<Rest> }
#[derive(Default)]
pub struct Resting(Mutex<Rests>);

impl Resting {
    fn open(&self) -> MutexGuard<'_, Rests> { self.0.lock().unwrap_or_else(PoisonError::into_inner) }

    /// The AIs to try, in order. When all of them rest there is nothing better to do than trying.
    pub fn awake<'a>(&self, all: &[Choice], usable: &[&'a Choice]) -> Vec<&'a Choice> {
        let mut rests = self.open();
        // The user changed something about them, which may be just what was missing.
        if rests.of != all { *rests = Rests { of: all.to_vec(), all: vec![] } }
        rests.all.retain(|rest| Instant::now() < rest.until);
        let awake: Vec<_> = usable.iter().filter(|one| !rests.all.iter().any(|rest| rest.choice == ***one)).copied().collect();
        if awake.is_empty() { usable.to_vec() } else { awake }
    }
    pub fn rests(&self, choice: &Choice, fail: Fail) {
        let lasts = match fail { Fail::Limit => AT_ITS_LIMIT, Fail::Offline => UNREACHED, _ => return };
        let mut rests = self.open();
        rests.all.retain(|rest| rest.choice != *choice);
        rests.all.push(Rest { choice: choice.clone(), fail, until: Instant::now() + lasts, is_told: false });
    }
    /// What the user was not told yet.
    pub fn news(&self) -> Option<Gone> {
        let mut rests = self.open();
        let news = rests.all.iter().find(|rest| !rest.is_told).map(|rest| Gone { id: rest.choice.id.clone(), fail: rest.fail });
        rests.all.iter_mut().for_each(|rest| rest.is_told = true);
        news
    }
    /// It works again, or it is worth trying.
    pub fn is_over(&self, id: &str) { self.open().all.retain(|rest| rest.choice.id != id) }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn choice(id: &str) -> Choice { Choice { id: id.into(), model: String::new() } }
    fn awake(resting: &Resting, all: &[Choice]) -> Vec<String> { resting.awake(all, &all.iter().collect::<Vec<_>>()).iter().map(|one| one.id.clone()).collect() }

    #[test]
    fn one_at_its_limit_is_left_alone_until_its_time_or_a_change_of_the_user() {
        let (resting, all) = (Resting::default(), [choice("claude"), choice("codex")]);
        assert_eq!(awake(&resting, &all), ["claude", "codex"]);
        resting.rests(&all[0], Fail::Limit);
        assert_eq!(awake(&resting, &all), ["codex"]);
        resting.open().all[0].until = Instant::now();
        assert_eq!(awake(&resting, &all), ["claude", "codex"]);
        resting.rests(&all[0], Fail::Offline);
        assert_eq!(awake(&resting, &[choice("codex"), choice("claude")]), ["codex", "claude"]);
        resting.rests(&all[0], Fail::Limit);
        resting.is_over("claude");
        assert_eq!(awake(&resting, &[choice("codex"), choice("claude")]), ["codex", "claude"]);
    }

    #[test]
    fn without_another_one_nobody_rests() {
        let (resting, all) = (Resting::default(), [choice("claude"), choice("codex")]);
        awake(&resting, &all);
        for one in &all { resting.rests(one, Fail::Limit) }
        assert_eq!(awake(&resting, &all), ["claude", "codex"]);
        assert_eq!(resting.awake(&all, &[&all[0]]).len(), 1);
    }

    #[test]
    fn what_a_click_solves_is_tried_every_time_and_the_rest_is_told_once() {
        let (resting, all) = (Resting::default(), [choice("claude"), choice("codex")]);
        awake(&resting, &all);
        for fail in [Fail::SignedOut, Fail::Missing] { resting.rests(&all[0], fail) }
        assert_eq!((awake(&resting, &all).len(), resting.news()), (2, None));
        resting.rests(&all[0], Fail::Limit);
        assert_eq!(resting.news(), Some(Gone { id: "claude".into(), fail: Fail::Limit }));
        assert_eq!(resting.news(), None);
    }
}

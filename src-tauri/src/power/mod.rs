//! Changes the power plan by itself: the strongest while playing, power saver when nobody is there, balanced otherwise.
//! It acts only when one of those begins, so a plan picked by hand stays until the next one.

mod plans;

use plans::Plan;
use std::sync::atomic::Ordering;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};
use windows::core::GUID;
use windows::Win32::Foundation::FILETIME;
use windows::Win32::System::SystemInformation::GetTickCount;
use windows::Win32::System::Threading::GetSystemTimes;
use windows::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};

/// A computer working by itself, such as on a render, is in use even with nobody there.
const WORKING_ABOVE: f64 = 0.25;
/// Power saver slows the processor down, so the same work takes more of it.
const WORKING_ABOVE_SAVING: f64 = 0.5;
const WORK_MEASURED_OVER: Duration = Duration::from_secs(60);

#[derive(Clone, Copy, Debug, PartialEq)]
enum Moment { Playing, Away, Normal }

fn plans_for(moment: Moment) -> &'static [Plan] {
    match moment {
        Moment::Playing => &[Plan::Ultimate, Plan::High],
        Moment::Away => &[Plan::Saver],
        Moment::Normal => &[Plan::Balanced],
    }
}

/// `entertained` is music, a video or anything over the whole screen: nobody touches the computer, but it is in use.
struct Signs { playing: bool, untouched: Duration, entertained: bool, working: bool }

fn moment_now(signs: Signs, away_after: Option<Duration>) -> Moment {
    match away_after {
        _ if signs.playing => Moment::Playing,
        Some(limit) if signs.untouched >= limit && !signs.entertained && !signs.working => Moment::Away,
        _ => Moment::Normal,
    }
}

fn untouched_for() -> Duration {
    let mut last = LASTINPUTINFO { cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
    let known = unsafe { GetLastInputInfo(&mut last) }.as_bool();
    // Both count from the start of Windows and go back to zero together after 49 days.
    let passed = unsafe { GetTickCount() }.wrapping_sub(last.dwTime);
    if known { Duration::from_millis(passed as u64) } else { Duration::ZERO }
}

/// Time the processor spent idle, and in all.
fn processor_times() -> (u64, u64) {
    let ticks = |t: FILETIME| (t.dwHighDateTime as u64) << 32 | t.dwLowDateTime as u64;
    let (mut idle, mut kernel, mut user) = Default::default();
    let _ = unsafe { GetSystemTimes(Some(&mut idle), Some(&mut kernel), Some(&mut user)) };
    (ticks(idle), ticks(kernel) + ticks(user))
}

fn share_of_work(before: (u64, u64), now: (u64, u64)) -> f64 {
    let all = now.1.saturating_sub(before.1);
    if all == 0 { 0.0 } else { 1.0 - now.0.saturating_sub(before.0) as f64 / all as f64 }
}

/// How busy the processor was over the last whole minute. Until there is one, it counts as working.
struct WorkMeter { since: Option<(Instant, (u64, u64))>, share: f64 }

impl WorkMeter {
    fn forget(&mut self) {
        *self = WorkMeter { since: None, share: 1.0 };
    }

    fn share(&mut self) -> f64 {
        match self.since {
            Some((at, _)) if at.elapsed() < WORK_MEASURED_OVER => {}
            Some((_, before)) => {
                let now = processor_times();
                (self.share, self.since) = (share_of_work(before, now), Some((Instant::now(), now)));
            }
            None => self.since = Some((Instant::now(), processor_times())),
        }
        self.share
    }
}

struct Switching { away_after: Option<Duration>, moment: Option<Moment>, before: Option<GUID>, work: WorkMeter }

/// None while the user has it off, and then nothing is read.
#[derive(Default)]
pub struct Power(Mutex<Option<Switching>>);

#[derive(serde::Serialize, Clone)]
struct Reading { plan: Option<Plan>, available: Vec<Plan> }

fn tell(app: &AppHandle) {
    let _ = app.emit("power", Reading { plan: plans::active_plan(), available: plans::available() });
}

impl Switching {
    fn is_working(&mut self, untouched: Duration) -> bool {
        // It takes a minute to know, so it starts that much before the time comes.
        if self.away_after.is_none_or(|limit| untouched + WORK_MEASURED_OVER < limit) {
            self.work.forget();
            return false;
        }
        self.work.share() > if self.moment == Some(Moment::Away) { WORKING_ABOVE_SAVING } else { WORKING_ABOVE }
    }
}

/// Called every second.
pub fn look(app: &AppHandle, playing: bool, covered: bool) {
    let power = app.state::<Power>();
    let mut power = power.0.lock().unwrap();
    let Some(switching) = power.as_mut() else { return };
    let untouched = untouched_for();
    let working = switching.is_working(untouched);
    let entertained = covered || crate::audio::PLAYING.load(Ordering::Relaxed);
    let moment = moment_now(Signs { playing, untouched, entertained, working }, switching.away_after);
    if switching.moment != Some(moment) {
        switching.moment = Some(moment);
        plans::use_first(plans_for(moment));
        tell(app);
    }
}

/// Turned off, the plan from before comes back.
#[tauri::command]
pub fn power_switching(app: AppHandle, power: State<Power>, on: bool, away_minutes: u64) {
    let mut power = power.0.lock().unwrap();
    let away_after = (away_minutes > 0).then(|| Duration::from_secs(away_minutes * 60));
    match (power.as_mut(), on) {
        (Some(switching), true) => switching.away_after = away_after,
        (None, true) => *power = Some(Switching { away_after, moment: None, before: plans::active(), work: WorkMeter { since: None, share: 1.0 } }),
        (Some(switching), false) => {
            if let Some(before) = switching.before {
                plans::use_id(&before);
            }
            *power = None;
        }
        (None, false) => {}
    }
    tell(&app);
}

/// Leaving in the middle of a game or of a pause would leave that plan in use with nobody to change it.
pub fn leave(app: &AppHandle) {
    let power = app.state::<Power>();
    let switching = power.0.lock().unwrap().take();
    if switching.is_some_and(|switching| switching.moment != Some(Moment::Normal)) {
        plans::use_first(plans_for(Moment::Normal));
    }
}

/// False when Windows or the user refused.
#[tauri::command(async)]
pub fn unlock_ultimate(app: AppHandle) -> bool {
    let done = plans::unlock_ultimate();
    // Made by an administrator, it takes a moment to show up.
    for _ in 0..10 {
        if !done || plans::available().contains(&Plan::Ultimate) {
            break;
        }
        std::thread::sleep(Duration::from_millis(500));
    }
    // Unlocked while playing, it is used right away.
    if let Some(switching) = app.state::<Power>().0.lock().unwrap().as_mut() {
        if switching.moment == Some(Moment::Playing) {
            switching.moment = None;
        }
    }
    tell(&app);
    plans::available().contains(&Plan::Ultimate)
}

#[cfg(test)]
mod tests {
    use super::*;

    const LIMIT: Option<Duration> = Some(Duration::from_secs(600));
    fn signs(minutes: u64) -> Signs {
        Signs { playing: false, untouched: Duration::from_secs(minutes * 60), entertained: false, working: false }
    }

    #[test]
    fn nobody_there_saves_power_only_after_the_time_chosen() {
        assert_eq!(moment_now(signs(9), LIMIT), Moment::Normal);
        assert_eq!(moment_now(signs(10), LIMIT), Moment::Away);
        assert_eq!(moment_now(signs(600), None), Moment::Normal);
    }

    #[test]
    fn a_game_wins_even_untouched_as_with_a_controller() {
        assert_eq!(moment_now(Signs { playing: true, ..signs(60) }, LIMIT), Moment::Playing);
        assert_eq!(plans_for(Moment::Playing), [Plan::Ultimate, Plan::High]);
    }

    #[test]
    fn a_video_music_or_work_in_progress_is_not_an_empty_computer() {
        assert_eq!(moment_now(Signs { entertained: true, ..signs(60) }, LIMIT), Moment::Normal);
        assert_eq!(moment_now(Signs { working: true, ..signs(60) }, LIMIT), Moment::Normal);
    }

    #[test]
    fn work_is_what_was_not_idle() {
        assert_eq!(share_of_work((0, 0), (75, 100)), 0.25);
        assert_eq!(share_of_work((5, 5), (5, 5)), 0.0);
    }

    #[test]
    fn until_measured_the_computer_counts_as_working() {
        let mut meter = WorkMeter { since: None, share: 1.0 };
        assert_eq!((meter.share(), meter.share()), (1.0, 1.0));
        meter.since = Some((Instant::now() - WORK_MEASURED_OVER, (0, 0)));
        assert!(meter.share() < 1.0);
    }
}

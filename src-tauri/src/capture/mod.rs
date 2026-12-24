//! Pictures and videos of the screen.

mod click_marks;
pub mod commands;
mod convert;
mod encoder;
mod folder_picker;
mod graphics;
pub mod listener;
mod made_files;
pub mod marking;
mod mixdown;
pub mod overlay;
mod recorder;
mod source;
mod timeline;
mod video_file;
mod words;

#[cfg(test)]
mod tests {
    use super::recorder::*;
    use super::source::Target;
    use windows::Win32::Foundation::POINT;
    use windows::Win32::Graphics::Gdi::{MonitorFromPoint, MONITOR_DEFAULTTOPRIMARY};

    /// `cargo test records_here -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn records_here() {
        let monitor = unsafe { MonitorFromPoint(POINT::default(), MONITOR_DEFAULTTOPRIMARY) }.0 as isize;
        let draft = std::env::temp_dir().join("island-recording.mp4");
        let recorder = Recorder::start(Plan { target: Target::Screen { monitor, area: Some(super::source::Area { x: 151, y: 77, w: 949, h: 653 }) }, draft: draft.clone(), cursor: true, clicks: true, sound: true, microphone: std::env::var("ISLAND_MIC").is_ok(), fps: 30, tallest: Some(1080), origin: (0, 0) }, |_| {});
        std::thread::sleep(std::time::Duration::from_secs(2));
        crate::shell::chime();
        std::thread::sleep(std::time::Duration::from_secs(4));
        let made = recorder.finish().expect("recorded");
        println!("time={} bytes={}", made.time, std::fs::metadata(&draft).unwrap().len());
        let (rgba, w, h) = made.cover.unwrap();
        let beside = |name: &str| std::env::temp_dir().join(name);
        std::fs::write(beside("island-cover.png"), crate::clips::png(&rgba, w, h).unwrap()).unwrap();
        let whole = super::video_file::copy_part(&draft, &beside("island-whole.mp4"), 0, None).expect("whole");
        let part = super::video_file::copy_part(&beside("island-whole.mp4"), &beside("island-part.mp4"), 25_000_000, Some(45_000_000)).expect("part");
        println!("loudest={}", super::video_file::loudest(&beside("island-whole.mp4")).expect("sound"));
        println!("whole={whole} part={part}");
        assert!((whole - made.time).abs() < 3_000_000 && (20_000_000..=30_500_000).contains(&part));
        let strip = super::video_file::strip(&beside("island-whole.mp4"), 8, 950).expect("strip");
        assert_eq!((strip.len(), strip[0].1, strip[0].2), (8, 948, 652));
        std::fs::write(beside("island-strip.png"), crate::clips::png(&strip[7].0, 948, 652).unwrap()).unwrap();
        let started = std::time::Instant::now();
        super::video_file::make_gif(&beside("island-part.mp4"), &beside("island-part.gif")).expect("gif");
        println!("gif {:?}", started.elapsed());
        println!("words: {}", super::words::words_in(&beside("island-cover.png")).expect("words").lines().take(8).collect::<Vec<_>>().join(" | "));
    }
}

//! One recording, on a thread of its own, from the first picture to the closed file.

use super::click_marks::ClickMarks;
use super::convert::video_size;
use super::encoder::{start_media, Encoder, SECOND, SOUND_RATE};
use super::graphics::Graphics;
use super::listener::{Ear, Listener, Shape};
use super::mixdown::Mixdown;
use super::source::{Source, Target};
use super::timeline::Timeline;
use std::path::PathBuf;
use std::sync::atomic::Ordering;
use std::sync::mpsc::{channel, Receiver, Sender};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};
use windows::core::Result;
use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
use windows::Win32::System::Performance::{QueryPerformanceCounter, QueryPerformanceFrequency};

pub struct Plan {
    pub target: Target,
    /// Written while it records; `recording_files` turns it into the final one.
    pub draft: PathBuf,
    pub cursor: bool,
    pub clicks: bool,
    pub sound: bool,
    pub microphone: bool,
    pub fps: u32,
    pub tallest: Option<u32>,
    pub origin: (i32, i32),
}

pub enum Order { Pause(bool), Microphone(bool), Stop }

/// What the thread tells while it works.
pub enum News { Started, MicrophoneRefused, Ended }

pub struct Recorded { pub time: i64, pub cover: Option<(Vec<u8>, usize, usize)> }

pub struct Recorder { orders: Sender<Order>, thread: JoinHandle<Result<Recorded>> }

/// Sound arrives a little after it was heard, so the last bit is left for the next turn.
const SOUND_WAITS: i64 = SECOND / 5;

/// The computer's clock, in tenths of a microsecond like the sound's.
fn clock() -> i64 {
    let (mut count, mut rate) = (0, 1);
    unsafe {
        let _ = QueryPerformanceCounter(&mut count);
        let _ = QueryPerformanceFrequency(&mut rate);
    }
    (count as i128 * SECOND as i128 / rate.max(1) as i128) as i64
}

/// What is being heard. A device that fails or was changed is opened again at the next look.
struct Hearing { wanted: [bool; 2], open: [Option<Listener>; 2], looked: Instant }

impl Hearing {
    fn look(&mut self) {
        self.looked = Instant::now();
        for (i, ear) in [Ear::Computer, Ear::Microphone].into_iter().enumerate() {
            if !self.wanted[i] || self.open[i].as_ref().is_some_and(Listener::is_outdated) {
                self.open[i] = None;
            }
            if self.wanted[i] && self.open[i].is_none() {
                self.open[i] = Listener::open(ear, Shape { rate: super::encoder::SOUND_RATE, channels: 2 }).ok();
            }
        }
    }

    fn pour(&mut self, time: &Timeline, mix: &mut Mixdown) {
        if self.looked.elapsed() > Duration::from_secs(1) {
            self.look();
        }
        for (i, open) in self.open.iter_mut().enumerate() {
            let heard = open.as_ref().map(|listener| listener.hear(|moment, samples| if !time.is_paused() { mix.add(i, time.at(moment), samples) }));
            if heard.is_some_and(|heard| heard.is_err()) {
                *open = None;
            }
        }
    }
}

fn record(plan: Plan, orders: Receiver<Order>, news: impl Fn(News)) -> Result<Recorded> {
    let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
    start_media()?;
    let graphics = Graphics::new()?;
    let mut source = Source::open(&graphics, plan.target, plan.cursor)?;
    source.wait_first(&graphics)?;
    let cover = graphics.read(&source.held).ok();
    let size = video_size(source.size(), plan.tallest);
    let encoder = Encoder::create(&graphics, &plan.draft, source.size(), size, plan.fps)?;
    let marks = plan.clicks.then(|| ClickMarks::new(&graphics, source.size(), plan.origin)).transpose()?;
    let mut hearing = Hearing { wanted: [plan.sound, plan.microphone], open: [None, None], looked: Instant::now() };
    hearing.look();
    if plan.microphone && hearing.open[1].is_none() {
        hearing.wanted[1] = false;
        news(News::MicrophoneRefused);
    }

    let (mut time, mut mix) = (Timeline::starting(clock()), Mixdown::default());
    let lasts = SECOND / plan.fps as i64;
    let mut next = 0i64;
    news(News::Started);
    let worked = loop {
        match orders.try_recv() {
            Ok(Order::Stop) => break Ok(()),
            Ok(Order::Pause(on)) => time.pause(on, clock()),
            Ok(Order::Microphone(on)) => {
                hearing.wanted[1] = on;
                hearing.look();
                if on && hearing.open[1].is_none() {
                    hearing.wanted[1] = false;
                    news(News::MicrophoneRefused);
                }
            }
            Err(std::sync::mpsc::TryRecvError::Disconnected) => break Ok(()),
            Err(_) => {}
        }
        // The window was closed, or the screen unplugged.
        if source.is_gone.load(Ordering::Relaxed) {
            news(News::Ended);
            break Ok(());
        }
        let step = || -> Result<()> {
            source.refresh(&graphics)?;
            hearing.pour(&time, &mut mix);
            let now = time.at(clock());
            if !time.is_paused() && now >= next * lasts {
                let picture = marks.as_ref().map_or(Ok(source.held.clone()), |marks| marks.draw(&graphics, &source.held))?;
                next = now / lasts;
                encoder.picture(&picture, next * lasts, lasts)?;
                next += 1;
            }
            let (first, samples) = mix.take(now - SOUND_WAITS);
            encoder.sound(&samples, first)
        }();
        if let Err(e) = step {
            // A full disk, or the graphics card starting over: what was written still counts.
            news(News::Ended);
            break Err(e);
        }
        let wait = if time.is_paused() { SECOND / 20 } else { (next * lasts - time.at(clock())).clamp(SECOND / 1000, lasts) };
        std::thread::sleep(Duration::from_micros(wait as u64 / 10));
    };
    let ends = time.at(clock());
    if worked.is_ok() {
        hearing.pour(&time, &mut mix);
        let (first, samples) = mix.take(ends.max(mix.taken as i64 * SECOND / SOUND_RATE as i64));
        encoder.sound(&samples, first)?;
    }
    let closed = encoder.finish();
    if worked.is_ok() {
        closed?;
    }
    Ok(Recorded { time: ends, cover })
}

impl Recorder {
    pub fn start(plan: Plan, news: impl Fn(News) + Send + 'static) -> Self {
        let (orders, heard) = channel();
        Recorder { orders, thread: std::thread::spawn(move || record(plan, heard, news)) }
    }

    pub fn tell(&self, order: Order) {
        let _ = self.orders.send(order);
    }

    pub fn finish(self) -> Result<Recorded> {
        self.tell(Order::Stop);
        self.thread.join().unwrap_or_else(|_| Err(windows::core::Error::empty()))
    }
}

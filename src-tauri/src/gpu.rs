//! The graphics card: how busy it is, its memory and its temperature, for any maker. Windows keeps all of it, and it
//! is read only while the system tab is open.

use crate::polling;
use std::sync::mpsc::Sender;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use windows::core::{w, PCWSTR};
use windows::Wdk::Graphics::Direct3D::{
    D3DKMTCloseAdapter, D3DKMTOpenAdapterFromLuid, D3DKMTQueryAdapterInfo, D3DKMT_ADAPTER_PERFDATA, D3DKMT_CLOSEADAPTER, D3DKMT_OPENADAPTERFROMLUID, D3DKMT_QUERYADAPTERINFO,
    KMTQAITYPE_ADAPTERPERFDATA,
};
use windows::Win32::Foundation::LUID;
use windows::Win32::Graphics::Dxgi::{CreateDXGIFactory1, IDXGIFactory1, DXGI_ADAPTER_FLAG_SOFTWARE};
use windows::Win32::System::Performance::{
    PdhAddEnglishCounterW, PdhCloseQuery, PdhCollectQueryData, PdhGetFormattedCounterArrayW, PdhOpenQueryW, PDH_FMT_COUNTERVALUE_ITEM_W, PDH_FMT_DOUBLE, PDH_HCOUNTER, PDH_HQUERY,
};

const BETWEEN_READINGS: Duration = Duration::from_secs(2);
/// Temperatures out of this range mean the driver does not tell it.
const BELIEVABLE: std::ops::RangeInclusive<u32> = 1..=130;

#[derive(serde::Serialize, Clone, Debug)]
struct Gpu { name: String, usage: u32, memory_used: u64, memory_total: u64, temperature: Option<u32> }

struct Card { name: String, memory: u64, luid: LUID }

/// In a remote session the same card is listed twice, and only the first has counters: a tie keeps the first.
fn bigger(one: Card, other: Card) -> Card {
    if other.memory > one.memory { other } else { one }
}

/// The one with most memory of its own: beside it, the one inside the processor does little.
fn main_card() -> Option<Card> {
    unsafe {
        let factory: IDXGIFactory1 = CreateDXGIFactory1().ok()?;
        (0..).map_while(|i| factory.EnumAdapters1(i).ok()).filter_map(|adapter| adapter.GetDesc1().ok()).filter(|card| card.Flags & DXGI_ADAPTER_FLAG_SOFTWARE.0 as u32 == 0)
            .map(|card| Card { name: String::from_utf16_lossy(&card.Description).trim_end_matches('\0').to_string(), memory: card.DedicatedVideoMemory as u64, luid: card.AdapterLuid })
            .reduce(bigger)
    }
}

/// Of the biggest card, in bytes. 0 without one.
pub fn most_memory() -> u64 {
    main_card().map_or(0, |card| card.memory)
}

/// Of the biggest card, in bytes.
pub fn main_name_and_memory() -> Option<(String, u64)> { main_card().map(|card| (card.name, card.memory)) }

/// Counters name the card by its number, as in "pid_4_luid_0x00000000_0x0001189F_phys_0_eng_0_engtype_3D".
fn mark_of(luid: LUID) -> String {
    format!("luid_0x{:08x}_0x{:08x}", luid.HighPart, luid.LowPart)
}

struct Counters { query: PDH_HQUERY, engines: PDH_HCOUNTER, memory: PDH_HCOUNTER }
// Only one thread at a time uses them.
unsafe impl Send for Counters {}

impl Counters {
    fn open() -> Option<Self> {
        let mut counters = Counters { query: Default::default(), engines: Default::default(), memory: Default::default() };
        unsafe {
            if PdhOpenQueryW(PCWSTR::null(), 0, &mut counters.query) != 0 {
                return None;
            }
            PdhAddEnglishCounterW(counters.query, w!("\\GPU Engine(*)\\Utilization Percentage"), 0, &mut counters.engines);
            PdhAddEnglishCounterW(counters.query, w!("\\GPU Adapter Memory(*)\\Dedicated Usage"), 0, &mut counters.memory);
            // How busy it is needs two readings to compare.
            PdhCollectQueryData(counters.query);
        }
        Some(counters)
    }
}

impl Drop for Counters {
    fn drop(&mut self) {
        unsafe { PdhCloseQuery(self.query) };
    }
}

fn values_of(counter: PDH_HCOUNTER) -> Vec<(String, f64)> {
    let (mut size, mut count) = (0, 0);
    unsafe {
        PdhGetFormattedCounterArrayW(counter, PDH_FMT_DOUBLE, &mut size, &mut count, None);
        // The names come in the same block, after the values.
        let mut room = vec![PDH_FMT_COUNTERVALUE_ITEM_W::default(); size as usize / std::mem::size_of::<PDH_FMT_COUNTERVALUE_ITEM_W>() + 1];
        if size == 0 || PdhGetFormattedCounterArrayW(counter, PDH_FMT_DOUBLE, &mut size, &mut count, Some(room.as_mut_ptr())) != 0 {
            return vec![];
        }
        room[..count as usize].iter().map(|item| (item.szName.to_string().unwrap_or_default().to_lowercase(), item.FmtValue.Anonymous.doubleValue)).collect()
    }
}

/// Each program has its own line: they add up by engine, and the busiest engine is the card's use, as in the Task Manager.
fn busiest(values: &[(String, f64)], card: &str) -> u32 {
    let mut engines = std::collections::HashMap::<&str, f64>::new();
    for (name, value) in values {
        if let Some((_, engine)) = name.split_once(card) {
            *engines.entry(engine).or_default() += value;
        }
    }
    engines.into_values().fold(0.0, f64::max).round().clamp(0.0, 100.0) as u32
}

fn temperature(luid: LUID) -> Option<u32> {
    let mut open = D3DKMT_OPENADAPTERFROMLUID { AdapterLuid: luid, hAdapter: 0 };
    let mut told = D3DKMT_ADAPTER_PERFDATA::default();
    unsafe {
        D3DKMTOpenAdapterFromLuid(&mut open).ok().ok()?;
        let mut question = D3DKMT_QUERYADAPTERINFO {
            hAdapter: open.hAdapter,
            Type: KMTQAITYPE_ADAPTERPERFDATA,
            pPrivateDriverData: &mut told as *mut _ as _,
            PrivateDriverDataSize: std::mem::size_of_val(&told) as u32,
        };
        let answer = D3DKMTQueryAdapterInfo(&mut question);
        let _ = D3DKMTCloseAdapter(&D3DKMT_CLOSEADAPTER { hAdapter: open.hAdapter });
        answer.ok().ok()?;
    }
    // It comes in tenths of a degree.
    Some((told.Temperature + 5) / 10).filter(|degrees| BELIEVABLE.contains(degrees))
}

fn read(counters: &Counters) -> Option<Gpu> {
    let card = main_card()?;
    let mark = mark_of(card.luid);
    unsafe { PdhCollectQueryData(counters.query) };
    let used = values_of(counters.memory).into_iter().filter(|(name, _)| name.contains(&mark)).map(|(_, bytes)| bytes as u64).sum();
    Some(Gpu { usage: busiest(&values_of(counters.engines), &mark), memory_used: used, memory_total: card.memory, temperature: temperature(card.luid), name: card.name })
}

/// Sending true reads every two seconds; false stops.
pub fn start(app: AppHandle) -> Sender<bool> {
    let counters = Mutex::new(None);
    polling::start(BETWEEN_READINGS, move || {
        let mut counters = counters.lock().unwrap();
        if counters.is_none() {
            *counters = Counters::open();
        }
        let _ = app.emit("gpu", counters.as_ref().and_then(read));
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn programs_add_up_and_the_busiest_engine_counts() {
        let line = |pid: u32, card: &str, engine: &str, value| (format!("pid_{pid}_{card}_phys_0_{engine}"), value);
        let values = [line(1, "luid_a", "eng_0_engtype_3d", 30.0), line(2, "luid_a", "eng_0_engtype_3d", 12.4), line(1, "luid_a", "eng_5_engtype_copy", 40.0), line(1, "luid_b", "eng_0_engtype_3d", 90.0)];
        assert_eq!(busiest(&values, "luid_a"), 42);
        assert_eq!(busiest(&[], "luid_a"), 0);
        assert_eq!(mark_of(LUID { HighPart: 0, LowPart: 0x1189f }), "luid_0x00000000_0x0001189f");
    }

    #[test]
    fn between_two_equal_cards_the_first_counts() {
        let card = |name: &str, memory| Card { name: name.into(), memory, luid: LUID::default() };
        assert_eq!(bigger(card("first", 12), card("copy", 12)).name, "first");
        assert_eq!(bigger(card("small", 1), card("big", 12)).name, "big");
    }

    /// `cargo test card_answers -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn card_answers() {
        let counters = Counters::open().unwrap();
        std::thread::sleep(Duration::from_secs(1));
        let started = std::time::Instant::now();
        println!("{:?} in {:?}", read(&counters), started.elapsed());
    }
}

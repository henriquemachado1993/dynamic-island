//! The two models that hear: Silero tells speech from noise, and Parakeet writes down what was said. Both run on the
//! processor alone, through the libraries of whisper.cpp, which are downloaded with them (`parts.rs`).

use libloading::os::windows::{Library, Symbol, LOAD_LIBRARY_SEARCH_DEFAULT_DIRS, LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR};
use std::ffi::{c_char, c_int, c_void, CStr, CString};
use std::path::Path;

pub const RATE: u32 = 16_000;
/// Silero looks at this many samples at a time: 32 ms.
pub const PIECE: usize = 512;
/// More cores than this gain little, and the rest of the computer would feel it.
const MOST_THREADS: usize = 4;

type Handle = *mut c_void;
#[repr(C)]
#[derive(Clone, Copy)]
struct PlaceToRun { use_gpu: bool, gpu_device: c_int }
#[repr(C)]
#[derive(Clone, Copy)]
struct DetectorPlace { n_threads: c_int, use_gpu: bool, gpu_device: c_int }
/// `parakeet_full_params` of parakeet.h, version b5907. The callbacks are left as they come: empty.
#[repr(C)]
#[derive(Clone, Copy)]
struct HowToHear { strategy: c_int, n_threads: c_int, offset_ms: c_int, duration_ms: c_int, no_context: bool, audio_ctx: c_int, callbacks: [Handle; 10] }

struct Calls {
    hear: Symbol<unsafe extern "C" fn(Handle, HowToHear, *const f32, c_int) -> c_int>,
    count: Symbol<unsafe extern "C" fn(Handle) -> c_int>,
    text: Symbol<unsafe extern "C" fn(Handle, c_int) -> *const c_char>,
    detect: Symbol<unsafe extern "C" fn(Handle, *const f32, c_int) -> bool>,
    chances: Symbol<unsafe extern "C" fn(Handle) -> *mut f32>,
    forget: Symbol<unsafe extern "C" fn(Handle)>,
}

/// Lives as long as the process it is in, so nothing here is ever given back.
pub struct Engine { calls: Calls, model: Handle, detector: Handle, how: HowToHear, _libraries: Vec<Library> }

fn threads() -> c_int {
    // Half of what Windows counts: the other half are the same cores seen twice.
    std::thread::available_parallelism().map_or(1, |all| (all.get() / 2).clamp(1, MOST_THREADS)) as c_int
}

impl Engine {
    pub fn open(folder: &Path) -> Result<Self, String> {
        let library = |name: &str| unsafe { Library::load_with_flags(folder.join(name), LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR | LOAD_LIBRARY_SEARCH_DEFAULT_DIRS) }.map_err(|error| format!("{name}: {error}"));
        let (backend, parakeet, whisper) = (library("ggml.dll")?, library("parakeet.dll")?, library("whisper.dll")?);
        let written = |path: &Path| CString::new(path.to_string_lossy().as_bytes()).map_err(|error| error.to_string());
        macro_rules! call { ($library:expr, $name:literal) => { unsafe { $library.get($name) }.map_err(|error| format!("{}: {error}", String::from_utf8_lossy($name)))? } }

        let find_processors: Symbol<unsafe extern "C" fn(*const c_char)> = call!(backend, b"ggml_backend_load_all_from_path");
        let usual: Symbol<unsafe extern "C" fn(c_int) -> *mut HowToHear> = call!(parakeet, b"parakeet_full_default_params_by_ref");
        let open_model: Symbol<unsafe extern "C" fn(*const c_char, PlaceToRun) -> Handle> = call!(parakeet, b"parakeet_init_from_file_with_params");
        let open_detector: Symbol<unsafe extern "C" fn(*const c_char, DetectorPlace) -> Handle> = call!(whisper, b"whisper_vad_init_from_file_with_params");
        let calls = Calls {
            hear: call!(parakeet, b"parakeet_full"), count: call!(parakeet, b"parakeet_full_n_segments"), text: call!(parakeet, b"parakeet_full_get_segment_text"),
            detect: call!(whisper, b"whisper_vad_detect_speech_no_reset"), chances: call!(whisper, b"whisper_vad_probs"), forget: call!(whisper, b"whisper_vad_reset_state"),
        };
        unsafe {
            find_processors(written(folder)?.as_ptr());
            let how = usual(0).as_ref().copied().ok_or("no parameters")?;
            let model = open_model(written(&folder.join(super::parts::MODEL))?.as_ptr(), PlaceToRun { use_gpu: false, gpu_device: 0 });
            let detector = open_detector(written(&folder.join(super::parts::DETECTOR))?.as_ptr(), DetectorPlace { n_threads: 1, use_gpu: false, gpu_device: 0 });
            if model.is_null() || detector.is_null() { return Err("a model did not open".into()) }
            Ok(Engine { calls, model, detector, how: HowToHear { n_threads: threads(), no_context: true, ..how }, _libraries: vec![backend, parakeet, whisper] })
        }
    }

    /// How likely it is that someone speaks in this piece, from 0 to 1.
    pub fn chance_of_speech(&mut self, piece: &[f32]) -> f32 {
        unsafe {
            let chances = if (self.calls.detect)(self.detector, piece.as_ptr(), piece.len() as c_int) { (self.calls.chances)(self.detector) } else { std::ptr::null_mut() };
            if chances.is_null() { 0.0 } else { *chances }
        }
    }

    /// The next piece has nothing to do with the last one.
    pub fn forget_what_was_heard(&mut self) {
        unsafe { (self.calls.forget)(self.detector) }
    }

    pub fn write_down(&mut self, sound: &[f32]) -> Option<String> {
        unsafe {
            if (self.calls.hear)(self.model, self.how, sound.as_ptr(), sound.len() as c_int) != 0 { return None }
            let parts = (0..(self.calls.count)(self.model)).map(|at| (self.calls.text)(self.model, at)).filter(|text| !text.is_null()).map(|text| CStr::from_ptr(text).to_string_lossy().into_owned());
            Some(parts.collect::<Vec<_>>().join(" ").trim().to_string())
        }
    }
}

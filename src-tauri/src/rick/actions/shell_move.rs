//! Moving, copying and recycling, done by Windows itself: it knows other drives, big folders and the Recycle Bin. It
//! never writes over something, and never deletes what the Recycle Bin cannot keep.

use crate::rick::minds::Stop;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use windows::core::{Error, Interface, Ref, Result, HRESULT, HSTRING, PCWSTR};
use windows::Win32::Foundation::E_ABORT;
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_ALL, COINIT_APARTMENTTHREADED};
use windows::Win32::UI::Shell::{
    FileOperation, IFileOperation, IFileOperationProgressSink, IFileOperationProgressSink_Impl, IShellItem, SHCreateItemFromParsingName, FOFX_EARLYFAILURE, FOFX_RECYCLEONDELETE, FOF_ALLOWUNDO, FOF_NO_UI,
    FOF_RENAMEONCOLLISION, SIGDN_FILESYSPATH, TSF_DELETE_RECYCLE_IF_POSSIBLE,
};

pub enum Step {
    Move { from: PathBuf, folder: PathBuf, name: String },
    Copy { from: PathBuf, folder: PathBuf, name: String },
    Recycle { from: PathBuf },
}
#[derive(Clone, Debug)]
pub struct Moved { pub from: PathBuf, pub to: PathBuf }
/// Some may have been done before the one that failed.
pub struct Outcome { pub moved: Vec<Moved>, pub trouble: Option<String> }

#[derive(Default)]
struct Told { moved: Vec<Moved>, has_no_bin: bool }

#[windows_core::implement(IFileOperationProgressSink)]
struct Witness { told: Arc<Mutex<Told>>, stop: Stop, asked: Vec<PathBuf> }

fn path_of(item: Ref<IShellItem>) -> Option<PathBuf> {
    unsafe {
        let text = item.as_ref()?.GetDisplayName(SIGDN_FILESYSPATH).ok()?;
        let path = text.to_string().ok().map(PathBuf::from);
        CoTaskMemFree(Some(text.as_ptr() as _));
        path
    }
}
impl Witness {
    fn may_go_on(&self) -> Result<()> {
        if self.stop.is_asked() { Err(Error::from(E_ABORT)) } else { Ok(()) }
    }
    /// Windows also tells of each file inside a folder: only what was asked for matters.
    fn note(&self, from: Ref<IShellItem>, result: HRESULT, to: Ref<IShellItem>) -> Result<()> {
        if let (true, Some(from), Some(to)) = (result.is_ok(), path_of(from), path_of(to)) {
            if self.asked.contains(&from) { self.told.lock().unwrap().moved.push(Moved { from, to }) }
        }
        Ok(())
    }
}
#[allow(non_snake_case)]
impl IFileOperationProgressSink_Impl for Witness_Impl {
    fn PreMoveItem(&self, _: u32, _: Ref<IShellItem>, _: Ref<IShellItem>, _: &PCWSTR) -> Result<()> { self.may_go_on() }
    fn PostMoveItem(&self, _: u32, item: Ref<IShellItem>, _: Ref<IShellItem>, _: &PCWSTR, result: HRESULT, made: Ref<IShellItem>) -> Result<()> { self.note(item, result, made) }
    fn PreCopyItem(&self, _: u32, _: Ref<IShellItem>, _: Ref<IShellItem>, _: &PCWSTR) -> Result<()> { self.may_go_on() }
    fn PostCopyItem(&self, _: u32, item: Ref<IShellItem>, _: Ref<IShellItem>, _: &PCWSTR, result: HRESULT, made: Ref<IShellItem>) -> Result<()> { self.note(item, result, made) }
    fn PreDeleteItem(&self, flags: u32, _: Ref<IShellItem>) -> Result<()> {
        // Without this mark Windows would delete it for good: a drive without a bin, or a file too big for it.
        if flags & TSF_DELETE_RECYCLE_IF_POSSIBLE.0 as u32 == 0 {
            self.told.lock().unwrap().has_no_bin = true;
            return Err(Error::from(E_ABORT));
        }
        self.may_go_on()
    }
    fn PostDeleteItem(&self, _: u32, item: Ref<IShellItem>, result: HRESULT, made: Ref<IShellItem>) -> Result<()> { self.note(item, result, made) }
    fn StartOperations(&self) -> Result<()> { Ok(()) }
    fn FinishOperations(&self, _: HRESULT) -> Result<()> { Ok(()) }
    fn PreRenameItem(&self, _: u32, _: Ref<IShellItem>, _: &PCWSTR) -> Result<()> { Ok(()) }
    fn PostRenameItem(&self, _: u32, _: Ref<IShellItem>, _: &PCWSTR, _: HRESULT, _: Ref<IShellItem>) -> Result<()> { Ok(()) }
    fn PreNewItem(&self, _: u32, _: Ref<IShellItem>, _: &PCWSTR) -> Result<()> { Ok(()) }
    fn PostNewItem(&self, _: u32, _: Ref<IShellItem>, _: &PCWSTR, _: &PCWSTR, _: u32, _: HRESULT, _: Ref<IShellItem>) -> Result<()> { Ok(()) }
    fn UpdateProgress(&self, _: u32, _: u32) -> Result<()> { Ok(()) }
    fn ResetTimer(&self) -> Result<()> { Ok(()) }
    fn PauseTimer(&self) -> Result<()> { Ok(()) }
    fn ResumeTimer(&self) -> Result<()> { Ok(()) }
}

fn item(path: &std::path::Path) -> Result<IShellItem> {
    unsafe { SHCreateItemFromParsingName(&HSTRING::from(path.as_os_str()), None) }
}
fn ask_windows(steps: &[Step], witness: IFileOperationProgressSink) -> Result<()> {
    unsafe {
        let operation: IFileOperation = CoCreateInstance(&FileOperation, None, CLSCTX_ALL)?;
        operation.SetOperationFlags(FOF_NO_UI | FOF_ALLOWUNDO | FOF_RENAMEONCOLLISION | FOFX_RECYCLEONDELETE | FOFX_EARLYFAILURE)?;
        for step in steps {
            match step {
                Step::Move { from, folder, name } => operation.MoveItem(&item(from)?, &item(folder)?, &HSTRING::from(name), None)?,
                Step::Copy { from, folder, name } => operation.CopyItem(&item(from)?, &item(folder)?, &HSTRING::from(name), None)?,
                Step::Recycle { from } => operation.DeleteItem(&item(from)?, None)?,
            }
        }
        let noted = operation.Advise(&witness)?;
        let done = operation.PerformOperations();
        let was_cut = operation.GetAnyOperationsAborted().is_ok_and(|cut| cut.as_bool());
        let _ = operation.Unadvise(noted);
        done?;
        if was_cut { Err(Error::from(E_ABORT)) } else { Ok(()) }
    }
}

pub fn perform(steps: Vec<Step>, stop: &Stop) -> Outcome {
    let (told, stop) = (Arc::new(Mutex::new(Told::default())), stop.clone());
    let asked = steps.iter().map(|step| match step { Step::Move { from, .. } | Step::Copy { from, .. } | Step::Recycle { from } => from.clone() }).collect();
    let witness = Witness { told: told.clone(), stop, asked };
    // Windows asks for a thread of this kind, and the caller may be of another.
    let result = std::thread::spawn(move || unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok()?;
        let result = IFileOperationProgressSink::from(witness).cast().and_then(|witness| ask_windows(&steps, witness));
        CoUninitialize();
        result
    }).join().unwrap_or_else(|_| Err(Error::from(E_ABORT)));
    let told = std::mem::take(&mut *told.lock().unwrap());
    let trouble = match result {
        _ if told.has_no_bin => Some("the Recycle Bin cannot keep it, and Rick never deletes for good. The user can delete it by hand".into()),
        Err(error) => Some(format!("Windows did not let it finish: {}", error.message())),
        Ok(()) => None,
    };
    Outcome { moved: told.moved, trouble }
}

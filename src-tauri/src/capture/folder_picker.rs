//! The window of Windows for choosing a folder.

use std::path::PathBuf;
use windows::Win32::Foundation::HWND;
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_ALL, COINIT_APARTMENTTHREADED};
use windows::Win32::UI::Shell::{FileOpenDialog, IFileOpenDialog, FOS_FORCEFILESYSTEM, FOS_PICKFOLDERS, SIGDN_FILESYSPATH};

fn ask(owner: isize) -> windows::core::Result<PathBuf> {
    unsafe {
        let window: IFileOpenDialog = CoCreateInstance(&FileOpenDialog, None, CLSCTX_ALL)?;
        window.SetOptions(window.GetOptions()? | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM)?;
        window.Show(Some(HWND(owner as _)))?;
        let name = window.GetResult()?.GetDisplayName(SIGDN_FILESYSPATH)?;
        let path = name.to_string().map(PathBuf::from);
        CoTaskMemFree(Some(name.0 as _));
        Ok(path?)
    }
}

/// None when the user gives up. It needs a thread of its own kind.
pub fn pick(owner: isize) -> Option<PathBuf> {
    std::thread::spawn(move || {
        let started = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) };
        let chosen = ask(owner).ok();
        if started.is_ok() {
            unsafe { CoUninitialize() };
        }
        chosen
    }).join().ok()?
}

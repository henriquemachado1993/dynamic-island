//! What the shelf does with files: thumbnails, zip and the Windows share panel.

use std::fs::{File, OpenOptions};
use std::io::{Error, Result};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::WebviewWindow;
use windows::core::{factory, AgileReference, Interface, Ref, HSTRING};
use windows::ApplicationModel::DataTransfer::{DataRequestedEventArgs, DataTransferManager};
use windows::Foundation::TypedEventHandler;
use windows::Storage::{IStorageItem, StorageFile, StorageFolder};
use windows::Win32::Foundation::{HWND, SIZE};
use windows::Win32::Graphics::Gdi::{
    DeleteObject, GetDC, GetDIBits, GetObjectW, ReleaseDC, BITMAP, BITMAPINFO, BITMAPINFOHEADER, DIB_RGB_COLORS, HBITMAP,
};
use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
use windows::Win32::UI::Shell::{IDataTransferManagerInterop, IShellItemImageFactory, SHCreateItemFromParsingName, SIIGBF_RESIZETOFIT};
use zip::write::SimpleFileOptions;
use zip::ZipWriter;

/// Files the island made itself, so they are not announced as downloads.
pub static OWN: Mutex<Vec<PathBuf>> = Mutex::new(Vec::new());

/* ---------- thumbnails ---------- */

unsafe fn pixels(bitmap: HBITMAP) -> Option<(Vec<u8>, usize, usize)> {
    unsafe {
        let mut info = BITMAP::default();
        if GetObjectW(bitmap.into(), std::mem::size_of::<BITMAP>() as i32, Some(&mut info as *mut _ as _)) == 0 {
            return None;
        }
        let (w, h) = (info.bmWidth, info.bmHeight.abs());
        let mut format = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: w,
                biHeight: -h,
                biPlanes: 1,
                biBitCount: 32,
                ..Default::default()
            },
            ..Default::default()
        };
        let mut data = vec![0u8; (w * h * 4) as usize];
        let screen = GetDC(None);
        let rows = GetDIBits(screen, bitmap, 0, h as u32, Some(data.as_mut_ptr() as _), &mut format, DIB_RGB_COLORS);
        ReleaseDC(None, screen);
        if rows == 0 {
            return None;
        }
        // Windows gives BGRA with the colour already multiplied by the alpha; some give no alpha at all.
        let solid = data.chunks_exact(4).all(|p| p[3] == 0);
        for p in data.chunks_exact_mut(4) {
            p.swap(0, 2);
            if solid {
                p[3] = 255;
            } else if p[3] > 0 {
                let alpha = p[3] as u32;
                for c in &mut p[..3] {
                    *c = (*c as u32 * 255 / alpha).min(255) as u8;
                }
            }
        }
        Some((data, w as usize, h as usize))
    }
}

/// The same picture Explorer shows for the file.
#[tauri::command(async)]
pub fn thumb(path: String) -> Option<String> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let item: IShellItemImageFactory = SHCreateItemFromParsingName(&HSTRING::from(path), None).ok()?;
        let bitmap = item.GetImage(SIZE { cx: 96, cy: 96 }, SIIGBF_RESIZETOFIT).ok()?;
        let image = pixels(bitmap);
        let _ = DeleteObject(bitmap.into());
        let (rgba, w, h) = image?;
        crate::clips::png(&rgba, w, h).map(|p| crate::clips::data_url(&p))
    }
}

/* ---------- zip ---------- */

/// Creates "name.zip", or "name (2).zip" and so on: an existing file is never touched.
fn create(folder: &Path, name: &str) -> Result<(PathBuf, File)> {
    for n in 1..1000 {
        let path = folder.join(if n == 1 { format!("{name}.zip") } else { format!("{name} ({n}).zip") });
        match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(file) => return Ok((path, file)),
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {}
            Err(e) => return Err(e),
        }
    }
    Err(Error::other("no free name"))
}

/// The zip may be made inside a folder that goes into it, and must not swallow itself: it would never end.
fn is_target(path: &Path, target: &Path) -> bool {
    path.file_name() == target.file_name() && path.canonicalize().is_ok_and(|real| target.canonicalize().is_ok_and(|zip| zip == real))
}

fn put(zip: &mut ZipWriter<File>, path: &Path, name: &str, target: &Path) -> Result<()> {
    let options = SimpleFileOptions::default().large_file(true);
    if path.is_dir() {
        zip.add_directory(name, options)?;
        for entry in std::fs::read_dir(path)? {
            let entry = entry?;
            // Links are left out: they may lead back to a folder above.
            if !entry.file_type()?.is_symlink() && !is_target(&entry.path(), target) {
                put(zip, &entry.path(), &format!("{name}/{}", entry.file_name().to_string_lossy()), target)?;
            }
        }
        return Ok(());
    }
    let mut source = File::open(path)?;
    zip.start_file(name, options)?;
    std::io::copy(&mut source, zip)?;
    Ok(())
}

/// `group` names the zip when it holds more than one file.
fn pack(paths: &[PathBuf], group: &str) -> Result<PathBuf> {
    let first = paths.first().ok_or_else(|| Error::other("nothing to zip"))?;
    let folder = first.parent().ok_or_else(|| Error::other("no folder"))?;
    let stem = first.file_stem().unwrap_or_default().to_string_lossy();
    let (target, file) = create(folder, if paths.len() == 1 { &stem } else { group })?;
    OWN.lock().unwrap().push(target.clone());
    let mut zip = ZipWriter::new(file);
    let mut used = std::collections::HashSet::new();
    let filled = paths.iter().try_for_each(|path| {
        // Two files from different folders may share a name.
        let (stem, ext) = (path.file_stem().unwrap_or_default().to_string_lossy(), path.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default());
        let mut name = format!("{stem}{ext}");
        let mut n = 2;
        while !used.insert(name.to_lowercase()) {
            name = format!("{stem} ({n}){ext}");
            n += 1;
        }
        put(&mut zip, path, &name, &target)
    });
    let done = filled.and_then(|_| zip.finish().map_err(Error::from).map(drop));
    if let Err(e) = done {
        // Half a zip is worse than none, and this one is ours.
        let _ = std::fs::remove_file(&target);
        return Err(e);
    }
    Ok(target)
}

#[tauri::command]
pub async fn zip_files(paths: Vec<PathBuf>, group: String) -> std::result::Result<PathBuf, String> {
    tauri::async_runtime::spawn_blocking(move || pack(&paths, &group)).await.map_err(|e| e.to_string())?.map_err(|e| e.to_string())
}

/* ---------- share ---------- */

fn open_share(window: HWND, items: Vec<AgileReference<IStorageItem>>, title: String) -> windows::core::Result<()> {
    static LAST: Mutex<Option<i64>> = Mutex::new(None);
    let interop = factory::<DataTransferManager, IDataTransferManagerInterop>()?;
    let manager: DataTransferManager = unsafe { interop.GetForWindow(window)? };
    let mut last = LAST.lock().unwrap();
    if let Some(token) = last.take() {
        let _ = manager.RemoveDataRequested(token);
    }
    *last = Some(manager.DataRequested(&TypedEventHandler::new(move |_, args: Ref<DataRequestedEventArgs>| {
        let data = args.ok()?.Request()?.Data()?;
        data.Properties()?.SetTitle(&HSTRING::from(&title))?;
        let items = items.iter().map(|i| i.resolve().map(Some)).collect::<windows::core::Result<Vec<_>>>()?;
        data.SetStorageItemsReadOnly(&windows_collections::IIterable::<IStorageItem>::from(items))
    }))?);
    unsafe { interop.ShowShareUIForWindow(window) }
}

#[tauri::command(async)]
pub fn share_files(window: WebviewWindow, paths: Vec<PathBuf>, group: String) -> std::result::Result<(), String> {
    let items: Vec<AgileReference<IStorageItem>> = paths
        .iter()
        .filter_map(|path| {
            let name = HSTRING::from(path.as_os_str());
            let item: windows::core::Result<IStorageItem> = if path.is_dir() {
                StorageFolder::GetFolderFromPathAsync(&name).and_then(|w| w.get()).and_then(|f| f.cast())
            } else {
                StorageFile::GetFileFromPathAsync(&name).and_then(|w| w.get()).and_then(|f| f.cast())
            };
            AgileReference::new(&item.ok()?).ok()
        })
        .collect();
    if items.is_empty() {
        return Err("no file left".into());
    }
    let title = match paths.as_slice() {
        [one] => one.file_name().unwrap_or_default().to_string_lossy().into_owned(),
        _ => group,
    };
    let handle = window.hwnd().map_err(|e| e.to_string())?.0 as isize;
    let (tx, rx) = std::sync::mpsc::channel();
    window
        .run_on_main_thread(move || {
            let _ = tx.send(open_share(HWND(handle as _), items, title));
        })
        .map_err(|e| e.to_string())?;
    rx.recv().map_err(|e| e.to_string())?.map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;

    #[test]
    fn zips_files_and_folders_without_overwriting() {
        let root = std::env::temp_dir().join(format!("ilha-zip-{}", std::process::id()));
        std::fs::create_dir_all(root.join("pasta/dentro")).unwrap();
        std::fs::write(root.join("Relatório.txt"), "um").unwrap();
        std::fs::write(root.join("pasta/Relatório.txt"), "dois").unwrap();
        std::fs::write(root.join("pasta/dentro/x.txt"), "três").unwrap();
        std::fs::write(root.join("Arquivos.zip"), "meu").unwrap();
        let made = pack(&[root.join("Relatório.txt"), root.join("pasta/Relatório.txt"), root.join("pasta")], "Arquivos").unwrap();
        assert_eq!(made, root.join("Arquivos (2).zip"));
        assert_eq!(std::fs::read_to_string(root.join("Arquivos.zip")).unwrap(), "meu");
        let mut zip = zip::ZipArchive::new(File::open(&made).unwrap()).unwrap();
        for (name, text) in [("Relatório.txt", "um"), ("Relatório (2).txt", "dois"), ("pasta/dentro/x.txt", "três")] {
            let mut read = String::new();
            zip.by_name(name).unwrap().read_to_string(&mut read).unwrap();
            assert_eq!(read, text);
        }
        drop(zip);
        assert!(pack(&[root.join("sumiu.txt")], "").is_err());
        assert!(!root.join("sumiu.zip").exists());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_zip_made_inside_a_folder_it_packs_leaves_itself_out() {
        let root = std::env::temp_dir().join(format!("island-zip-inside-{}", std::process::id()));
        std::fs::create_dir_all(&root).unwrap();
        std::fs::write(root.join("a.txt"), "one").unwrap();
        let made = pack(&[root.join("a.txt"), root.clone()], "Files").unwrap();
        let zip = zip::ZipArchive::new(File::open(&made).unwrap()).unwrap();
        assert!(zip.file_names().any(|name| name.ends_with("/a.txt")));
        assert!(!zip.file_names().any(|name| name.ends_with("Files.zip")));
        drop(zip);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn windows_gives_a_thumbnail() {
        let icon = concat!(env!("CARGO_MANIFEST_DIR"), "\\icons\\128x128.png");
        assert!(thumb(icon.into()).unwrap().starts_with("data:image/png;base64,"));
        assert!(thumb("C:\\nao\\existe.png".into()).is_none());
    }
}

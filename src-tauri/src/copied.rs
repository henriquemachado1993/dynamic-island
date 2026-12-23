//! What was just copied, unless the app it came from asked for it to be left out of any history.

use arboard::{Clipboard, ImageData};
use windows::core::{w, PCWSTR};
use windows::Win32::Foundation::HGLOBAL;
use windows::Win32::System::DataExchange::{CloseClipboard, GetClipboardData, GetClipboardSequenceNumber, IsClipboardFormatAvailable, OpenClipboard, RegisterClipboardFormatW};
use windows::Win32::System::Memory::{GlobalLock, GlobalSize, GlobalUnlock};

const LONGEST_TEXT: usize = 20_000;
/// Password managers put one of these beside what they copy.
const KEEP_OUT: [PCWSTR; 2] = [w!("ExcludeClipboardContentFromMonitorProcessing"), w!("Clipboard Viewer Ignore")];
/// The one Windows' own history follows: zero means no.
const MAY_BE_KEPT: PCWSTR = w!("CanIncludeInClipboardHistory");

pub enum Copied { Text(String), Image(ImageData<'static>) }

fn is_there(name: PCWSTR) -> Option<u32> {
    unsafe {
        let format = RegisterClipboardFormatW(name);
        IsClipboardFormatAvailable(format).is_ok().then_some(format)
    }
}

/// None when it could not be read.
fn number_in(format: u32) -> Option<u32> {
    unsafe {
        OpenClipboard(None).ok()?;
        let read = || {
            let block = HGLOBAL(GetClipboardData(format).ok()?.0);
            if GlobalSize(block) < std::mem::size_of::<u32>() {
                return None;
            }
            let start = GlobalLock(block) as *const u32;
            let number = (!start.is_null()).then(|| start.read_unaligned());
            let _ = GlobalUnlock(block);
            number
        };
        let number = read();
        let _ = CloseClipboard();
        number
    }
}

/// `answer` is what the app says of being kept, if it says anything. Saying something that cannot be read counts as no.
fn may_be_kept(answer: Option<Option<u32>>) -> bool {
    answer.is_none_or(|number| number.is_some_and(|number| number != 0))
}

fn is_private() -> bool {
    KEEP_OUT.into_iter().any(|name| is_there(name).is_some()) || !may_be_kept(is_there(MAY_BE_KEPT).map(number_in))
}

fn read() -> Option<Copied> {
    let mut board = Clipboard::new().ok()?;
    match board.get_text() {
        Ok(text) => (!text.trim().is_empty() && text.len() <= LONGEST_TEXT).then_some(Copied::Text(text)),
        Err(_) => board.get_image().ok().map(Copied::Image),
    }
}

/// `number` is the count Windows keeps of the changes. If it moved on meanwhile, what was read may not be what was
/// checked: it is dropped, and the next look finds the newer one.
pub fn read_copied(number: u32) -> Option<Copied> {
    if is_private() {
        return None;
    }
    let copied = read()?;
    (!is_private() && unsafe { GetClipboardSequenceNumber() } == number).then_some(copied)
}

#[cfg(test)]
mod tests {
    use super::may_be_kept;

    #[test]
    fn an_app_that_says_no_is_heard() {
        assert!(may_be_kept(None) && may_be_kept(Some(Some(1))));
        assert!(!may_be_kept(Some(Some(0))) && !may_be_kept(Some(None)));
    }
}

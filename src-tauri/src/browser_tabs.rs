//! What a browser shows about its tabs, read the way a screen reader does: the name of every tab,
//! even in the background, and the address of the open one. Used only to recognize a site.

use windows::core::{Interface, Result};
use windows::Win32::Foundation::HWND;
use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_INPROC_SERVER};
use windows::Win32::System::Variant::VARIANT;
use windows::Win32::UI::Accessibility::{
    CUIAutomation8, IUIAutomation2, UIA_AutomationIdPropertyId, UIA_ButtonControlTypeId, IUIAutomationElement, IUIAutomationValuePattern, TreeScope_Descendants, UIA_ControlTypePropertyId,
    UIA_EditControlTypeId, UIA_TabItemControlTypeId, UIA_ValuePatternId, UIA_CONTROLTYPE_ID,
};

/// A browser that hangs must not hang the island.
const PATIENCE_MS: u32 = 500;

/// How browsers mark, in the tab's name, that it is making sound.
const AUDIBLE: [&str; 5] = ["audio playing", "playing audio", "reproduzindo áudio", "áudio em reprodução", "reprodução de áudio"];
/// Firefox puts a button inside the tab instead, only while there is sound to silence.
const SILENCES: [&str; 2] = ["mute tab", "silenciar aba"];
const FIREFOX: &str = "MozillaWindowClass";
const FIREFOX_ADDRESS: &str = "urlbar-input";

fn has_any(words: &[&str], text: &str) -> bool { let text = text.to_lowercase(); words.iter().any(|word| text.contains(word)) }

pub struct Tab { pub name: String, pub is_audible: bool }
impl Tab { pub fn named(name: &str) -> Self { Tab { name: name.into(), is_audible: has_any(&AUDIBLE, name) } } }

pub struct BrowserWindow {
    pub title: String,
    pub address: String,
    pub tabs: Vec<Tab>,
}

pub struct TabReader(IUIAutomation2);

impl TabReader {
    pub fn new() -> Result<Self> {
        unsafe {
            let reader: IUIAutomation2 = CoCreateInstance(&CUIAutomation8, None, CLSCTX_INPROC_SERVER)?;
            reader.SetConnectionTimeout(PATIENCE_MS)?;
            reader.SetTransactionTimeout(PATIENCE_MS)?;
            Ok(TabReader(reader))
        }
    }

    fn all(&self, window: &IUIAutomationElement, kind: UIA_CONTROLTYPE_ID) -> Result<Vec<IUIAutomationElement>> {
        unsafe {
            let wanted = self.0.CreatePropertyCondition(UIA_ControlTypePropertyId, &VARIANT::from(kind.0))?;
            let found = window.FindAll(TreeScope_Descendants, &wanted)?;
            (0..found.Length()?).map(|i| found.GetElement(i)).collect()
        }
    }

    fn is_silenceable(&self, tab: &IUIAutomationElement) -> bool {
        self.all(tab, UIA_ButtonControlTypeId).unwrap_or_default().iter().any(|button| unsafe { button.CurrentName() }.is_ok_and(|name| has_any(&SILENCES, &name.to_string())))
    }

    /// The address bar comes before any field of the page. The one of Firefox is of another kind, and has a name of its own.
    fn address(&self, window: &IUIAutomationElement, is_firefox: bool) -> Result<String> {
        unsafe {
            let wanted = if is_firefox { self.0.CreatePropertyCondition(UIA_AutomationIdPropertyId, &VARIANT::from(FIREFOX_ADDRESS))? }
                else { self.0.CreatePropertyCondition(UIA_ControlTypePropertyId, &VARIANT::from(UIA_EditControlTypeId.0))? };
            let bar = window.FindFirst(TreeScope_Descendants, &wanted)?;
            Ok(bar.GetCurrentPattern(UIA_ValuePatternId)?.cast::<IUIAutomationValuePattern>()?.CurrentValue()?.to_string())
        }
    }

    pub fn read(&self, handle: HWND, title: String) -> BrowserWindow {
        let Ok(window) = (unsafe { self.0.ElementFromHandle(handle) }) else { return BrowserWindow { title, address: String::new(), tabs: vec![] } };
        let is_firefox = unsafe { window.CurrentClassName() }.is_ok_and(|class| class.to_string() == FIREFOX);
        let read = |tab: &IUIAutomationElement| {
            let named = Tab::named(&unsafe { tab.CurrentName() }.ok()?.to_string());
            Some(Tab { is_audible: named.is_audible || is_firefox && self.is_silenceable(tab), ..named })
        };
        let tabs = self.all(&window, UIA_TabItemControlTypeId).unwrap_or_default().iter().filter_map(read).collect();
        BrowserWindow { title, address: self.address(&window, is_firefox).unwrap_or_default(), tabs }
    }
}

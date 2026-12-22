//! What a browser shows about its tabs, read the way a screen reader does: the name of every tab,
//! even in the background, and the address of the open one. Used only to recognize a site.

use windows::core::{Interface, Result};
use windows::Win32::Foundation::HWND;
use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_INPROC_SERVER};
use windows::Win32::System::Variant::VARIANT;
use windows::Win32::UI::Accessibility::{
    CUIAutomation8, IUIAutomation2, IUIAutomationElement, IUIAutomationValuePattern, TreeScope_Descendants, UIA_ControlTypePropertyId,
    UIA_EditControlTypeId, UIA_TabItemControlTypeId, UIA_ValuePatternId, UIA_CONTROLTYPE_ID,
};

/// A browser that hangs must not hang the island.
const PATIENCE_MS: u32 = 500;

pub struct BrowserWindow {
    pub title: String,
    pub address: String,
    pub tabs: Vec<String>,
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

    /// The address bar comes before any field of the page.
    fn address(&self, window: &IUIAutomationElement) -> Result<String> {
        unsafe {
            let wanted = self.0.CreatePropertyCondition(UIA_ControlTypePropertyId, &VARIANT::from(UIA_EditControlTypeId.0))?;
            let bar = window.FindFirst(TreeScope_Descendants, &wanted)?;
            Ok(bar.GetCurrentPattern(UIA_ValuePatternId)?.cast::<IUIAutomationValuePattern>()?.CurrentValue()?.to_string())
        }
    }

    pub fn read(&self, handle: HWND, title: String) -> BrowserWindow {
        let Ok(window) = (unsafe { self.0.ElementFromHandle(handle) }) else { return BrowserWindow { title, address: String::new(), tabs: vec![] } };
        let tabs = self.all(&window, UIA_TabItemControlTypeId).unwrap_or_default();
        let tabs = tabs.iter().filter_map(|tab| unsafe { tab.CurrentName() }.ok()).map(|name| name.to_string()).collect();
        BrowserWindow { title, address: self.address(&window).unwrap_or_default(), tabs }
    }
}

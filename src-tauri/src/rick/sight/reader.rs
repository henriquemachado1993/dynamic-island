//! What can be clicked in a window, read as a screen reader does. Only what is in sight, and never what is written in a field.
//! The click goes to the thing itself: the mouse of the user does not move.

use std::time::Duration;
use windows::core::{Interface, Result};
use windows::Win32::Foundation::HWND;
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED};
use windows::Win32::System::Variant::VARIANT;
use windows::Win32::UI::Accessibility::*;

/// A program that hangs must not hang the island.
const PATIENCE_MS: u32 = 3000;
/// The first time someone asks, a browser only begins to put its page together.
const READS_AGAIN_IN: Duration = Duration::from_millis(500);
const MOST_READINGS: usize = 4;
const LONGEST_NAME: usize = 160;

#[derive(Clone, Copy, PartialEq, Debug, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind { Link, Button, Tab, Field, Check, Menu, Item, Choice }
const KINDS: &[(UIA_CONTROLTYPE_ID, Kind)] = &[
    (UIA_HyperlinkControlTypeId, Kind::Link), (UIA_ButtonControlTypeId, Kind::Button), (UIA_SplitButtonControlTypeId, Kind::Button), (UIA_TabItemControlTypeId, Kind::Tab), (UIA_EditControlTypeId, Kind::Field), (UIA_CheckBoxControlTypeId, Kind::Check),
    (UIA_MenuItemControlTypeId, Kind::Menu), (UIA_ListItemControlTypeId, Kind::Item), (UIA_TreeItemControlTypeId, Kind::Item), (UIA_RadioButtonControlTypeId, Kind::Choice), (UIA_ComboBoxControlTypeId, Kind::Choice),
];

/// `is_of_page`: inside the page, and not one of the buttons of the program around it.
#[derive(Clone, PartialEq, Debug)]
pub struct Thing { pub kind: Kind, pub name: String, pub top: i32, pub is_of_page: bool }
#[derive(Clone, Debug, Default)]
pub struct Reading { pub address: Option<String>, pub has_password: bool, pub things: Vec<Thing> }

pub struct Eyes { ui: IUIAutomation2, asked: IUIAutomationCacheRequest, wanted: IUIAutomationCondition }
/// The things of a reading, each with what to click.
pub struct Seen { pub reading: Reading, handles: Vec<IUIAutomationElement> }

impl Eyes {
    pub fn open() -> Result<Self> {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            let ui: IUIAutomation2 = CoCreateInstance(&CUIAutomation8, None, CLSCTX_INPROC_SERVER)?;
            ui.SetConnectionTimeout(PATIENCE_MS)?;
            ui.SetTransactionTimeout(PATIENCE_MS)?;
            let asked = ui.CreateCacheRequest()?;
            for property in [UIA_NamePropertyId, UIA_ControlTypePropertyId, UIA_BoundingRectanglePropertyId, UIA_IsPasswordPropertyId, UIA_IsEnabledPropertyId, UIA_ValueValuePropertyId] { asked.AddProperty(property)? }
            let of = |property, value: VARIANT| ui.CreatePropertyCondition(property, &value);
            let mut kinds = of(UIA_ControlTypePropertyId, VARIANT::from(KINDS[0].0 .0))?;
            for (kind, _) in &KINDS[1..] { kinds = ui.CreateOrCondition(&kinds, &of(UIA_ControlTypePropertyId, VARIANT::from(kind.0))?)? }
            let wanted = ui.CreateAndCondition(&kinds, &of(UIA_IsOffscreenPropertyId, VARIANT::from(false))?)?;
            Ok(Eyes { ui, asked, wanted })
        }
    }
    /// The page, when there is one: the program around it is read as well.
    fn page(&self, window: &IUIAutomationElement) -> Option<IUIAutomationElement> {
        unsafe {
            let document = self.ui.CreatePropertyCondition(UIA_ControlTypePropertyId, &VARIANT::from(UIA_DocumentControlTypeId.0)).ok()?;
            window.FindFirstBuildCache(TreeScope_Descendants, &document, &self.asked).ok()
        }
    }
    fn look_once(&self, handle: HWND) -> Result<Seen> {
        unsafe {
            let window = self.ui.ElementFromHandle(handle)?;
            let page = self.page(&window);
            let area = page.as_ref().and_then(|page| page.CachedBoundingRectangle().ok());
            let address = page.as_ref().and_then(|page| page.GetCachedPropertyValue(UIA_ValueValuePropertyId).ok()).map(|value| value.to_string()).filter(|address| address.contains(':'));
            let found = window.FindAllBuildCache(TreeScope_Descendants, &self.wanted, &self.asked)?;
            let (mut reading, mut handles) = (Reading { address, ..Default::default() }, vec![]);
            for at in 0..found.Length()? {
                let one = found.GetElement(at)?;
                if one.CachedIsPassword()?.as_bool() { reading.has_password = true; continue }
                let (place, kind) = (one.CachedBoundingRectangle()?, one.CachedControlType()?);
                let name = one.CachedName()?.to_string().split_whitespace().collect::<Vec<_>>().join(" ").chars().take(LONGEST_NAME).collect::<String>();
                if name.is_empty() || place.right <= place.left || !one.CachedIsEnabled()?.as_bool() { continue }
                let Some((_, kind)) = KINDS.iter().find(|(id, _)| *id == kind) else { continue };
                let is_of_page = area.is_some_and(|area| place.top >= area.top && place.left >= area.left && place.bottom <= area.bottom.max(place.bottom) && place.top < area.bottom);
                reading.things.push(Thing { kind: *kind, name, top: place.top, is_of_page });
                handles.push(one);
            }
            Ok(Seen { reading, handles })
        }
    }
    /// `awaits_page`: a program that shows pages is read again until there is one.
    pub fn look(&self, handle: HWND, awaits_page: bool) -> Result<Seen> {
        let mut seen = self.look_once(handle)?;
        for _ in 1..MOST_READINGS {
            if !awaits_page || seen.reading.things.iter().any(|thing| thing.is_of_page) { break }
            std::thread::sleep(READS_AGAIN_IN);
            seen = self.look_once(handle)?;
        }
        Ok(seen)
    }
}
impl Seen {
    pub fn click(&self, at: usize) -> Result<()> {
        let one = &self.handles[at];
        unsafe {
            if let Ok(it) = one.GetCurrentPattern(UIA_InvokePatternId).and_then(|it| it.cast::<IUIAutomationInvokePattern>()) { return it.Invoke() }
            if let Ok(it) = one.GetCurrentPattern(UIA_SelectionItemPatternId).and_then(|it| it.cast::<IUIAutomationSelectionItemPattern>()) { return it.Select() }
            if let Ok(it) = one.GetCurrentPattern(UIA_TogglePatternId).and_then(|it| it.cast::<IUIAutomationTogglePattern>()) { return it.Toggle() }
            if let Ok(it) = one.GetCurrentPattern(UIA_ExpandCollapsePatternId).and_then(|it| it.cast::<IUIAutomationExpandCollapsePattern>()) { return it.Expand() }
            one.GetCurrentPattern(UIA_LegacyIAccessiblePatternId)?.cast::<IUIAutomationLegacyIAccessiblePattern>()?.DoDefaultAction()
        }
    }
}

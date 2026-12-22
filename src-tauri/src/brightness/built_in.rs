//! The screen of a laptop, through the interface Windows gives to its brightness (WMI).

use windows::core::{w, Result, BSTR};
use windows::Win32::System::Com::{CoCreateInstance, CoSetProxyBlanket, CLSCTX_INPROC_SERVER, EOAC_NONE, RPC_C_AUTHN_LEVEL_CALL, RPC_C_IMP_LEVEL_IMPERSONATE};
use windows::Win32::System::Rpc::{RPC_C_AUTHN_WINNT, RPC_C_AUTHZ_NONE};
use windows::Win32::System::Variant::VARIANT;
use windows::Win32::System::Wmi::{IWbemClassObject, IWbemLocator, IWbemServices, WbemLocator, WBEM_FLAG_FORWARD_ONLY, WBEM_FLAG_RETURN_IMMEDIATELY, WBEM_GENERIC_FLAG_TYPE};

const PATIENCE_MS: i32 = 3000;

fn connect() -> Result<IWbemServices> {
    unsafe {
        let locator: IWbemLocator = CoCreateInstance(&WbemLocator, None, CLSCTX_INPROC_SERVER)?;
        let none = BSTR::new();
        let services = locator.ConnectServer(&BSTR::from("ROOT\\WMI"), &none, &none, &none, 0, &none, None)?;
        CoSetProxyBlanket(&services, RPC_C_AUTHN_WINNT, RPC_C_AUTHZ_NONE, None, RPC_C_AUTHN_LEVEL_CALL, RPC_C_IMP_LEVEL_IMPERSONATE, None, EOAC_NONE)?;
        Ok(services)
    }
}

/// An error on a computer without a screen of its own.
fn first(services: &IWbemServices, class: &str) -> Result<IWbemClassObject> {
    unsafe {
        let query = BSTR::from(format!("SELECT * FROM {class} WHERE Active = TRUE"));
        let how = WBEM_GENERIC_FLAG_TYPE(WBEM_FLAG_FORWARD_ONLY.0 | WBEM_FLAG_RETURN_IMMEDIATELY.0);
        let answers = services.ExecQuery(&BSTR::from("WQL"), &query, how, None)?;
        let (mut found, mut count) = ([None], 0);
        answers.Next(PATIENCE_MS, &mut found, &mut count).ok()?;
        found[0].take().ok_or_else(windows::core::Error::empty)
    }
}

pub fn read() -> Option<u8> {
    let screen = first(&connect().ok()?, "WmiMonitorBrightness").ok()?;
    let mut level = VARIANT::default();
    unsafe { screen.Get(w!("CurrentBrightness"), 0, &mut level, None, None) }.ok()?;
    i32::try_from(&level).ok().map(|level| level.clamp(0, 100) as u8)
}

pub fn set(percent: u8) -> Result<()> {
    let services = connect()?;
    let (class, method) = (BSTR::from("WmiMonitorBrightnessMethods"), BSTR::from("WmiSetBrightness"));
    let screen = first(&services, "WmiMonitorBrightnessMethods")?;
    unsafe {
        let mut path = VARIANT::default();
        screen.Get(w!("__PATH"), 0, &mut path, None, None)?;
        let (mut description, mut wanted) = (None, None);
        services.GetObject(&class, Default::default(), None, Some(&mut description), None)?;
        description.ok_or_else(windows::core::Error::empty)?.GetMethod(&method, 0, &mut wanted, std::ptr::null_mut())?;
        let values = wanted.ok_or_else(windows::core::Error::empty)?.SpawnInstance(0)?;
        // Seconds the change may take, and the percent.
        values.Put(w!("Timeout"), 0, &VARIANT::from(0i32), 0)?;
        values.Put(w!("Brightness"), 0, &VARIANT::from(percent), 0)?;
        services.ExecMethod(&BSTR::try_from(&path)?, &method, Default::default(), None, &values, None, None)
    }
}

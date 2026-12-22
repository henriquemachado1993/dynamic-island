//! Tells the page when the internet goes and comes back. Windows says so: nothing is sent to find out.

use tauri::{AppHandle, Emitter};
use windows::core::Result;
use windows::Networking::Connectivity::{NetworkConnectivityLevel, NetworkInformation, NetworkStatusChangedEventHandler};

#[derive(serde::Serialize, Clone, Copy, Debug, PartialEq)]
pub struct Connection {
    online: bool,
    /// Some network answers, even if it leads nowhere.
    network: bool,
}

fn read() -> Result<Connection> {
    let levels = NetworkInformation::GetConnectionProfiles()?.into_iter().filter_map(|profile| profile.GetNetworkConnectivityLevel().ok());
    let levels: Vec<_> = levels.collect();
    Ok(Connection { online: levels.contains(&NetworkConnectivityLevel::InternetAccess), network: levels.iter().any(|level| *level != NetworkConnectivityLevel::None) })
}

pub fn start(app: AppHandle) {
    let handler = NetworkStatusChangedEventHandler::new(move |_| {
        if let Ok(connection) = read() {
            let _ = app.emit("internet", connection);
        }
        Ok(())
    });
    // It lasts as long as the app.
    let _ = NetworkInformation::NetworkStatusChanged(&handler);
}

#[tauri::command(async)]
pub fn internet() -> Option<Connection> {
    read().ok()
}

#[cfg(test)]
mod tests {
    /// `cargo test connection_now -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn connection_now() {
        println!("{:?}", super::read());
    }
}

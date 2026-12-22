//! Roughly where the computer is, from Windows' own location service. The user controls it in the privacy settings.

use windows::Devices::Geolocation::{GeolocationAccessStatus, Geolocator};
use windows::Foundation::TimeSpan;

const HOUR: TimeSpan = TimeSpan { Duration: 3600 * 10_000_000 };
const PATIENCE: TimeSpan = TimeSpan { Duration: 15 * 10_000_000 };

#[derive(Debug, PartialEq, serde::Serialize)]
pub struct Place { lat: f64, lon: f64 }

/// Kept to one decimal, about 11 km: enough for the weather, and it does not tell the street.
fn roughly(degrees: f64) -> f64 {
    (degrees * 10.0).round() / 10.0
}

fn locate() -> windows::core::Result<Place> {
    let found = Geolocator::new()?.GetGeopositionAsyncWithAgeAndTimeout(HOUR, PATIENCE)?.get()?;
    let point = found.Coordinate()?.Point()?.Position()?;
    Ok(Place { lat: roughly(point.Latitude), lon: roughly(point.Longitude) })
}

/// Fails with "denied" when location is off, or "failed" when Windows could not tell.
#[tauri::command(async)]
pub fn where_am_i() -> Result<Place, &'static str> {
    let access = Geolocator::RequestAccessAsync().and_then(|request| request.get());
    if access != Ok(GeolocationAccessStatus::Allowed) {
        return Err("denied");
    }
    locate().map_err(|_| "failed")
}

#[tauri::command]
pub fn location_privacy() {
    crate::shell::open_settings("privacy-location");
}

#[cfg(test)]
mod tests {
    use super::roughly;

    #[test]
    fn the_exact_spot_is_not_kept() {
        assert_eq!([-8.063149, -34.871139, 0.04].map(roughly), [-8.1, -34.9, 0.0]);
    }
}

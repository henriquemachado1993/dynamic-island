//! Where the picture comes from: a screen, a part of it or a window, as Windows draws it.

use super::graphics::Graphics;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use windows::core::{factory, Error, Interface, Result};
use windows::Foundation::TypedEventHandler;
use windows::Graphics::Capture::{Direct3D11CaptureFramePool, GraphicsCaptureItem, GraphicsCaptureSession};
use windows::Graphics::DirectX::DirectXPixelFormat;
use windows::Graphics::SizeInt32;
use windows::Win32::Foundation::{E_FAIL, HWND};
use windows::Win32::Graphics::Direct3D11::{ID3D11RenderTargetView, ID3D11Texture2D, D3D11_BOX};
use windows::Win32::Graphics::Gdi::HMONITOR;
use windows::Win32::System::WinRT::Direct3D11::IDirect3DDxgiInterfaceAccess;
use windows::Win32::System::WinRT::Graphics::Capture::IGraphicsCaptureItemInterop;

/// In real pixels, counted from the corner of the screen.
#[derive(Clone, Copy, Debug, PartialEq, serde::Deserialize, serde::Serialize)]
pub struct Area { pub x: u32, pub y: u32, pub w: u32, pub h: u32 }

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Target { Screen { monitor: isize, area: Option<Area> }, Window(isize) }

pub struct Source {
    pool: Direct3D11CaptureFramePool,
    session: GraphicsCaptureSession,
    size: SizeInt32,
    crop: Area,
    /// The last picture, kept because Windows only sends one when something changed.
    pub held: ID3D11Texture2D,
    pub is_filled: bool,
    pub is_gone: Arc<AtomicBool>,
}

const PICTURES: i32 = 2;
const FORMAT: DirectXPixelFormat = DirectXPixelFormat::B8G8R8A8UIntNormalized;

fn item_of(target: Target) -> Result<GraphicsCaptureItem> {
    let interop = factory::<GraphicsCaptureItem, IGraphicsCaptureItemInterop>()?;
    unsafe {
        match target {
            Target::Screen { monitor, .. } => interop.CreateForMonitor(HMONITOR(monitor as _)),
            Target::Window(window) => interop.CreateForWindow(HWND(window as _)),
        }
    }
}

/// What of `area` fits in a picture this big.
pub fn inside(area: Option<Area>, w: u32, h: u32) -> Area {
    let area = area.unwrap_or(Area { x: 0, y: 0, w, h });
    let (x, y) = (area.x.min(w.saturating_sub(1)), area.y.min(h.saturating_sub(1)));
    Area { x, y, w: area.w.clamp(1, (w - x).max(1)), h: area.h.clamp(1, (h - y).max(1)) }
}

impl Source {
    pub fn open(graphics: &Graphics, target: Target, cursor: bool) -> Result<Self> {
        let item = item_of(target)?;
        let size = item.Size()?;
        let area = if let Target::Screen { area, .. } = target { area } else { None };
        let crop = inside(area, size.Width.max(1) as u32, size.Height.max(1) as u32);
        let pool = Direct3D11CaptureFramePool::CreateFreeThreaded(&graphics.shared, FORMAT, PICTURES, size)?;
        let session = pool.CreateCaptureSession(&item)?;
        // Older versions of Windows have neither: the pointer shows and so does the border.
        let _ = session.SetIsCursorCaptureEnabled(cursor);
        let _ = session.SetIsBorderRequired(false);
        let is_gone = Arc::new(AtomicBool::new(false));
        let flag = is_gone.clone();
        item.Closed(&TypedEventHandler::new(move |_, _| { flag.store(true, Ordering::Relaxed); Ok(()) }))?;
        session.StartCapture()?;
        Ok(Source { pool, session, size, crop, held: graphics.picture(crop.w, crop.h)?, is_filled: false, is_gone })
    }

    pub fn size(&self) -> (u32, u32) {
        (self.crop.w, self.crop.h)
    }

    /// Takes the newest picture Windows has, if there is one.
    pub fn refresh(&mut self, graphics: &Graphics) -> Result<bool> {
        let mut newest = None;
        while let Ok(frame) = self.pool.TryGetNextFrame() {
            newest = Some(frame);
        }
        let Some(frame) = newest else { return Ok(false) };
        let size = frame.ContentSize()?;
        let picture: ID3D11Texture2D = unsafe { frame.Surface()?.cast::<IDirect3DDxgiInterfaceAccess>()?.GetInterface()? };
        // A window made bigger is cut, and one made smaller leaves black around it: a video has one size.
        let (w, h) = (size.Width.min(self.size.Width).max(0) as u32, size.Height.min(self.size.Height).max(0) as u32);
        let (right, bottom) = ((self.crop.x + self.crop.w).min(w), (self.crop.y + self.crop.h).min(h));
        unsafe {
            if right < self.crop.x + self.crop.w || bottom < self.crop.y + self.crop.h {
                let mut view: Option<ID3D11RenderTargetView> = None;
                graphics.device.CreateRenderTargetView(&self.held, None, Some(&mut view))?;
                graphics.context.ClearRenderTargetView(&view.unwrap(), &[0.0, 0.0, 0.0, 1.0]);
            }
            if right > self.crop.x && bottom > self.crop.y {
                let part = D3D11_BOX { left: self.crop.x, top: self.crop.y, front: 0, right, bottom, back: 1 };
                graphics.context.CopySubresourceRegion(&self.held, 0, 0, 0, 0, &picture, 0, Some(&part));
            }
        }
        frame.Close()?;
        if size != self.size && size.Width > 0 && size.Height > 0 {
            self.size = size;
            self.pool.Recreate(&graphics.shared, FORMAT, PICTURES, size)?;
        }
        self.is_filled = true;
        Ok(true)
    }

    pub fn wait_first(&mut self, graphics: &Graphics) -> Result<()> {
        let started = Instant::now();
        while !self.refresh(graphics)? {
            if started.elapsed() > Duration::from_secs(2) {
                return Err(Error::new(E_FAIL, "Windows sent no picture"));
            }
            std::thread::sleep(Duration::from_millis(5));
        }
        Ok(())
    }
}

impl Drop for Source {
    fn drop(&mut self) {
        let _ = self.session.Close();
        let _ = self.pool.Close();
    }
}

#[cfg(test)]
mod tests {
    use super::{inside, Area};

    #[test]
    fn an_area_never_leaves_the_picture() {
        assert_eq!(inside(None, 1920, 1080), Area { x: 0, y: 0, w: 1920, h: 1080 });
        assert_eq!(inside(Some(Area { x: 1900, y: 10, w: 300, h: 40 }), 1920, 1080), Area { x: 1900, y: 10, w: 20, h: 40 });
        assert_eq!(inside(Some(Area { x: 5000, y: 5000, w: 0, h: 0 }), 100, 100), Area { x: 99, y: 99, w: 1, h: 1 });
    }
}

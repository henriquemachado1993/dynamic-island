//! The graphics card, as each part of the capture needs to see it.

use windows::core::{Interface, Result};
use windows::Graphics::DirectX::Direct3D11::IDirect3DDevice;
use windows::Win32::Foundation::HMODULE;
use windows::Win32::Graphics::Direct3D::{D3D_DRIVER_TYPE, D3D_DRIVER_TYPE_HARDWARE, D3D_DRIVER_TYPE_WARP};
use windows::Win32::Graphics::Direct3D11::*;
use windows::Win32::Graphics::Dxgi::Common::{DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_SAMPLE_DESC};
use windows::Win32::Graphics::Dxgi::IDXGIDevice;
use windows::Win32::System::WinRT::Direct3D11::CreateDirect3D11DeviceFromDXGIDevice;

pub struct Graphics {
    pub device: ID3D11Device,
    pub context: ID3D11DeviceContext,
    pub shared: IDirect3DDevice,
}

fn create(kind: D3D_DRIVER_TYPE) -> Result<(ID3D11Device, ID3D11DeviceContext)> {
    let (mut device, mut context) = (None, None);
    let flags = D3D11_CREATE_DEVICE_BGRA_SUPPORT | D3D11_CREATE_DEVICE_VIDEO_SUPPORT;
    unsafe { D3D11CreateDevice(None, kind, HMODULE::default(), flags, None, D3D11_SDK_VERSION, Some(&mut device), None, Some(&mut context))? };
    Ok((device.unwrap(), context.unwrap()))
}

impl Graphics {
    pub fn new() -> Result<Self> {
        let (device, context) = create(D3D_DRIVER_TYPE_HARDWARE).or_else(|_| create(D3D_DRIVER_TYPE_WARP))?;
        // The encoder uses the card from threads of its own.
        unsafe { let _ = device.cast::<ID3D11Multithread>()?.SetMultithreadProtected(true); }
        let shared = unsafe { CreateDirect3D11DeviceFromDXGIDevice(&device.cast::<IDXGIDevice>()?)? }.cast()?;
        Ok(Graphics { device, context, shared })
    }

    pub fn picture(&self, w: u32, h: u32) -> Result<ID3D11Texture2D> {
        let look = describe(w, h, D3D11_USAGE_DEFAULT, (D3D11_BIND_RENDER_TARGET.0 | D3D11_BIND_SHADER_RESOURCE.0) as u32, 0);
        let mut made = None;
        unsafe { self.device.CreateTexture2D(&look, None, Some(&mut made))? };
        Ok(made.unwrap())
    }

    /// The pixels as red, green, blue and alpha.
    pub fn read(&self, picture: &ID3D11Texture2D) -> Result<(Vec<u8>, usize, usize)> {
        unsafe {
            let mut look = D3D11_TEXTURE2D_DESC::default();
            picture.GetDesc(&mut look);
            let (w, h) = (look.Width as usize, look.Height as usize);
            let mut copy = None;
            self.device.CreateTexture2D(&describe(look.Width, look.Height, D3D11_USAGE_STAGING, 0, D3D11_CPU_ACCESS_READ.0 as u32), None, Some(&mut copy))?;
            let copy = copy.unwrap();
            self.context.CopyResource(&copy, picture);
            let mut mapped = D3D11_MAPPED_SUBRESOURCE::default();
            self.context.Map(&copy, 0, D3D11_MAP_READ, 0, Some(&mut mapped))?;
            let mut rgba = Vec::with_capacity(w * h * 4);
            for y in 0..h {
                let row = std::slice::from_raw_parts((mapped.pData as *const u8).add(y * mapped.RowPitch as usize), w * 4);
                rgba.extend(row.chunks_exact(4).flat_map(|p| straight([p[2], p[1], p[0], p[3]])));
            }
            self.context.Unmap(&copy, 0);
            Ok((rgba, w, h))
        }
    }
}

/// Windows gives the colours already multiplied by the alpha: it matters at the round corners of a window.
fn straight([r, g, b, a]: [u8; 4]) -> [u8; 4] {
    if a == 255 || a == 0 {
        return [r, g, b, a];
    }
    let whole = |c: u8| (c as u32 * 255 / a as u32).min(255) as u8;
    [whole(r), whole(g), whole(b), a]
}

fn describe(w: u32, h: u32, usage: D3D11_USAGE, bind: u32, cpu: u32) -> D3D11_TEXTURE2D_DESC {
    D3D11_TEXTURE2D_DESC {
        Width: w, Height: h, MipLevels: 1, ArraySize: 1, Format: DXGI_FORMAT_B8G8R8A8_UNORM,
        SampleDesc: DXGI_SAMPLE_DESC { Count: 1, Quality: 0 },
        Usage: usage, BindFlags: bind, CPUAccessFlags: cpu, MiscFlags: 0,
    }
}

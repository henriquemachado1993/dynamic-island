//! Turns the picture of the screen into the size and colours the video uses, on the graphics card.

use super::graphics::Graphics;
use std::mem::ManuallyDrop;
use windows::core::{Interface, Result};
use windows::Win32::Foundation::RECT;
use windows::Win32::Graphics::Direct3D11::*;
use windows::Win32::Graphics::Dxgi::Common::DXGI_RATIONAL;

pub struct Converter {
    device: ID3D11VideoDevice,
    context: ID3D11VideoContext,
    plan: ID3D11VideoProcessorEnumerator,
    processor: ID3D11VideoProcessor,
}

/// The matrix of HD video (bit 2), with the values from 16 to 235 (bit 4).
const HD_VIDEO: u32 = 1 << 2 | 1 << 4;

impl Converter {
    pub fn new(graphics: &Graphics, from: (u32, u32), to: (u32, u32)) -> Result<Self> {
        let (device, context) = (graphics.device.cast::<ID3D11VideoDevice>()?, graphics.context.cast::<ID3D11VideoContext>()?);
        let rate = DXGI_RATIONAL { Numerator: 60, Denominator: 1 };
        let content = D3D11_VIDEO_PROCESSOR_CONTENT_DESC {
            InputFrameFormat: D3D11_VIDEO_FRAME_FORMAT_PROGRESSIVE, InputFrameRate: rate, InputWidth: from.0, InputHeight: from.1,
            OutputFrameRate: rate, OutputWidth: to.0, OutputHeight: to.1, Usage: D3D11_VIDEO_USAGE_PLAYBACK_NORMAL,
        };
        unsafe {
            let plan = device.CreateVideoProcessorEnumerator(&content)?;
            let processor = device.CreateVideoProcessor(&plan, 0)?;
            context.VideoProcessorSetStreamColorSpace(&processor, 0, &D3D11_VIDEO_PROCESSOR_COLOR_SPACE { _bitfield: 0 });
            context.VideoProcessorSetOutputColorSpace(&processor, &D3D11_VIDEO_PROCESSOR_COLOR_SPACE { _bitfield: HD_VIDEO });
            // Filters meant for films would change what is on the screen.
            context.VideoProcessorSetStreamAutoProcessingMode(&processor, 0, false);
            context.VideoProcessorSetOutputTargetRect(&processor, true, Some(&RECT { left: 0, top: 0, right: to.0 as i32, bottom: to.1 as i32 }));
            Ok(Converter { device, context, plan, processor })
        }
    }

    pub fn convert(&self, from: &ID3D11Texture2D, to: &ID3D11Texture2D, slice: u32) -> Result<()> {
        let source = D3D11_VIDEO_PROCESSOR_INPUT_VIEW_DESC { FourCC: 0, ViewDimension: D3D11_VPIV_DIMENSION_TEXTURE2D, Anonymous: Default::default() };
        let target = D3D11_VIDEO_PROCESSOR_OUTPUT_VIEW_DESC {
            ViewDimension: D3D11_VPOV_DIMENSION_TEXTURE2DARRAY,
            Anonymous: D3D11_VIDEO_PROCESSOR_OUTPUT_VIEW_DESC_0 { Texture2DArray: D3D11_TEX2D_ARRAY_VPOV { MipSlice: 0, FirstArraySlice: slice, ArraySize: 1 } },
        };
        unsafe {
            let (mut seen, mut drawn) = (None, None);
            self.device.CreateVideoProcessorInputView(from, &self.plan, &source, Some(&mut seen))?;
            self.device.CreateVideoProcessorOutputView(to, &self.plan, &target, Some(&mut drawn))?;
            let mut stream = D3D11_VIDEO_PROCESSOR_STREAM { Enable: true.into(), pInputSurface: ManuallyDrop::new(seen), ..Default::default() };
            let done = self.context.VideoProcessorBlt(&self.processor, &drawn.unwrap(), 0, std::slice::from_ref(&stream));
            ManuallyDrop::drop(&mut stream.pInputSurface);
            done
        }
    }
}

/// The size of the video: no taller than `tallest`, even on both sides, and no wider than the card can compress.
pub fn video_size((w, h): (u32, u32), tallest: Option<u32>) -> (u32, u32) {
    const LONGEST: u32 = 4096;
    let shorter = |side: u32, most: u32| (most as f64 / side as f64).min(1.0);
    let scale = shorter(w.max(h), LONGEST).min(tallest.map_or(1.0, |most| shorter(w.min(h), most)));
    let even = |side: u32| (((side as f64 * scale) as u32) & !1).max(64);
    (even(w), even(h))
}

#[cfg(test)]
mod tests {
    use super::video_size;

    #[test]
    fn a_video_is_even_and_never_grows() {
        assert_eq!(video_size((1921, 1081), Some(1080)), (1918, 1080));
        assert_eq!(video_size((3840, 2160), Some(1080)), (1920, 1080));
        assert_eq!(video_size((801, 333), Some(1080)), (800, 332));
        assert_eq!(video_size((1080, 1920), Some(720)), (720, 1280));
        assert_eq!(video_size((7680, 2160), None), (4096, 1152));
        assert_eq!(video_size((30, 20), None), (64, 64));
    }
}

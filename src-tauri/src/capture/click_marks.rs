//! A ring around the pointer while a button is held, drawn on the picture and never on the real screen.

use super::graphics::Graphics;
use windows::core::{Interface, Result};
use windows::Win32::Foundation::{POINT, RECT};
use windows::Win32::Graphics::Direct3D11::{ID3D11DeviceContext1, ID3D11RenderTargetView, ID3D11Texture2D};
use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON, VK_RBUTTON};
use windows::Win32::UI::WindowsAndMessaging::GetCursorPos;

const OUTER: i32 = 26;
const INNER: i32 = 21;
const AMBER: [f32; 4] = [1.0, 0.69, 0.18, 1.0];

pub struct ClickMarks { canvas: ID3D11Texture2D, view: ID3D11RenderTargetView, context: ID3D11DeviceContext1, size: (u32, u32), origin: (i32, i32) }

/// The card fills rectangles without any drawing program, so a ring is one or two for each line.
fn ring((x, y): (i32, i32), (w, h): (u32, u32)) -> Vec<RECT> {
    let half = |radius: i32, line: i32| ((radius * radius - line * line).max(0) as f64).sqrt().round() as i32;
    let mut lines = vec![];
    for line in -OUTER..=OUTER {
        let (out, hole) = (half(OUTER, line), if line.abs() < INNER { half(INNER, line) } else { 0 });
        for (left, right) in if hole > 0 { vec![(x - out, x - hole), (x + hole, x + out)] } else { vec![(x - out, x + out)] } {
            let part = RECT { left: left.clamp(0, w as i32), right: right.clamp(0, w as i32), top: (y + line).clamp(0, h as i32), bottom: (y + line + 1).clamp(0, h as i32) };
            if part.left < part.right && part.top < part.bottom {
                lines.push(part);
            }
        }
    }
    lines
}

impl ClickMarks {
    pub fn new(graphics: &Graphics, size: (u32, u32), origin: (i32, i32)) -> Result<Self> {
        let canvas = graphics.picture(size.0, size.1)?;
        let mut view = None;
        unsafe { graphics.device.CreateRenderTargetView(&canvas, None, Some(&mut view))? };
        Ok(ClickMarks { canvas, view: view.unwrap(), context: graphics.context.cast()?, size, origin })
    }

    pub fn draw(&self, graphics: &Graphics, picture: &ID3D11Texture2D) -> Result<ID3D11Texture2D> {
        let is_held = [VK_LBUTTON, VK_RBUTTON].into_iter().any(|button| unsafe { GetAsyncKeyState(button.0 as i32) } < 0);
        let mut at = POINT::default();
        if !is_held || unsafe { GetCursorPos(&mut at) }.is_err() {
            return Ok(picture.clone());
        }
        unsafe {
            graphics.context.CopyResource(&self.canvas, picture);
            let lines = ring((at.x - self.origin.0, at.y - self.origin.1), self.size);
            if !lines.is_empty() {
                self.context.ClearView(&self.view, &AMBER, Some(&lines));
            }
        }
        Ok(self.canvas.clone())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_ring_is_open_in_the_middle_and_stays_inside() {
        let whole = ring((100, 100), (400, 400));
        assert_eq!(whole.iter().filter(|r| r.top == 100).count(), 2);
        assert!(whole.iter().all(|r| r.left >= 74 && r.right <= 126));
        assert!(ring((0, 0), (400, 400)).iter().all(|r| r.left >= 0 && r.top >= 0));
        assert!(ring((900, 900), (400, 400)).is_empty());
    }
}

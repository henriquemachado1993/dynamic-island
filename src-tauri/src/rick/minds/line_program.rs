//! A program that stays open and talks in lines of JSON. It ends when this is dropped.

use super::{Fail, Stop};
use serde_json::Value;
use std::io::{BufRead, BufReader, Write};
use std::os::windows::process::CommandExt;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError};
use std::time::Duration;
use windows::Win32::System::Threading::CREATE_NO_WINDOW;

const LOOKS_EVERY: Duration = Duration::from_millis(50);

pub struct LineProgram { child: Child, input: ChildStdin, lines: Receiver<Value> }

impl LineProgram {
    pub fn start(mut command: Command) -> Result<Self, Fail> {
        // What it complains about is not read: a full pipe would stop it.
        command.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).creation_flags(CREATE_NO_WINDOW.0);
        let mut child = command.spawn().map_err(|_| Fail::Missing)?;
        let (input, output) = (child.stdin.take().ok_or(Fail::Offline)?, child.stdout.take().ok_or(Fail::Offline)?);
        let (tell, lines) = channel();
        std::thread::spawn(move || {
            for line in BufReader::new(output).split(b'\n').map_while(Result::ok) {
                if serde_json::from_slice(&line).is_ok_and(|value| tell.send(value).is_err()) { break }
            }
        });
        Ok(LineProgram { child, input, lines })
    }

    pub fn write(&mut self, message: &Value) -> Result<(), Fail> {
        self.input.write_all(format!("{message}\n").as_bytes()).and_then(|()| self.input.flush()).map_err(|_| Fail::Offline)
    }

    /// The first line that `pick` wants.
    pub fn wait_for<T>(&mut self, stop: &Stop, mut pick: impl FnMut(Value) -> Option<T>) -> Result<T, Fail> {
        loop {
            if let Some(reason) = stop.reason() { return Err(reason) }
            match self.lines.recv_timeout(LOOKS_EVERY) {
                Ok(line) => if let Some(found) = pick(line) { return Ok(found) },
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => return Err(Fail::Offline),
            }
        }
    }
}
impl Drop for LineProgram {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

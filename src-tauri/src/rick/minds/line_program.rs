//! A program that stays open and talks in lines of JSON. It ends when this is dropped.

use super::{trouble, Fail, Stop};
use crate::footprint::roles::{self, Role};
use crate::rick::voice::speech::tied_program::Tie;
use serde_json::Value;
use std::io::{BufRead, BufReader, Write};
use std::os::windows::process::CommandExt;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use windows::Win32::System::Threading::CREATE_NO_WINDOW;

const LOOKS_EVERY: Duration = Duration::from_millis(50);
const ENDS_WITHIN: Duration = Duration::from_secs(2);

pub struct LineProgram { child: Child, input: Option<ChildStdin>, lines: Receiver<Value>, complaints: Arc<Mutex<String>>, _tie: Option<Tie> }

impl LineProgram {
    /// The program of an AI.
    pub fn start(command: Command) -> Result<Self, Fail> { let name = roles::name_of(&command); LineProgram::start_as(Role::Mind, &name, command) }
    pub fn of_the_island(command: Command) -> Result<Self, Fail> { LineProgram::start_as(Role::Island, "", command) }
    fn start_as(role: Role, name: &str, mut command: Command) -> Result<Self, Fail> {
        command.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).creation_flags(CREATE_NO_WINDOW.0);
        let mut child = command.spawn().map_err(|_| Fail::Missing)?;
        roles::note(child.id(), role, name);
        let (input, output) = (child.stdin.take().ok_or(Fail::Offline)?, child.stdout.take().ok_or(Fail::Offline)?);
        let complaints = Arc::new(Mutex::new(String::new()));
        // Read all the time: a full pipe would stop it.
        if let Some(errors) = child.stderr.take() {
            let kept = complaints.clone();
            std::thread::spawn(move || for line in BufReader::new(errors).split(b'\n').map_while(Result::ok) { trouble::add(&mut kept.lock().unwrap(), &String::from_utf8_lossy(&line)) });
        }
        let (tell, lines) = channel();
        std::thread::spawn(move || {
            for line in BufReader::new(output).split(b'\n').map_while(Result::ok) {
                if serde_json::from_slice(&line).is_ok_and(|value| tell.send(value).is_err()) { break }
            }
        });
        Ok(LineProgram { child, input: Some(input), lines, complaints, _tie: None })
    }
    /// The program of a connection. It ends with the island, and so does everything it started, even if either of them breaks.
    pub fn tied(command: Command, name: &str) -> Result<Self, Fail> {
        let mut program = LineProgram::start_as(Role::Connection, name, command)?;
        program._tie = Some(Tie::to(&program.child).map_err(|_| Fail::Offline)?);
        Ok(program)
    }

    pub fn write(&mut self, message: &Value) -> Result<(), Fail> {
        let input = self.input.as_mut().ok_or(Fail::Offline)?;
        input.write_all(format!("{message}\n").as_bytes()).and_then(|()| input.flush()).map_err(|_| Fail::Offline)
    }

    /// The last things it wrote where errors go.
    pub fn complaints(&self) -> String {
        self.complaints.lock().unwrap().clone()
    }

    /// The first line that `pick` wants.
    pub fn wait_for<T>(&mut self, stop: &Stop, mut pick: impl FnMut(Value) -> Option<T>) -> Result<T, Fail> {
        loop {
            if let Some(reason) = stop.reason() { return Err(reason) }
            match self.lines.recv_timeout(LOOKS_EVERY) {
                Ok(line) => if let Some(found) = pick(line) { return Ok(found) },
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => {
                    // What it said last may still be on its way.
                    std::thread::sleep(LOOKS_EVERY);
                    trouble::note(&self.complaints());
                    return Err(Fail::Offline);
                }
            }
        }
    }
}
impl Drop for LineProgram {
    /// With nothing more to read it ends by itself, and so do the programs it started, which killing it would leave behind.
    fn drop(&mut self) {
        self.input = None;
        let asked = Instant::now();
        while asked.elapsed() < ENDS_WITHIN && matches!(self.child.try_wait(), Ok(None)) { std::thread::sleep(LOOKS_EVERY) }
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_ends_by_itself_when_dropped() {
        let folder = std::env::temp_dir();
        let mark = folder.join("rick-ended-by-itself");
        let _ = std::fs::remove_file(&mark);
        let mut command = Command::new("cmd.exe");
        // It reads until there is nothing more, and only then leaves the mark.
        command.args(["/d", "/c", "findstr x >nul & echo done> rick-ended-by-itself"]).current_dir(folder);
        drop(LineProgram::start(command).ok().unwrap());
        assert!(mark.exists());
        std::fs::remove_file(mark).unwrap();
    }
}

//! A program that ends together with the island, even if the island breaks.

use crate::footprint::roles::{self, Role};
use std::os::windows::io::AsRawHandle;
use std::process::{Child, Command};
use windows::core::{Owned, Result};
use windows::Win32::Foundation::HANDLE;
use windows::Win32::System::JobObjects::{AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation, SetInformationJobObject, JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE};

/// Windows ends the program when the last handle of the job is closed, which also happens by itself.
pub struct Tie(Owned<HANDLE>);
// The handle belongs to this one alone, and any thread may close it.
unsafe impl Send for Tie {}
impl Tie {
    pub fn to(child: &Child) -> Result<Self> { tie(child).map(Tie) }
    /// What still runs under it goes on by itself.
    pub fn let_go(self) {
        let limits = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
        unsafe { let _ = SetInformationJobObject(*self.0, JobObjectExtendedLimitInformation, (&raw const limits).cast(), size_of_val(&limits) as u32); }
    }
}
/// The program of a voice.
pub struct TiedProgram { pub child: Child, _tie: Tie }

impl TiedProgram {
    pub fn start(command: &mut Command) -> std::result::Result<Self, String> {
        let mut child = command.spawn().map_err(|error| error.to_string())?;
        roles::note(child.id(), Role::Voice, "");
        match Tie::to(&child) {
            Ok(tie) => Ok(TiedProgram { child, _tie: tie }),
            Err(error) => { let _ = child.kill(); Err(error.message()) }
        }
    }
}
fn tie(child: &Child) -> Result<Owned<HANDLE>> {
    unsafe {
        let job = Owned::new(CreateJobObjectW(None, None)?);
        let mut limits = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
        limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        SetInformationJobObject(*job, JobObjectExtendedLimitInformation, (&raw const limits).cast(), size_of_val(&limits) as u32)?;
        AssignProcessToJobObject(*job, HANDLE(child.as_raw_handle()))?;
        Ok(job)
    }
}
impl Drop for TiedProgram {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{Duration, Instant};

    #[test]
    fn closing_the_job_ends_the_program() {
        let mut child = Command::new("ping").args(["-n", "30", "127.0.0.1"]).stdout(std::process::Stdio::null()).spawn().unwrap();
        drop(tie(&child).unwrap());
        let since = Instant::now();
        while child.try_wait().unwrap().is_none() { assert!(since.elapsed() < Duration::from_secs(5)); std::thread::sleep(Duration::from_millis(20)) }
    }

    #[test]
    fn one_that_was_let_go_goes_on() {
        let mut child = Command::new("ping").args(["-n", "30", "127.0.0.1"]).stdout(std::process::Stdio::null()).spawn().unwrap();
        Tie::to(&child).unwrap().let_go();
        std::thread::sleep(Duration::from_millis(300));
        assert!(child.try_wait().unwrap().is_none());
        child.kill().unwrap();
        child.wait().unwrap();
    }
}

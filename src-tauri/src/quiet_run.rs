//! Runs a command line program out of sight and collects what it says.

use crate::problem_log::note;
use std::io::Read;
use std::os::windows::process::CommandExt;
use std::process::{Command, Stdio};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};
use windows::Win32::System::Threading::CREATE_NO_WINDOW;

pub struct Said { pub code: Option<i32>, pub out: String, pub err: String }

/// Read while it runs: a full pipe would stop the program forever.
fn collect(pipe: Option<impl Read + Send + 'static>) -> JoinHandle<String> {
    std::thread::spawn(move || {
        let mut bytes = Vec::new();
        if let Some(mut pipe) = pipe {
            let _ = pipe.read_to_end(&mut bytes);
        }
        String::from_utf8_lossy(&bytes).into_owned()
    })
}

/// None when it could not start or took longer than `limit`.
pub fn run_quietly(mut command: Command, limit: Duration) -> Option<Said> {
    command.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped()).creation_flags(CREATE_NO_WINDOW.0);
    let name = command.get_program().to_string_lossy().into_owned();
    let mut child = command.spawn().inspect_err(|e| note("program", || format!("{name} did not start: {e}"))).ok()?;
    let (out, err) = (collect(child.stdout.take()), collect(child.stderr.take()));
    let started = Instant::now();
    loop {
        if let Some(status) = child.try_wait().ok()? {
            return Some(Said { code: status.code(), out: out.join().ok()?, err: err.join().ok()? });
        }
        if started.elapsed() > limit {
            let _ = child.kill();
            let _ = child.wait();
            note("program", || format!("{name} took longer than {} s", limit.as_secs()));
            return None;
        }
        std::thread::sleep(Duration::from_millis(50));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn shell(line: &str) -> Command {
        let mut command = Command::new("cmd.exe");
        command.args(["/c", line]);
        command
    }

    #[test]
    fn a_long_answer_does_not_get_stuck() {
        let said = run_quietly(shell("for /L %i in (1,1,3000) do @echo a line long enough to fill the pipe"), Duration::from_secs(20)).unwrap();
        assert_eq!((said.code, said.out.lines().count()), (Some(0), 3000));
    }

    #[test]
    fn it_gives_up_on_a_program_that_never_ends() {
        assert!(run_quietly(shell("ping -n 30 127.0.0.1"), Duration::from_millis(200)).is_none());
    }
}

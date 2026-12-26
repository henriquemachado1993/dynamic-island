//! The model lives in a program apart (this same executable, started with a mark), so its memory goes away with it. It is
//! opened when the user is about to ask something, and ends by itself after a while without a request.

use super::head::Guess;
use super::runner::Runner;
use super::cut::cut;
use super::{model, Model, WHOLE};
use crate::footprint::roles::{self, Role};
use crate::rick::voice::speech::tied_program::TiedProgram;
use std::io::{BufRead, BufReader, Write};
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::{ChildStdin, ChildStdout, Command, Stdio};
use std::sync::mpsc::channel;
use std::time::Duration;
use windows::Win32::System::Threading::CREATE_NO_WINDOW;

pub const HUNCH_FLAG: &str = "--rick-hunch";
/// In place of a model, when it is to be cut.
const CUT: &str = "cut";
const READY: &str = "ready";
const ENDS_AFTER: Duration = Duration::from_secs(180);

/* ---------- on the side of the island ---------- */

/// Waits until the model is cut.
pub fn cut_apart(folder: &Path, model: &Model) -> Result<(), String> {
    let made = Command::new(std::env::current_exe().map_err(|error| error.to_string())?).args([HUNCH_FLAG, CUT, model.id]).arg(folder).creation_flags(CREATE_NO_WINDOW.0).output().map_err(|error| error.to_string())?;
    if made.status.success() { Ok(()) } else { Err(String::from_utf8_lossy(&made.stderr).trim().to_string()) }
}

pub struct Program { pub id: &'static str, _program: TiedProgram, asks: ChildStdin, told: BufReader<ChildStdout> }

impl Program {
    pub fn open(folder: &Path, model: &'static Model) -> Result<Self, String> {
        let mut command = Command::new(std::env::current_exe().map_err(|error| error.to_string())?);
        command.args([HUNCH_FLAG, model.id]).arg(folder).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).creation_flags(CREATE_NO_WINDOW.0);
        let mut program = TiedProgram::start(&mut command)?;
        // Not `Role::Model`, which is the one of Ollama, with a button to free it.
        roles::note(program.child.id(), Role::Mind, model.id);
        let (asks, told) = (program.child.stdin.take().ok_or("no way in")?, program.child.stdout.take().ok_or("no way out")?);
        let mut program = Program { id: model.id, _program: program, asks, told: BufReader::new(told) };
        let said = program.hear()?;
        if said == READY { Ok(program) } else { Err(said) }
    }
    fn hear(&mut self) -> Result<String, String> {
        let mut line = String::new();
        match self.told.read_line(&mut line) { Ok(1..) => Ok(line.trim_end().into()), _ => Err("the program ended".into()) }
    }
    pub fn guess(&mut self, text: &str) -> Result<Option<Guess>, String> {
        writeln!(self.asks, "{}", serde_json::Value::from(text)).and_then(|()| self.asks.flush()).map_err(|error| error.to_string())?;
        serde_json::from_str(&self.hear()?).map_err(|error| error.to_string())
    }
}

/* ---------- in the program apart ---------- */

fn tell(line: &str) -> bool { let mut out = std::io::stdout().lock(); writeln!(out, "{line}").and_then(|()| out.flush()).is_ok() }

fn cut_here(id: &str, folder: &Path) {
    let done = model(id).ok_or("no such model".to_string()).and_then(|model| cut(model.recipe, &folder.join(WHOLE), folder));
    if let Err(why) = done { eprintln!("{why}"); std::process::exit(1) }
}

/// `args` are the model and its folder. Reads one request a line, as a text of JSON.
pub fn run(args: &[String]) {
    if let [first, id, folder] = args { if first == CUT { return cut_here(id, Path::new(folder)) } }
    let [id, folder, ..] = args else { return };
    let Some(model) = model(id) else { return };
    let mut runner = match Runner::open(Path::new(folder), model) { Ok(runner) => runner, Err(why) => { tell(&why.replace('\n', " ")); return } };
    // The first one takes longer.
    let _ = runner.guess("ok");
    if !tell(READY) { return }
    let (give, take) = channel();
    std::thread::spawn(move || { for line in std::io::stdin().lock().lines().map_while(Result::ok) { if give.send(line).is_err() { return } } });
    while let Ok(line) = take.recv_timeout(ENDS_AFTER) {
        let guess = serde_json::from_str::<String>(&line).ok().and_then(|text| runner.guess(&text).ok().flatten());
        if !tell(&serde_json::to_string(&guess).unwrap_or_else(|_| "null".into())) { return }
    }
}

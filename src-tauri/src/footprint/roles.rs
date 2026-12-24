//! What each program opened by the island is for. Whoever starts one for Rick notes it here.

use super::processes::Process;
use std::collections::HashMap;
use std::process::Command;
use std::sync::Mutex;

#[derive(serde::Serialize, Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "lowercase")]
pub enum Role { Island, Screen, Hearing, Voice, Mind, Model, Connection, Script }

type Noted = HashMap<u32, (Role, String)>;
static NOTED: Mutex<Option<Noted>> = Mutex::new(None);

/// A program that ended leaves its number behind, which is harmless: only those running under the island are looked for.
pub fn note(process: u32, role: Role, name: &str) {
    NOTED.lock().unwrap().get_or_insert_default().insert(process, (role, name.to_string()));
}
pub fn noted() -> Noted { NOTED.lock().unwrap().clone().unwrap_or_default() }

/// "claude" for `C:\...\claude.exe`.
pub fn name_of(command: &Command) -> String {
    std::path::Path::new(command.get_program()).file_stem().map(|name| name.to_string_lossy().to_lowercase()).unwrap_or_default()
}

/// The server of Ollama and what it opens to run a model.
const OLLAMA: &str = "ollama";
const SCREEN: &str = "msedgewebview2.exe";

fn children(processes: &[Process]) -> HashMap<u32, Vec<&Process>> {
    let mut children = HashMap::<u32, Vec<&Process>>::new();
    for process in processes.iter().filter(|process| process.id != process.parent) { children.entry(process.parent).or_default().push(process) }
    children
}

/// The island and everything under it. What a program opens plays the same part as the program.
pub fn share_out(processes: &[Process], island: u32, noted: &Noted) -> Vec<(u32, Role, String)> {
    let children = children(processes);
    let mut found = vec![(island, Role::Island, String::new())];
    let mut at = 0;
    while let Some((parent, role, name)) = found.get(at).cloned() {
        at += 1;
        // Opened by the island, Ollama goes on without it, and has a part of its own.
        for child in children.get(&parent).into_iter().flatten().filter(|child| !child.name.starts_with(OLLAMA)) {
            if found.iter().any(|(process, ..)| *process == child.id) { continue }
            let (role, name) = noted.get(&child.id).cloned().unwrap_or_else(|| if child.name == SCREEN && role == Role::Island { (Role::Screen, String::new()) } else { (role, name.clone()) });
            found.push((child.id, role, name));
        }
    }
    found
}

pub fn ollama_programs(processes: &[Process]) -> Vec<u32> {
    let children = children(processes);
    let mut found: Vec<u32> = processes.iter().filter(|process| process.name.starts_with(OLLAMA)).map(|process| process.id).collect();
    let mut at = 0;
    while let Some(parent) = found.get(at).copied() {
        at += 1;
        for child in children.get(&parent).into_iter().flatten() { if !found.contains(&child.id) { found.push(child.id) } }
    }
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    fn process(id: u32, parent: u32, name: &str) -> Process { Process { id, parent, name: name.into() } }

    #[test]
    fn each_program_plays_the_part_of_whoever_opened_it() {
        let running = [
            process(1, 0, "explorer.exe"), process(10, 1, "dynamic-island.exe"), process(11, 10, "msedgewebview2.exe"), process(12, 11, "msedgewebview2.exe"),
            process(20, 10, "dynamic-island.exe"), process(30, 10, "claude.exe"), process(31, 30, "conhost.exe"), process(40, 10, "gh.exe"),
            process(50, 10, "ollama app.exe"), process(51, 50, "ollama.exe"), process(52, 51, "llama-server.exe"), process(60, 1, "claude.exe"),
        ];
        let noted = [(20, (Role::Hearing, String::new())), (30, (Role::Mind, "claude".to_string())), (60, (Role::Mind, "old".to_string()))].into();
        let mut found: Vec<_> = share_out(&running, 10, &noted).into_iter().map(|(id, role, name)| (id, role, name)).collect();
        found.sort();
        let part = |id, role, name: &str| (id, role, name.to_string());
        assert_eq!(found, [part(10, Role::Island, ""), part(11, Role::Screen, ""), part(12, Role::Screen, ""), part(20, Role::Hearing, ""), part(30, Role::Mind, "claude"), part(31, Role::Mind, "claude"), part(40, Role::Island, "")]);
        let mut model = ollama_programs(&running);
        model.sort();
        assert_eq!(model, [50, 51, 52]);
    }

    #[test]
    fn a_circle_of_numbers_used_again_ends() {
        let running = [process(1, 2, "a.exe"), process(2, 1, "ollama.exe")];
        assert_eq!(share_out(&running, 1, &Noted::new()).len(), 1);
        assert_eq!(ollama_programs(&running).len(), 2);
    }

    #[test]
    fn a_program_is_known_by_its_file() {
        assert_eq!(name_of(&Command::new(r"C:\tools\Claude.exe")), "claude");
    }
}

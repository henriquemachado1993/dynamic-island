//! The branch a folder is in and what was not sent yet, for the agent's card. Everything comes from the files Git
//! keeps, except the count of commits, which needs `git` itself.

use crate::installed::find_program;
use crate::quiet_run::run_quietly;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

const PATIENCE: Duration = Duration::from_secs(5);

#[derive(serde::Serialize, Debug, PartialEq)]
pub struct Branch {
    name: String,
    /// "owner/project" on GitHub, or empty.
    repository: String,
    /// Commits only in this computer. None when the branch was never sent.
    unsent: Option<u32>,
}

/// The closest folder above with a repository, and where that repository keeps its files.
fn repository_of(folder: &Path) -> Option<(PathBuf, PathBuf)> {
    let root = folder.ancestors().find(|above| above.join(".git").exists())?;
    let git = root.join(".git");
    if git.is_dir() {
        return Some((root.into(), git));
    }
    // A worktree has a file that points to the real place.
    let pointer = std::fs::read_to_string(&git).ok()?;
    Some((root.into(), root.join(pointer.strip_prefix("gitdir:")?.trim())))
}

/// None between branches, as in the middle of a rebase.
fn branch_in(head: &str) -> Option<String> {
    head.trim().strip_prefix("ref: refs/heads/").map(str::to_string)
}

/// Worktrees share the settings of the repository they came from.
fn read_settings(git: &Path) -> String {
    let shared = std::fs::read_to_string(git.join("commondir")).map(|path| git.join(path.trim())).unwrap_or_else(|_| git.into());
    std::fs::read_to_string(shared.join("config")).unwrap_or_default()
}

/// The value of `name` inside `[section]`.
fn setting<'a>(settings: &'a str, section: &str, name: &str) -> Option<&'a str> {
    let inside = settings.lines().map(str::trim).skip_while(|line| *line != section).skip(1).take_while(|line| !line.starts_with('['));
    inside.filter_map(|line| line.split_once('=')).find(|(key, _)| key.trim() == name).map(|(_, value)| value.trim())
}

/// From "https://github.com/a/b.git" or "git@github.com:a/b.git". Who has two accounts calls the second one something
/// like "github.com-work" in the settings of SSH.
fn github_name(address: &str) -> Option<String> {
    let (_, after) = address.split_once("github.com")?;
    let (alias, path) = after.split_at(after.find([':', '/'])?);
    if !alias.is_empty() && !alias.starts_with('-') {
        return None;
    }
    let path = path.trim_start_matches([':', '/']);
    let path = path.strip_suffix(".git").unwrap_or(path).trim_end_matches('/');
    (path.split('/').count() == 2).then(|| path.to_string())
}

fn count_unsent(root: &Path) -> Option<u32> {
    let mut command = Command::new(find_program(&["git.exe"])?);
    command.arg("-C").arg(root).args(["rev-list", "--count", "@{upstream}..HEAD"]);
    run_quietly(command, PATIENCE).filter(|said| said.code == Some(0))?.out.trim().parse().ok()
}

#[tauri::command(async)]
pub fn branch_of(folder: String) -> Option<Branch> {
    let (root, git) = repository_of(Path::new(&folder))?;
    let name = branch_in(&std::fs::read_to_string(git.join("HEAD")).ok()?)?;
    let settings = read_settings(&git);
    let repository = setting(&settings, "[remote \"origin\"]", "url").and_then(github_name).unwrap_or_default();
    let was_sent = setting(&settings, &format!("[branch \"{name}\"]"), "merge").is_some();
    Some(Branch { unsent: was_sent.then(|| count_unsent(&root)).flatten(), name, repository })
}

#[cfg(test)]
mod tests {
    use super::*;

    const SETTINGS: &str = "[core]\n\tbare = false\n[remote \"origin\"]\n\turl = https://github.com/acme/shop-web.git\n\tfetch = +refs\n[branch \"feat/cart\"]\n\tremote = origin\n\tmerge = refs/heads/feat/cart\n";

    #[test]
    fn the_branch_may_have_bars_or_not_exist() {
        assert_eq!(branch_in("ref: refs/heads/feat/cart\n").as_deref(), Some("feat/cart"));
        assert_eq!(branch_in("259da85c0ffee\n"), None);
    }

    #[test]
    fn a_setting_is_read_only_from_its_section() {
        assert_eq!(setting(SETTINGS, "[remote \"origin\"]", "url"), Some("https://github.com/acme/shop-web.git"));
        assert_eq!(setting(SETTINGS, "[branch \"feat/cart\"]", "merge"), Some("refs/heads/feat/cart"));
        assert_eq!(setting(SETTINGS, "[core]", "url"), None);
        assert_eq!(setting(SETTINGS, "[branch \"other\"]", "merge"), None);
    }

    #[test]
    fn github_is_recognized_in_every_kind_of_address() {
        for address in ["https://github.com/a/b.git", "https://github.com/a/b/", "git@github.com:a/b.git", "ssh://git@github.com/a/b", "git@github.com-work:a/b.git"] {
            assert_eq!(github_name(address).as_deref(), Some("a/b"), "{address}");
        }
        assert_eq!(github_name("https://gitlab.com/a/b.git"), None);
        assert_eq!(github_name("https://github.company.com/a/b.git"), None);
    }

    #[test]
    fn this_project_is_in_a_repository_even_from_inside() {
        let (root, git) = repository_of(&Path::new(env!("CARGO_MANIFEST_DIR")).join("src")).unwrap();
        assert!(root.join("src-tauri").is_dir() && git.join("HEAD").exists());
    }

    /// `cargo test branch_here -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn branch_here() {
        println!("{:?}", branch_of(env!("CARGO_MANIFEST_DIR").into()));
    }
}

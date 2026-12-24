//! What went wrong in the words of the program, for the result of a test that a user can copy and send. Kept in memory
//! only, and never what was asked for.

use std::sync::Mutex;

const LONGEST: usize = 1500;
static LAST: Mutex<String> = Mutex::new(String::new());

/// Adds a line and lets the oldest text go.
pub fn add(kept: &mut String, line: &str) {
    if line.trim().is_empty() { return }
    kept.push_str(line.trim_end());
    kept.push('\n');
    let extra = kept.len().saturating_sub(LONGEST);
    let from = (extra..kept.len()).find(|&at| kept.is_char_boundary(at)).unwrap_or(0);
    kept.drain(..from);
}
pub fn note(text: &str) {
    add(&mut LAST.lock().unwrap(), text);
}
/// The folder of the user has their name in it, so it is told as `~`.
fn without_home(text: &str, home: &str) -> String {
    if home.is_empty() { return text.into() }
    [home.replace('\\', "\\\\"), home.replace('\\', "/"), home.into()].iter().fold(text.to_string(), |text, form| text.replace(form, "~"))
}
pub fn take() -> String {
    without_home(std::mem::take(&mut *LAST.lock().unwrap()).trim(), &std::env::var("USERPROFILE").unwrap_or_default())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_last_words_are_kept() {
        let mut kept = String::new();
        for i in 0..400 { add(&mut kept, &format!("linha é {i}")) }
        add(&mut kept, "  ");
        assert!(kept.len() <= LONGEST && kept.ends_with("linha é 399\n"));
    }

    #[test]
    fn the_name_of_the_user_is_left_out() {
        assert_eq!(without_home(r#"C:\Users\ana\x "C:\\Users\\ana\\y" C:/Users/ana/z"#, r"C:\Users\ana"), r#"~\x "~\\y" ~/z"#);
    }
}

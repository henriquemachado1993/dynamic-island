//! Reads what a program adds to the end of a file of one JSON per line.

use serde_json::Value;
use std::fs::File;
use std::io::{Read, Result, Seek, SeekFrom};
use std::path::PathBuf;

/// Long conversations are big files; the recent part is enough.
const FIRST_READ: u64 = 3 * 1024 * 1024;

pub struct Tail {
    pub path: PathBuf,
    next: u64,
    unfinished: Vec<u8>,
    skip_first: bool,
}

impl Tail {
    pub fn new(path: PathBuf) -> Self {
        let length = path.metadata().map_or(0, |file| file.len());
        let next = length.saturating_sub(FIRST_READ);
        // Starting in the middle, the first line is only the end of one.
        Tail { path, next, unfinished: vec![], skip_first: next > 0 }
    }

    pub fn read_new(&mut self) -> Result<Vec<Value>> {
        let mut file = File::open(&self.path)?;
        let length = file.metadata()?.len();
        if length < self.next {
            (self.next, self.skip_first) = (0, false);
            self.unfinished.clear();
        }
        if length == self.next {
            return Ok(vec![]);
        }
        file.seek(SeekFrom::Start(self.next))?;
        self.next += file.take(length - self.next).read_to_end(&mut self.unfinished)? as u64;
        let Some(end) = self.unfinished.iter().rposition(|&byte| byte == b'\n') else { return Ok(vec![]) };
        let rest = self.unfinished.split_off(end + 1);
        let whole = std::mem::replace(&mut self.unfinished, rest);
        let skip = std::mem::take(&mut self.skip_first) as usize;
        Ok(whole.split(|&byte| byte == b'\n').skip(skip).filter_map(|line| serde_json::from_slice(line).ok()).collect())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    #[test]
    fn only_whole_new_lines_are_read() {
        let path = std::env::temp_dir().join(format!("ilha-tail-{}.jsonl", std::process::id()));
        let mut file = File::create(&path).unwrap();
        write!(file, "{{\"n\":1}}\nnot json\n{{\"n\":").unwrap();
        let mut tail = Tail::new(path.clone());
        let numbers = |rows: Vec<Value>| rows.iter().map(|row| row["n"].as_i64().unwrap()).collect::<Vec<_>>();
        assert_eq!(numbers(tail.read_new().unwrap()), [1]);
        write!(file, "2}}\n").unwrap();
        assert_eq!(numbers(tail.read_new().unwrap()), [2]);
        assert!(tail.read_new().unwrap().is_empty());
        std::fs::remove_file(path).unwrap();
    }
}

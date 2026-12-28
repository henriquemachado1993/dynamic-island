//! What changes from one language to the other when something written is said.

/// How much money: `whole` and `cents` of it.
pub struct Coin { pub sign: &'static str, pub names: (&'static str, &'static str), pub cents: (&'static str, &'static str) }
pub struct Date { pub day: u64, pub month: usize, pub year: Option<u64> }
pub struct Clock { pub hour: u64, pub minute: u64, pub second: Option<u64>, pub is_afternoon: Option<bool> }

pub struct Tongue {
    /// Between what is whole and its parts, and between the thousands.
    pub decimal: char,
    pub thousands: char,
    pub decimal_word: &'static str,
    /// The other mark, as in the number of a version.
    pub dot_word: &'static str,
    pub months: [&'static str; 12],
    /// "3/1" is the third of January, and not January third.
    pub is_day_first: bool,
    /// What comes right before a date, and hardly ever before a count.
    pub before_dates: &'static [&'static str],
    pub coins: &'static [Coin],
    /// As written after money: "3,5 mi".
    pub large: &'static [(&'static str, &'static str, &'static str)],
    /// Between a large number and its coin: "milhões de reais".
    pub of_large: &'static str,
    pub and: &'static str,
    pub to: &'static str,
    pub per: &'static str,
    /// "3 de 10"
    pub out_of: &'static str,
    pub minus: &'static str,
    pub plus: &'static str,
    pub times: &'static str,
    pub about: &'static str,
    pub equals: &'static str,
    pub number: &'static str,
    pub at: &'static str,
    /// The whole words "24/7" stand for.
    pub always: &'static str,
    /// Time and the like, by which something is counted: "R$ 10/mês". As written and as said.
    pub periods: &'static [(&'static str, &'static str)],
    pub short_words: &'static [(&'static str, &'static str)],
    pub measure: fn(&super::measures::Measure) -> (&'static str, &'static str),
    /// `noun` is the word that follows, which may ask for a gender.
    pub cardinal: fn(number: u64, noun: &str) -> String,
    pub ordinal: fn(number: u64, is_feminine: bool) -> Option<String>,
    /// Four numbers alone, without the mark of the thousands.
    pub year: fn(u64) -> String,
    pub date: fn(&Date) -> String,
    pub clock: fn(&Clock) -> String,
    /// The name of a letter said alone, or nothing when the voice already knows it.
    pub letter: fn(char) -> Option<&'static str>,
    /// Names of programs and the like, by how they sound.
    pub names: &'static [(&'static str, &'static str)],
}

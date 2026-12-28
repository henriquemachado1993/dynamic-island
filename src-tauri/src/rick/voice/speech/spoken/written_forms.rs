//! Hours, money, dates, measures and numbers, from how they are written to how they are said. Each step hands to the next
//! what it did not understand, and the numbers left at the end are said as they are.

use super::measures::MEASURES;
use super::tongue::{Clock, Coin, Date, Tongue};
use regex::{Captures, Regex};

/// Longer than this, nobody says it as one number.
const LONGEST_NUMBER: usize = 15;
const AMOUNT: &str = r"\d+(?:[.,]\d+)*";

/// A number as it was written, in its parts.
enum Amount { Whole(u64), Decimal(u64, String, &'static str), Digits(String), Parts(Vec<String>) }

pub struct Reader {
    tongue: &'static Tongue,
    always: Regex, phone: Regex, clock: Regex, whole_hour: Regex, whole_date: Regex, sorted_date: Regex, short_date: Regex, month_and_day: Regex, day_of_month: Regex,
    money: Regex, money_after: Regex, by_period: Regex, by_measure: Regex, range: Regex, count: Regex, measure: Regex, thousand: Regex, sizes: Regex, ordinal: Regex, number_sign: Regex,
    about: Regex, sign: Regex, joined: Regex, decade: Regex, amount: Regex, dotted: Regex, letters: Regex, plus: Regex,
}

/// The longest first, or "m" would be found in "ms".
fn any_of<'a>(words: impl Iterator<Item = &'a str>) -> String {
    let mut words: Vec<_> = words.collect();
    words.sort_by_key(|word| std::cmp::Reverse(word.len()));
    words.iter().map(|word| regex::escape(word)).collect::<Vec<_>>().join("|")
}
fn whole(text: &str) -> u64 { text.parse().unwrap_or(0) }
fn word_before(text: &str, at: usize) -> String { text[..at].split_whitespace().next_back().unwrap_or_default().to_lowercase() }

impl Reader {
    pub fn of(tongue: &'static Tongue) -> Self {
        let new = |pattern: &str| Regex::new(pattern).expect("a pattern of ours");
        let measures = any_of(MEASURES.iter().filter(|measure| !(tongue.measure)(measure).0.is_empty()).flat_map(|measure| measure.written.iter().copied()));
        let (coins, large) = (any_of(tongue.coins.iter().map(|coin| coin.sign)), any_of(tongue.large.iter().map(|(written, ..)| *written)));
        let (months, periods) = (any_of(tongue.months.into_iter()), any_of(tongue.periods.iter().map(|(written, _)| *written)));
        // What may follow a measure, so that "5 mil" is not five meters.
        let end = r"([^\p{L}\p{N}²³]|$)";
        Reader {
            tongue,
            always: new(r"\b24/7\b"), phone: new(r"(?:\+(\d{1,3})\s?)?\(?\b(\d{2,3})\)?[\s-]?(\d{3,5})-(\d{4})\b"),
            clock: new(r"\b([01]?\d|2[0-3])(?::|h)([0-5]\d)(?::([0-5]\d))?(?:min)?\b(?:\s?([AaPp])\.?[Mm]\b)?"), whole_hour: new(r"\b(1[0-2]|[1-9])\s?([AaPp])\.?[Mm]\b"),
            whole_date: new(r"\b(\d{1,2})[/.](\d{1,2})[/.](\d{4}|\d{2})\b"), sorted_date: new(r"\b(\d{4})-(\d{2})-(\d{2})\b"), short_date: new(r"\b(\d{1,2})/(\d{1,2})\b"),
            month_and_day: new(&format!(r"\b({months}) (\d{{1,2}})(?:st|nd|rd|th)?\b(?:,? (\d{{4}})\b)?")), day_of_month: new(&format!(r"\b(?:1º?|1°) de ({months})\b")),
            money: new(&format!(r"({coins})\s?({AMOUNT})(?:\s?({large})\b)?")), money_after: new(&format!(r"\b({AMOUNT})\s?({coins})")),
            by_period: new(&format!(r"([\p{{L}}\d²³°%])\s?/\s?({periods})\b")), by_measure: new(&format!(r"({coins})\s?({AMOUNT})/({measures}){end}")),
            range: new(r"(\d[°%]?)\s?([-–])\s?(\d+)"), count: new(r"\b(\d+)/(\d+)\b"), measure: new(&format!(r"\b({AMOUNT})[\s\x{{A0}}]?({measures})(?:/({measures}))?{end}")), thousand: new(r"\b(\d+)k\b"),
            sizes: new(r"(\d|\p{L}\s)\s?[x×]\s?(\d)"), ordinal: new(r"\b(\d+)(?:\s?([ºª])|(?:st|nd|rd|th)\b)"), number_sign: new(r"(?:\b[Nn][º°]\s?|\bNo\. ?|#)(\d)"),
            about: new(r"[~≈]\s?(\d)"), sign: new(r"(^|[\s(])([-−+])\s?(\d|R\$|US\$|[$€£])"), joined: new(r"(\p{L})-(\d)"), decade: new(r"\b(\d{3}0)s\b"), amount: new(&format!(r"({AMOUNT})(\s+(\p{{L}}+))?")),
            dotted: new(r"([\p{L}\d]{2,})\.(\p{Ll}[\p{L}\d]+)"), letters: new(r"\b\p{Lu}\b"), plus: new(r"\s\+\s"),
        }
    }

    fn amount(&self, text: &str) -> Amount {
        let Tongue { decimal, thousands, decimal_word, dot_word, .. } = self.tongue;
        let (before, after) = match text.split_once(*decimal) { Some((before, after)) => (before, Some(after)), None => (text, None) };
        let groups: Vec<_> = before.split(*thousands).collect();
        let is_grouped = groups.len() > 1 && (1..=3).contains(&groups[0].len()) && !groups[0].starts_with('0') && groups[1..].iter().all(|group| group.len() == 3);
        let joined = groups.concat();
        if is_grouped || groups.len() == 1 {
            return match after {
                Some(after) if after.contains([*decimal, *thousands]) => Amount::Parts(text.split(['.', ',']).map(String::from).collect()),
                Some(after) => Amount::Decimal(whole(&joined), after.into(), decimal_word),
                None if joined.len() > LONGEST_NUMBER || (joined.len() > 1 && joined.starts_with('0')) => Amount::Digits(joined),
                None => Amount::Whole(whole(&joined)),
            };
        }
        match (groups.as_slice(), after) { ([one, other], None) if *thousands == '.' => Amount::Decimal(whole(one), (*other).into(), dot_word), _ => Amount::Parts(text.split(['.', ',']).map(String::from).collect()) }
    }
    fn digits(&self, digits: &str) -> String { digits.bytes().map(|digit| (self.tongue.cardinal)(u64::from(digit - b'0'), "")).collect::<Vec<_>>().join(" ") }
    /// After the comma, "42" is forty-two in Portuguese and four two in English.
    fn decimals(&self, digits: &str) -> String { if self.tongue.is_day_first && digits.len() < 3 && !digits.starts_with('0') { (self.tongue.cardinal)(whole(digits), "") } else { self.digits(digits) } }
    /// `before` and `noun` are the words around it: "in 2026" is a year, and "2026 meters" is not.
    fn said(&self, text: &str, before: &str, noun: &str) -> String {
        let is_year = text.len() == 4 && (1900..2100).contains(&whole(text)) && (noun.is_empty() || self.tongue.before_dates.contains(&before));
        match self.amount(text) {
            Amount::Whole(number) if is_year => (self.tongue.year)(number),
            Amount::Whole(number) => (self.tongue.cardinal)(number, noun),
            Amount::Decimal(number, decimals, mark) => format!("{} {mark} {}", (self.tongue.cardinal)(number, noun), self.decimals(&decimals)),
            Amount::Digits(digits) => self.digits(&digits),
            Amount::Parts(parts) => parts.iter().map(|part| if part.len() > 1 && part.starts_with('0') { self.digits(part) } else { (self.tongue.cardinal)(whole(part), "") }).collect::<Vec<_>>().join(&format!(" {} ", self.tongue.dot_word)),
        }
    }
    fn is_one(&self, text: &str) -> bool { matches!(self.amount(text), Amount::Whole(1)) }

    /* ---------- hours and dates ---------- */
    fn clock(&self, found: &Captures) -> String {
        let is_afternoon = found.get(4).map(|half| half.as_str().eq_ignore_ascii_case("p"));
        (self.tongue.clock)(&Clock { hour: whole(&found[1]), minute: whole(&found[2]), second: found.get(3).map(|second| whole(second.as_str())), is_afternoon })
    }
    fn date(&self, day: &str, month: &str, year: Option<&str>) -> Option<String> {
        let (day, month) = (whole(day), whole(month) as usize);
        let year = year.map(|year| if year.len() == 2 { 2000 + whole(year) } else { whole(year) });
        ((1..=31).contains(&day) && (1..=12).contains(&month)).then(|| (self.tongue.date)(&Date { day, month, year }))
    }
    fn in_order<'a>(&self, one: &'a str, other: &'a str) -> (&'a str, &'a str) { if self.tongue.is_day_first { (one, other) } else { (other, one) } }
    /// "3/10" may be a date or three of ten. It is a date when the words before say so, or when it cannot be a count.
    fn short_date(&self, text: &str, found: &Captures) -> String {
        let (one, other, at) = (&found[1], &found[2], found.get(0).map_or(0, |all| all.start()));
        let is_date = whole(one) > whole(other) || (one.starts_with('0') || other.starts_with('0')) || self.tongue.before_dates.contains(&word_before(text, at).as_str());
        let (day, month) = self.in_order(one, other);
        is_date.then(|| self.date(day, month, None)).flatten().unwrap_or_else(|| found[0].into())
    }

    /* ---------- money and measures ---------- */
    fn coin(&self, sign: &str) -> Option<&'static Coin> { self.tongue.coins.iter().find(|coin| coin.sign == sign) }
    fn money(&self, sign: &str, amount: &str, large: Option<&str>) -> Option<String> {
        let (Coin { names, cents, .. }, Tongue { and, of_large, .. }) = (self.coin(sign)?, self.tongue);
        if let Some((_, one, many)) = large.and_then(|large| self.tongue.large.iter().find(|(written, ..)| *written == large)) {
            // "mil reais", but "milhões de reais"
            let of = if *one == "mil" { "" } else { of_large };
            return Some(format!("{amount} {} {of}{}", if self.is_one(amount) { one } else { many }, names.1));
        }
        Some(match self.amount(amount) {
            Amount::Decimal(units, part, _) if part.len() == 2 => {
                let (coins, part) = (format!("{units} {}", if units == 1 { names.0 } else { names.1 }), whole(&part));
                let small = format!("{part} {}", if part == 1 { cents.0 } else { cents.1 });
                if part == 0 { coins } else if units == 0 { small } else { format!("{coins} {and} {small}") }
            }
            Amount::Whole(units) => format!("{amount} {}{}", if units >= 1_000_000 && units.is_multiple_of(1_000_000) { of_large } else { "" }, if units == 1 { names.0 } else { names.1 }),
            _ => format!("{amount} {}", names.1),
        })
    }
    fn measured(&self, written: &str, is_one: bool) -> &'static str {
        let names = MEASURES.iter().find(|measure| measure.written.contains(&written)).map_or(("", ""), |measure| (self.tongue.measure)(measure));
        if is_one { names.0 } else { names.1 }
    }
    fn measure(&self, found: &Captures) -> String {
        let by = found.get(3).map_or(String::new(), |other| format!(" {} {}", self.tongue.per, self.measured(other.as_str(), true)));
        format!("{} {}{by}{}", &found[1], self.measured(&found[2], self.is_one(&found[1])), &found[4])
    }

    /// "10-20" is from ten to twenty, but not in "10-20-30", nor when it goes down.
    fn range(&self, text: &str, found: &Captures) -> String {
        let all = found.get(0).map_or(0..0, |all| all.range());
        let first: String = text[..all.start].chars().rev().take_while(char::is_ascii_digit).collect::<Vec<_>>().into_iter().rev().chain(found[1].chars().filter(char::is_ascii_digit)).collect();
        let before = text[..all.start].trim_end_matches(|letter: char| letter.is_ascii_digit()).chars().next_back();
        let is_alone = !before.is_some_and(|letter| letter == '-' || letter.is_alphabetic()) && !text[all.end..].starts_with(['-', '/']);
        if is_alone && (&found[2] == "–" || whole(&first) < whole(&found[3])) { format!("{} {} {}", &found[1], self.tongue.to, &found[3]) } else { format!("{} {}", &found[1], &found[3]) }
    }

    pub fn read(&self, text: &str) -> String {
        let tongue = self.tongue;
        let mut text = text.to_string();
        // Every step is one more pass, in an order that matters: a date has to be gone before a count is looked for.
        let mut pass = |pattern: &Regex, say: &dyn Fn(&str, &Captures) -> String| { if pattern.is_match(&text) { text = pattern.replace_all(&text, |found: &Captures| say(&text, found)).into_owned() } };
        let kept = |found: &Captures| found[0].to_string();
        pass(&self.always, &|_, _| tongue.always.into());
        pass(&self.phone, &|_, found| [found.get(1), found.get(2), found.get(3), found.get(4)].into_iter().flatten().map(|part| self.digits(part.as_str())).collect::<Vec<_>>().join(", "));
        pass(&self.sorted_date, &|_, found| self.date(&found[3], &found[2], Some(&found[1])).unwrap_or_else(|| kept(found)));
        pass(&self.whole_date, &|_, found| { let (day, month) = self.in_order(&found[1], &found[2]); self.date(day, month, Some(&found[3])).unwrap_or_else(|| kept(found)) });
        pass(&self.short_date, &|text, found| self.short_date(text, found));
        if tongue.is_day_first { pass(&self.day_of_month, &|_, found| format!("primeiro de {}", &found[1])) }
        else { pass(&self.month_and_day, &|_, found| tongue.months.iter().position(|month| *month == &found[1]).and_then(|at| self.date(&found[2], &(at + 1).to_string(), found.get(3).map(|year| year.as_str()))).unwrap_or_else(|| kept(found))) }
        pass(&self.clock, &|_, found| self.clock(found));
        pass(&self.whole_hour, &|_, found| (tongue.clock)(&Clock { hour: whole(&found[1]), minute: 0, second: None, is_afternoon: Some(found[2].eq_ignore_ascii_case("p")) }));
        pass(&self.sign, &|_, found| format!("{}{} {}", &found[1], if &found[2] == "+" { tongue.plus } else { tongue.minus }, &found[3]));
        pass(&self.about, &|_, found| format!("{} {}", tongue.about, &found[1]));
        pass(&self.number_sign, &|_, found| format!("{} {}", tongue.number, &found[1]));
        pass(&self.range, &|text, found| self.range(text, found));
        pass(&self.count, &|_, found| format!("{} {} {}", &found[1], tongue.out_of, &found[2]));
        pass(&self.by_period, &|_, found| format!("{} {} {}", &found[1], tongue.per, tongue.periods.iter().find(|(written, _)| *written == &found[2]).map_or("", |(_, said)| said)));
        pass(&self.by_measure, &|_, found| format!("{}{} {} {}{}", &found[1], &found[2], tongue.per, self.measured(&found[3], true), &found[4]));
        pass(&self.money, &|_, found| self.money(&found[1], &found[2], found.get(3).map(|large| large.as_str())).unwrap_or_else(|| kept(found)));
        pass(&self.money_after, &|_, found| self.money(&found[2], &found[1], None).unwrap_or_else(|| kept(found)));
        if !tongue.is_day_first { pass(&self.decade, &|_, found| { let year = (tongue.year)(whole(&found[1])); year.strip_suffix('y').map_or_else(|| format!("{year}s"), |stem| format!("{stem}ies")) }) }
        pass(&self.measure, &|_, found| self.measure(found));
        pass(&self.thousand, &|_, found| format!("{} {}", &found[1], tongue.large[if tongue.is_day_first { 1 } else { 0 }].1));
        pass(&self.sizes, &|_, found| format!("{} {} {}", &found[1], tongue.times, &found[2]));
        pass(&self.ordinal, &|_, found| (tongue.ordinal)(whole(&found[1]), found.get(2).is_some_and(|mark| mark.as_str() == "ª")).unwrap_or_else(|| found[1].into()));
        pass(&self.joined, &|_, found| format!("{} {}", &found[1], &found[2]));
        for _ in 0..2 { pass(&self.dotted, &|_, found| format!("{} {} {}", &found[1], if tongue.is_day_first { tongue.dot_word } else { "dot" }, &found[2])) }
        pass(&self.amount, &|text, found| {
            let (noun, after) = (found.get(3).map_or("", |noun| noun.as_str()), found.get(2).map_or("", |after| after.as_str()));
            // Next to a letter, as in "MP3", it still is a number of its own.
            let at = found.get(0).map_or(0, |all| all.start());
            let is_joined = text[..at].ends_with(char::is_alphabetic);
            format!("{}{}{after}", if is_joined { " " } else { "" }, self.said(&found[1], &word_before(text, at), noun))
        });
        pass(&self.letters, &|_, found| found[0].chars().next().and_then(tongue.letter).map_or_else(|| kept(found), String::from));
        pass(&self.plus, &|_, _| format!(" {} ", tongue.plus));
        text.replace('&', &format!(" {} ", tongue.and)).replace('=', &format!(" {} ", tongue.equals)).replace('@', &format!(" {} ", tongue.at)).replace(['/', '\\', '_'], " ")
    }
}

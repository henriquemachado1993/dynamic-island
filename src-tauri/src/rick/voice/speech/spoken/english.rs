//! How what is written is said in English.

use super::english_numbers::{cardinal, ordinal, year};
use super::tongue::{Clock, Coin, Date, Tongue};

const MONTHS: [&str; 12] = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

fn date(date: &Date) -> String { format!("{} {}{}", MONTHS[date.month - 1], ordinal(date.day), date.year.map_or(String::new(), |number| format!(", {}", year(number)))) }
fn clock(clock: &Clock) -> String {
    let is_afternoon = clock.is_afternoon.or((clock.hour == 0 || clock.hour > 12).then_some(clock.hour > 12));
    let half = is_afternoon.map_or("", |is_afternoon| if is_afternoon { " PM" } else { " AM" });
    let hour = if clock.second.is_some() { clock.hour } else { (clock.hour + 11) % 12 + 1 };
    if let Some(second) = clock.second {
        let said = |count: u64, name: &str| format!("{} {name}{}", cardinal(count), if count == 1 { "" } else { "s" });
        return format!("{}, {} and {}", said(hour, "hour"), said(clock.minute, "minute"), said(second, "second"));
    }
    match clock.minute {
        0 if half.is_empty() => format!("{} o'clock", cardinal(hour)),
        0 => format!("{}{half}", cardinal(hour)),
        minute @ 1..10 => format!("{} oh {}{half}", cardinal(hour), cardinal(minute)),
        minute => format!("{} {}{half}", cardinal(hour), cardinal(minute)),
    }
}

pub const TONGUE: Tongue = Tongue {
    decimal: '.', thousands: ',', decimal_word: "point", dot_word: "point",
    months: MONTHS, is_day_first: false, before_dates: &["in", "on", "by", "until", "since", "from", "to", "for", "of", "before", "after"],
    coins: &[
        Coin { sign: "R$", names: ("real", "reais"), cents: ("centavo", "centavos") }, Coin { sign: "US$", names: ("dollar", "dollars"), cents: ("cent", "cents") },
        Coin { sign: "$", names: ("dollar", "dollars"), cents: ("cent", "cents") }, Coin { sign: "€", names: ("euro", "euros"), cents: ("cent", "cents") },
        Coin { sign: "£", names: ("pound", "pounds"), cents: ("penny", "pence") }, Coin { sign: "¥", names: ("yen", "yen"), cents: ("sen", "sen") },
    ],
    large: &[("k", "thousand", "thousand"), ("K", "thousand", "thousand"), ("thousand", "thousand", "thousand"), ("M", "million", "million"), ("million", "million", "million"), ("B", "billion", "billion"), ("bn", "billion", "billion"), ("billion", "billion", "billion"), ("T", "trillion", "trillion"), ("trillion", "trillion", "trillion")],
    of_large: "", and: "and", to: "to", per: "per", out_of: "of", minus: "minus", plus: "plus", times: "by", about: "about", equals: "equals", number: "number", at: "at", always: "twenty-four seven",
    periods: &[("day", "day"), ("month", "month"), ("mo", "month"), ("year", "year"), ("yr", "year"), ("hour", "hour"), ("week", "week"), ("minute", "minute"), ("second", "second"), ("night", "night"), ("person", "person"), ("unit", "unit")],
    short_words: &[("Mr.", "Mister"), ("Mrs.", "Missus"), ("Dr.", "Doctor"), ("Prof.", "Professor"), ("etc.", "et cetera."), ("e.g.", "for example"), ("i.e.", "that is"), ("vs.", "versus"), ("approx.", "approximately"), ("max.", "maximum"), ("min.", "minimum")],
    measure: |measure| measure.english,
    cardinal: |number, _| cardinal(number),
    ordinal: |number, _| Some(ordinal(number)), year, date, clock, letter: |_| None, names: &[],
};

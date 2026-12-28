//! Numbers in the words of English.

const UNITS: [&str; 20] = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS: [&str; 10] = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const GROUPS: [(u64, &str); 4] = [(1_000_000_000_000, "trillion"), (1_000_000_000, "billion"), (1_000_000, "million"), (1000, "thousand")];

/// Up to the trillions: longer ones are read one digit at a time, by who asks.
pub fn cardinal(number: u64) -> String {
    let with_rest = |said: String, rest: u64, joint: &str| if rest == 0 { said } else { format!("{said}{joint}{}", cardinal(rest)) };
    if let Some((size, name)) = GROUPS.into_iter().find(|(size, _)| number >= *size) { return with_rest(format!("{} {name}", cardinal(number / size)), number % size, " ") }
    match number {
        0..20 => UNITS[number as usize].into(),
        20..100 => with_rest(TENS[(number / 10) as usize].into(), number % 10, "-"),
        _ => with_rest(format!("{} hundred", UNITS[(number / 100) as usize]), number % 100, " "),
    }
}

const ODD_ORDINALS: [(&str, &str); 7] = [("one", "first"), ("two", "second"), ("three", "third"), ("five", "fifth"), ("eight", "eighth"), ("nine", "ninth"), ("twelve", "twelfth")];
pub fn ordinal(number: u64) -> String {
    let said = cardinal(number);
    let last_at = said.rfind([' ', '-']).map_or(0, |at| at + 1);
    let (before, last) = said.split_at(last_at);
    let last = match ODD_ORDINALS.iter().find(|(word, _)| *word == last) {
        Some((_, odd)) => (*odd).to_string(),
        None => last.strip_suffix('y').map_or_else(|| format!("{last}th"), |stem| format!("{stem}ieth")),
    };
    format!("{before}{last}")
}

/// "twenty twenty-six", "nineteen oh five", "two thousand six".
pub fn year(number: u64) -> String {
    let (century, rest) = (number / 100, number % 100);
    if !(1100..2100).contains(&number) || (2000..2010).contains(&number) { return cardinal(number) }
    match rest { 0 => format!("{} hundred", cardinal(century)), 1..10 => format!("{} oh {}", cardinal(century), cardinal(rest)), _ => format!("{} {}", cardinal(century), cardinal(rest)) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn numbers_ordinals_and_years() {
        for (number, said) in [(0, "zero"), (21, "twenty-one"), (100, "one hundred"), (342, "three hundred forty-two"), (1005, "one thousand five"), (2_500_000, "two million five hundred thousand")] { assert_eq!(cardinal(number), said) }
        for (number, said) in [(1, "first"), (12, "twelfth"), (20, "twentieth"), (23, "twenty-third"), (100, "one hundredth")] { assert_eq!(ordinal(number), said) }
        for (number, said) in [(2026, "twenty twenty-six"), (2006, "two thousand six"), (1905, "nineteen oh five"), (1900, "nineteen hundred")] { assert_eq!(year(number), said) }
    }
}

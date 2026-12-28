//! How what is written is said in Brazil. Dates and hours still go out in numbers, which are said at the end.

use super::portuguese_names::NAMES;
use super::portuguese_numbers::{cardinal, is_feminine, ordinal};
use super::tongue::{Clock, Coin, Date, Tongue};

const MONTHS: [&str; 12] = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

fn date(date: &Date) -> String {
    let day = if date.day == 1 { "primeiro".into() } else { date.day.to_string() };
    format!("{day} de {}{}", MONTHS[date.month - 1], date.year.map_or(String::new(), |year| format!(" de {year}")))
}
fn clock(clock: &Clock) -> String {
    let hour = match clock.is_afternoon { Some(is_afternoon) => clock.hour % 12 + if is_afternoon { 12 } else { 0 }, None => clock.hour };
    let hours = format!("{hour} hora{}", if hour < 2 { "" } else { "s" });
    match (clock.minute, clock.second) {
        (minute, Some(second)) => format!("{hours}, {minute} minuto{} e {second} segundo{}", if minute == 1 { "" } else { "s" }, if second == 1 { "" } else { "s" }),
        (0, None) => hours,
        (minute, None) => format!("{hours} e {minute}"),
    }
}
/// "A", "E" and "O" are words more often than letters.
fn letter(letter: char) -> Option<&'static str> {
    const LETTERS: [(char, &str); 22] = [('B', "bê"), ('C', "cê"), ('D', "dê"), ('F', "éfe"), ('G', "gê"), ('H', "agá"), ('J', "jota"), ('K', "cá"), ('L', "éle"), ('M', "eme"), ('N', "ene"), ('P', "pê"), ('Q', "quê"), ('R', "érre"), ('S', "ésse"), ('T', "tê"), ('U', "u"), ('V', "vê"), ('W', "dáblio"), ('X', "xis"), ('Y', "ípsilon"), ('Z', "zê")];
    LETTERS.iter().find(|(known, _)| *known == letter).map(|(_, name)| *name)
}

pub const TONGUE: Tongue = Tongue {
    decimal: ',', thousands: '.', decimal_word: "vírgula", dot_word: "ponto",
    months: MONTHS, is_day_first: true, before_dates: &["dia", "dias", "em", "até", "de", "desde", "para", "a", "ao", "no", "do"],
    coins: &[
        Coin { sign: "R$", names: ("real", "reais"), cents: ("centavo", "centavos") }, Coin { sign: "US$", names: ("dólar", "dólares"), cents: ("centavo", "centavos") },
        Coin { sign: "$", names: ("dólar", "dólares"), cents: ("centavo", "centavos") }, Coin { sign: "€", names: ("euro", "euros"), cents: ("centavo", "centavos") },
        Coin { sign: "£", names: ("libra", "libras"), cents: ("centavo", "centavos") }, Coin { sign: "¥", names: ("iene", "ienes"), cents: ("centavo", "centavos") },
    ],
    large: &[("mil", "mil", "mil"), ("k", "mil", "mil"), ("mi", "milhão", "milhões"), ("milhão", "milhão", "milhões"), ("milhões", "milhão", "milhões"), ("bi", "bilhão", "bilhões"), ("bilhão", "bilhão", "bilhões"), ("bilhões", "bilhão", "bilhões"), ("tri", "trilhão", "trilhões"), ("trilhão", "trilhão", "trilhões"), ("trilhões", "trilhão", "trilhões")],
    of_large: "de ", and: "e", to: "a", per: "por", out_of: "de", minus: "menos", plus: "mais", times: "por", about: "cerca de", equals: "igual a", number: "número", at: "arroba", always: "vinte e quatro horas por dia",
    periods: &[("dia", "dia"), ("mês", "mês"), ("mes", "mês"), ("ano", "ano"), ("hora", "hora"), ("semana", "semana"), ("minuto", "minuto"), ("segundo", "segundo"), ("noite", "noite"), ("pessoa", "pessoa"), ("unidade", "unidade")],
    short_words: &[("Sr.", "senhor"), ("Sra.", "senhora"), ("Dr.", "doutor"), ("Dra.", "doutora"), ("Prof.", "professor"), ("Profa.", "professora"), ("Av.", "avenida"), ("etc.", "etcétera."), ("ex.:", "exemplo:"), ("vs.", "versus"), ("tel.", "telefone"), ("pág.", "página"), ("aprox.", "aproximadamente"), ("máx.", "máximo"), ("mín.", "mínimo")],
    measure: |measure| measure.portuguese,
    cardinal: |number, noun| cardinal(number, is_feminine(noun)),
    ordinal, year: |year| cardinal(year, false), date, clock, letter, names: NAMES,
};

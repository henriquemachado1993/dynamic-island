//! Numbers in the words of Brazil.

const UNITS: [&str; 20] = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const TENS: [&str; 10] = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const HUNDREDS: [&str; 10] = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
const GROUPS: [(u64, &str, &str); 3] = [(1_000_000_000_000, "trilhão", "trilhões"), (1_000_000_000, "bilhão", "bilhões"), (1_000_000, "milhão", "milhões")];

fn unit(number: u64, is_feminine: bool) -> &'static str {
    match (number, is_feminine) { (1, true) => "uma", (2, true) => "duas", _ => UNITS[number as usize] }
}
fn below_thousand(number: u64, is_feminine: bool) -> String {
    let (hundreds, rest) = (number / 100, number % 100);
    if number == 100 { return "cem".into() }
    let hundred = if is_feminine && hundreds > 1 { HUNDREDS[hundreds as usize].replace("os", "as") } else { HUNDREDS[hundreds as usize].into() };
    let last = if rest < 20 { unit(rest, is_feminine).to_string() } else if rest.is_multiple_of(10) { TENS[(rest / 10) as usize].into() } else { format!("{} e {}", TENS[(rest / 10) as usize], unit(rest % 10, is_feminine)) };
    if hundreds == 0 { last } else if rest == 0 { hundred } else { format!("{hundred} e {last}") }
}

/// Up to the trillions: longer ones are read one digit at a time, by who asks.
pub fn cardinal(number: u64, is_feminine: bool) -> String {
    for (size, one, many) in GROUPS {
        if number < size { continue }
        let (count, rest) = (number / size, number % size);
        let said = format!("{} {}", cardinal(count, false), if count == 1 { one } else { many });
        return if rest == 0 { said } else { format!("{said}{}{}", joins(rest), cardinal(rest, is_feminine)) };
    }
    let (thousands, rest) = (number / 1000, number % 1000);
    if thousands == 0 { return below_thousand(rest, is_feminine) }
    let said = if thousands == 1 { "mil".into() } else { format!("{} mil", below_thousand(thousands, is_feminine)) };
    if rest == 0 { said } else { format!("{said}{}{}", joins(rest), below_thousand(rest, is_feminine)) }
}
/// "mil e duzentos", "mil e cinco", "um milhão e cem mil", but "mil duzentos e cinco": what ends in one go is joined.
fn joins(rest: u64) -> &'static str {
    let last = if rest.is_multiple_of(1000) { rest / 1000 } else { rest };
    if last <= 100 || (last < 1000 && last.is_multiple_of(100)) { " e " } else { " " }
}

const FIRST: [&str; 10] = ["", "primeir", "segund", "terceir", "quart", "quint", "sext", "sétim", "oitav", "non"];
const TENTHS: [&str; 10] = ["", "décim", "vigésim", "trigésim", "quadragésim", "quinquagésim", "sexagésim", "septuagésim", "octogésim", "nonagésim"];
/// None from the hundredth on, which nobody says.
pub fn ordinal(number: u64, is_feminine: bool) -> Option<String> {
    let end = if is_feminine { "a" } else { "o" };
    let (tens, ones) = (number / 10, number % 10);
    let words: Vec<_> = [TENTHS.get(tens as usize)?, FIRST[ones as usize]].into_iter().filter(|word| !word.is_empty()).map(|word| format!("{word}{end}")).collect();
    (number > 0).then(|| words.join(" "))
}

/// Words that end as the feminine ones do, or that do not name what is counted.
const NOT_FEMININE: [&str; 38] = ["a", "agora", "ainda", "as", "atrás", "cada", "clima", "cometa", "da", "das", "dia", "dias", "dilema", "dilemas", "diploma", "diplomas", "esquema", "esquemas", "fora", "há", "mapa", "mapas", "na", "nas", "numa", "para", "pela", "planeta", "planetas", "poema", "poemas", "problema", "problemas", "programa", "programas", "sistema", "sistemas", "toda"];
const NOT_FEMININE_ENDS: [&str; 4] = ["grama", "gramas", "tema", "temas"];
const FEMININE: [&str; 20] = ["foto", "fotos", "moto", "motos", "reunião", "reuniões", "vez", "vezes", "parte", "partes", "noite", "noites", "tarde", "tardes", "voz", "vozes", "luz", "luzes", "chave", "chaves"];
const FEMININE_ENDS: [&str; 10] = ["a", "as", "ção", "ções", "são", "sões", "dade", "dades", "gem", "gens"];
/// Whether what is counted asks for "duas" and not "dois".
pub fn is_feminine(noun: &str) -> bool {
    let noun = noun.to_lowercase();
    FEMININE.contains(&noun.as_str()) || (FEMININE_ENDS.iter().any(|end| noun.ends_with(end)) && !NOT_FEMININE.contains(&noun.as_str()) && !NOT_FEMININE_ENDS.iter().any(|end| noun.ends_with(end)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn numbers_are_said_as_in_brazil() {
        for (number, said) in [(0, "zero"), (16, "dezesseis"), (21, "vinte e um"), (100, "cem"), (101, "cento e um"), (342, "trezentos e quarenta e dois"), (1000, "mil"), (1005, "mil e cinco"), (1200, "mil e duzentos"), (1234, "mil duzentos e trinta e quatro"), (2026, "dois mil e vinte e seis"), (100_000, "cem mil"), (1_000_000, "um milhão"), (2_500_000, "dois milhões e quinhentos mil")] {
            assert_eq!(cardinal(number, false), said);
        }
        assert_eq!(cardinal(2202, true), "duas mil duzentas e duas");
    }

    #[test]
    fn what_is_counted_says_the_gender() {
        assert!(["notas", "mensagens", "vezes", "reuniões", "cidades", "atualizações"].iter().all(|noun| is_feminine(noun)));
        assert!(!["dias", "programas", "timers", "sistemas", "agora", "para", "arquivos"].iter().any(|noun| is_feminine(noun)));
    }

    #[test]
    fn ordinals_stop_before_the_hundredth() {
        assert_eq!(ordinal(1, true).unwrap(), "primeira");
        assert_eq!(ordinal(23, false).unwrap(), "vigésimo terceiro");
        assert!(ordinal(0, false).is_none() && ordinal(100, false).is_none());
    }
}

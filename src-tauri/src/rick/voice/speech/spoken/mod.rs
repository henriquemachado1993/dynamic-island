//! What is written, in the words it is said with. The voices learned from sentences: "14:35" and "R$ 5,42" came out as
//! words of no language. The screen keeps what was written, and only the voice hears this.

mod english;
mod english_numbers;
mod marks;
mod measures;
mod names;
mod portuguese;
mod portuguese_names;
mod portuguese_numbers;
mod tongue;
mod written_forms;

use super::main_part;
pub use names::SoundsAs;
use std::sync::LazyLock;
use tongue::Tongue;
use written_forms::Reader;

static PORTUGUESE: LazyLock<Reader> = LazyLock::new(|| Reader::of(&portuguese::TONGUE));
static ENGLISH: LazyLock<Reader> = LazyLock::new(|| Reader::of(&english::TONGUE));

fn with_short_words(text: &str, tongue: &Tongue) -> String {
    text.split(' ').map(|word| {
        let start = word.len() - word.trim_start_matches(['(', '"']).len();
        tongue.short_words.iter().find(|(written, _)| word[start..].eq_ignore_ascii_case(written)).map_or(word, |(_, said)| said)
    }).collect::<Vec<_>>().join(" ")
}

/// `names` are those the user wrote, which win over ours. A language we do not know goes out as it came.
pub fn as_spoken(text: &str, language: &str, names: &[SoundsAs]) -> String {
    let (tongue, reader) = match main_part(language) { "pt" => (&portuguese::TONGUE, &PORTUGUESE), "en" => (&english::TONGUE, &ENGLISH), _ => return text.into() };
    let text = marks::without_marks(text);
    let text = names::by_sound(&text, names, tongue.names);
    marks::tidied(&reader.read(&with_short_words(&text, tongue)))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn all_are_said(language: &str, sentences: &[(&str, &str)]) {
        let wrong: Vec<_> = sentences.iter().map(|(written, said)| (*written, as_spoken(written, language, &[]), *said)).filter(|(_, heard, said)| heard != said).collect();
        assert!(wrong.is_empty(), "{wrong:#?}");
    }

    #[test]
    fn portuguese_is_said_as_in_brazil() {
        all_are_said("pt-BR", &[
            ("São 14:35, segunda-feira, 28 de dezembro.", "São quatorze horas e trinta e cinco, segunda-feira, vinte e oito de dezembro."),
            ("Às 9h30, às 14h e às 1:00.", "Às nove horas e trinta, às quatorze horas e às uma hora."),
            ("Faltam 1:02:30.", "Faltam uma hora, dois minutos e trinta segundos."),
            ("Dia 3/1, dia 01/02/2026 e 2026-12-28.", "Dia três de janeiro, dia primeiro de fevereiro de dois mil e vinte e seis e vinte e oito de dezembro de dois mil e vinte e seis."),
            ("1 de maio, 3/10 tarefas", "primeiro de maio, três de dez tarefas"),
            ("O dólar está em R$ 5,42, e era R$ 1,01.", "O dólar está em cinco reais e quarenta e dois centavos, e era um real e um centavo."),
            ("R$ 1.299,90; R$ 0,50; US$ 10; R$ 3,5 milhões; R$ 200 mil; R$ 5,4237", "mil duzentos e noventa e nove reais e noventa centavos; cinquenta centavos; dez dólares; três vírgula cinco milhões de reais; duzentos mil reais; cinco vírgula quatro dois três sete reais"),
            ("R$ 30/mês e R$ 6,50/kg", "trinta reais por mês e seis reais e cinquenta centavos por quilo"),
            ("Em Recife: 28°, de 23° a 31°, com 40% de chuva.", "Em Recife: vinte e oito graus, de vinte e três graus a trinta e um graus, com quarenta por cento de chuva."),
            ("-3 °C, 1°, 98,6 °F", "menos três graus, um grau, noventa e oito vírgula seis graus Fahrenheit"),
            ("C tem 212,5 GB livres. D tem 1,2 TB.", "cê tem duzentos e doze vírgula cinco gigabáitis livres. dê tem um vírgula dois terabáitis."),
            ("3,4 MB/s e 120 KB/s, em 23 ms.", "três vírgula quatro megabáitis por segundo e cento e vinte kilobáitis por segundo, em vinte e três milissegundos."),
            ("70 kg, 1,80 m, 5 km, 60 km/h, 12 km/l", "setenta quilos, um vírgula oitenta metros, cinco quilômetros, sessenta quilômetros por hora, doze quilômetros por litro"),
            ("50 m², 2 m³, 500 ml, 7,8 g/cm³, 2 h, 2 lb", "cinquenta metros quadrados, dois metros cúbicos, quinhentos mililitros, sete vírgula oito gramas por centímetro cúbico, duas horas, duas libras"),
            ("30 cm x 20 cm, 1920x1080", "trinta centímetros por vinte centímetros, mil novecentos e vinte por mil e oitenta"),
            ("2 notas, 2 lembretes, 21 mensagens, 200 fotos, 2 dias", "duas notas, dois lembretes, vinte e uma mensagens, duzentas fotos, dois dias"),
            ("A 1ª e o 2º, versão 0.20.0, 1.500 itens", "A primeira e o segundo, versão zero ponto vinte ponto zero, mil e quinhentos itens"),
            ("10-20 min, 20–30%, 8/16 GB", "dez a vinte minutos, vinte a trinta por cento, oito de dezesseis gigabáitis"),
            ("Ligue (11) 98765-4321.", "Ligue um um, nove oito sete seis cinco, quatro três dois um."),
            ("O nº 5, ~10, #12, GPT-5 e/ou 24/7", "O número cinco, cerca de dez, número doze, GPT cinco e ou vinte e quatro horas por dia"),
            ("Abra relatorio.txt em exemplo.com.br, Sr. Silva.", "Abra relatorio ponto txt em exemplo ponto com ponto br, senhor Silva."),
            ("Abri o YouTube: 2 PRs no GitHub, em github.com, e um relatorio.pdf.", "Abri o Iutúbi: dois pê érres no Guitirrábi, em Guitirrábi ponto com, e um relatorio ponto pê dê éfe."),
            ("Pronto, criei o lembrete para amanhã de manhã. Quer mais?", "Pronto, criei o lembrete para amanhã de manhã. Quer mais?"),
        ]);
    }

    #[test]
    fn english_is_said_in_its_own_way() {
        all_are_said("en-US", &[
            ("It is 2:35 PM, Monday, December 28.", "It is two thirty-five PM, Monday, December twenty-eighth."),
            ("At 9:05, at 14:00, at 3 pm and at 7:00.", "At nine oh five, at two PM, at three PM and at seven o'clock."),
            ("On 1/3, 12/28/2026 and 2026-01-02.", "On January third, December twenty-eighth, twenty twenty-six and January second, twenty twenty-six."),
            ("$5.42, $1.01, $0.50, $3.5 million, $1,299.90, $10/mo, $4/lb", "five dollars and forty-two cents, one dollar and one cent, fifty cents, three point five million dollars, one thousand two hundred ninety-nine dollars and ninety cents, ten dollars per month, four dollars per pound"),
            ("From 23° to 31°, 40% rain, -3 °C", "From twenty-three degrees to thirty-one degrees, forty percent rain, minus three degrees"),
            ("C has 212.5 GB free, 3.4 MB/s, 23 ms", "C has two hundred twelve point five gigabytes free, three point four megabytes per second, twenty-three milliseconds"),
            ("70 kg, 6 ft, 5 mi, 60 mph, 30 mpg, 2 sq ft, 1 lb", "seventy kilograms, six feet, five miles, sixty miles per hour, thirty miles per gallon, two square feet, one pound"),
            ("The 1st and the 22nd, 1,500 items, 3.14, version 0.20.0", "The first and the twenty-second, one thousand five hundred items, three point one four, version zero point twenty point zero"),
            ("In 2026 I ran 2000 meters, the 1990s, 10-20 files, 3 of 10, 3/10 done", "In twenty twenty-six I ran two thousand meters, the nineteen nineties, ten to twenty files, three of ten, three of ten done"),
            ("Open notes.txt & go to github.com, Mr. Lee.", "Open notes dot txt and go to github dot com, Mister Lee."),
        ]);
    }

    #[test]
    fn every_measure_is_said_alone_and_by_another() {
        for (language, tongue) in [("pt", &portuguese::TONGUE), ("en", &english::TONGUE)] {
            for measure in measures::MEASURES {
                let (one, many) = (tongue.measure)(measure);
                assert_eq!(one.is_empty(), many.is_empty());
                if one.is_empty() { continue }
                for written in measure.written {
                    let said = as_spoken(&format!("1 {written}, 5 {written}, 5 {written}/h."), language, &[]);
                    let (per, hour) = if language == "pt" { ("por", "hora") } else { ("per", "hour") };
                    assert!(said.contains(&format!(" {one}, ")) && said.contains(&format!(" {many}, ")) && said.ends_with(&format!(" {many} {per} {hour}.")), "{language} {written}: {said}");
                }
            }
        }
    }

    #[test]
    fn a_name_of_the_user_wins_over_ours() {
        let names = [SoundsAs { name: "youtube".into(), sound: "Iutchúbi".into() }];
        assert_eq!(as_spoken("Abri o YouTube.", "pt-BR", &names), "Abri o Iutchúbi.");
        assert_eq!(as_spoken("I opened YouTube.", "en-US", &[]), "I opened YouTube.");
    }

    #[test]
    fn an_unknown_language_and_an_empty_text_are_left_alone() {
        assert_eq!(as_spoken("Son las 14:35", "es-ES", &[]), "Son las 14:35");
        assert_eq!(as_spoken("🎉", "pt-BR", &[]), "");
    }
}

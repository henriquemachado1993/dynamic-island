//! From what the user said to one thing in the window. A doubt is nobody's: then it goes to the AI, or the user is asked.

use super::reader::{Kind, Reading, Thing};
use crate::rick::actions::{same_name, words};

#[derive(serde::Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum What { Any, Video, Tab, Back }
/// `order` is 1 for the first, 2 for the second, and -1 for the last.
#[derive(serde::Deserialize, Clone, Debug)]
pub struct Pointed { #[serde(default)] pub name: String, #[serde(default)] pub order: i32, pub what: What }

const BACK: &[&str] = &["voltar", "back"];
/// The length that sites put in the name of a video, as "5 minutos e 37 segundos".
const TIMES: &[&str] = &["segundo", "segundos", "minuto", "minutos", "hora", "horas", "second", "seconds", "minute", "minutes", "hour", "hours"];

fn is_video(thing: &Thing) -> bool {
    let all = words(&thing.name);
    thing.is_of_page && thing.kind == Kind::Link && all.windows(2).any(|pair| pair[0].bytes().all(|byte| byte.is_ascii_digit()) && TIMES.contains(&pair[1].as_str()))
}
/// The picture and the title of a video may be two links with the same name.
pub fn videos(reading: &Reading) -> Vec<usize> {
    let mut found: Vec<usize> = vec![];
    for (at, thing) in reading.things.iter().enumerate() { if is_video(thing) && !found.iter().any(|other| reading.things[*other].name == thing.name) { found.push(at) } }
    found
}
fn only(mut found: impl Iterator<Item = usize>) -> Option<usize> { let first = found.next()?; found.next().is_none().then_some(first) }
fn called(reading: &Reading, asked: &str, fits: impl Fn(&Thing) -> bool + Copy) -> Option<usize> {
    let wanted = words(asked);
    if wanted.is_empty() { return None }
    let all = || reading.things.iter().enumerate().filter(move |(_, thing)| thing.kind != Kind::Field && fits(thing));
    let whole: Vec<_> = all().filter(|(_, thing)| same_name(&thing.name, asked)).map(|(at, _)| at).collect();
    match whole.as_slice() {
        [one] => return Some(*one),
        // The same link twice leads to the same place; two buttons with one name may not.
        [first, ..] if whole.iter().all(|at| reading.things[*at].kind == Kind::Link) => return Some(*first),
        [_, ..] => return None,
        [] => {}
    }
    only(all().filter(|(_, thing)| { let named = words(&thing.name); wanted.iter().all(|word| named.contains(word)) }).map(|(at, _)| at))
}
pub fn pointed(reading: &Reading, asked: &Pointed) -> Option<usize> {
    match asked.what {
        What::Video => { let all = videos(reading); match asked.order { -1 => all.last().copied(), order => all.get(usize::try_from(order).ok()?.checked_sub(1)?).copied() } }
        What::Tab => called(reading, &asked.name, |thing| thing.kind == Kind::Tab),
        What::Back => reading.things.iter().position(|thing| thing.kind == Kind::Button && !thing.is_of_page && words(&thing.name).first().is_some_and(|word| BACK.contains(&word.as_str()))),
        What::Any => called(reading, &asked.name, |_| true),
    }
}
/// The first video that has something to do with what was looked for: an advertisement has not.
pub fn video_about(reading: &Reading, wanted: &str) -> Option<usize> {
    const SHORTEST: usize = 3;
    let wanted: Vec<_> = words(wanted).into_iter().filter(|word| word.chars().count() >= SHORTEST).collect();
    videos(reading).into_iter().find(|at| { let named = words(&reading.things[*at].name); wanted.is_empty() || wanted.iter().any(|word| named.contains(word)) })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn page() -> Reading {
        let thing = |kind, name: &str, is_of_page| Thing { kind, name: name.into(), top: 0, is_of_page };
        Reading { address: Some("https://www.youtube.com/results".into()), has_password: false, things: vec![
            thing(Kind::Tab, "Gmail - Caixa de entrada", false), thing(Kind::Button, "Voltar", false), thing(Kind::Link, "Início", true), thing(Kind::Link, "Compre um carro 30 segundos", true),
            thing(Kind::Link, "Queen – Bohemian Rhapsody 6 minutos e 7 segundos", true), thing(Kind::Link, "Queen – Bohemian Rhapsody 6 minutos e 7 segundos", true), thing(Kind::Button, "Menu de ações", true),
            thing(Kind::Link, "Queen Live Aid 1 hora e 2 minutos", true), thing(Kind::Button, "Menu de ações", true), thing(Kind::Button, "Inscrever-se", true), thing(Kind::Field, "Pesquisar", true),
        ] }
    }
    fn pick(name: &str, order: i32, what: What) -> Option<usize> { pointed(&page(), &Pointed { name: name.into(), order, what }) }

    #[test]
    fn videos_are_counted_without_repeating() {
        assert_eq!([1, 2, 3, 4, -1, 0].map(|order| pick("", order, What::Video)), [Some(3), Some(4), Some(7), None, Some(7), None]);
        assert_eq!(video_about(&page(), "toca queen"), Some(4), "the advertisement is left out");
    }

    #[test]
    fn a_thing_is_picked_by_its_name_and_a_doubt_is_not_guessed() {
        assert_eq!(pick("inscrever-se", 0, What::Any), Some(9));
        assert_eq!(pick("live aid", 0, What::Any), Some(7));
        assert_eq!(pick("gmail", 0, What::Tab), Some(0));
        assert_eq!(pick("", 0, What::Back), Some(1));
        for name in ["menu de ações", "queen", "pesquisar", "", "nada disso"] { assert_eq!(pick(name, 0, What::Any), None, "{name}") }
    }
}

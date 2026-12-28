//! Which buttons wait for a click of the user in every mode: what buys, sends, publishes, deletes or gives leave to something.
//! The list errs on the side of asking.

use super::reader::{Kind, Thing};
use crate::rick::actions::{plain, words};

/// How a word starts, in Portuguese and in English, without accents.
const STARTS: &[&str] = &[
    "compr", "pag", "assin", "finaliz", "encomend", "contrat", "doar", "transfer", "envi", "public", "post", "tuit", "tweet", "respond", "coment", "compartilh", "exclu", "apag", "delet", "remov", "descart", "confirm", "aceit", "concord", "autoriz", "permit", "instal", "desinstal", "baix", "bloque", "denunci", "redefin", "formata", "encerr", "desativ",
    "buy", "purchas", "pay", "subscrib", "checkout", "donat", "send", "submit", "publish", "repl", "comment", "share", "remove", "discard", "accept", "agree", "authoriz", "allow", "install", "uninstall", "download", "block", "report", "reset", "erase", "merge", "deploy", "deactivat", "unsubscrib",
];
/// Too short to be the start of another.
const WHOLE: &[&str] = &["doe", "order", "pedido", "pix", "ok", "sim", "yes", "sair", "logout", "leave", "trade", "vender", "sell", "bid", "lance", "continuar", "continue", "salvar", "save"];
const TOGETHER: &[&str] = &["sign out", "log out", "place order", "fazer pedido", "add to cart", "adicionar ao carrinho", "encerrar sessao"];
/// These start like an order and only name what is there: "Próxima página", "Replay", "Comentários".
const ONLY_NAMES: &[&str] = &["pagina", "paginas", "page", "pages", "replay", "replays", "comentario", "comentarios", "comments", "resposta", "respostas", "replies", "postagem", "postagens", "posts", "reportagem", "reportagens", "baixo", "downloads"];
/// With one of these beside them, they may do something after all: "Adicionar comentário".
const MAKES: &[&str] = &["adicionar", "add", "novo", "nova", "new", "criar", "create", "limpar", "clear"];
/// "Comprar agora" is a button dressed as a link. The name of a video about buying a computer is longer.
const LONGEST_ORDER: usize = 4;

pub fn is_guarded(thing: &Thing) -> bool {
    let all = words(&thing.name);
    // Nobody can say what a button without a name does.
    if all.is_empty() { return true }
    if matches!(thing.kind, Kind::Link | Kind::Tab | Kind::Item) && all.len() > LONGEST_ORDER { return false }
    let whole = plain(&all.join(" "));
    let makes = all.iter().any(|word| MAKES.contains(&word.as_str()));
    let is_order = |word: &String| WHOLE.contains(&word.as_str()) || ((makes || !ONLY_NAMES.contains(&word.as_str())) && STARTS.iter().any(|start| word.starts_with(start)));
    TOGETHER.iter().any(|order| whole.contains(order)) || all.iter().any(is_order)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn thing(kind: Kind, name: &str) -> Thing { Thing { kind, name: name.into(), top: 0, is_of_page: true } }

    #[test]
    fn what_cannot_be_taken_back_waits_for_the_user() {
        for name in ["Comprar agora", "Finalizar pedido", "Enviar", "Publicar", "Excluir conta", "Pagar com Pix", "Confirmar", "Buy now", "Send", "Delete", "Place order", "Merge pull request", "Aceitar todos", "Baixar", "Sign out", "Assinar", "Reply", "Comentar", "Comment", "Adicionar comentário", "Excluir comentários", "Compartilhar página", "Baixar página", "Pagar", "Doe agora", "", "…"] { assert!(is_guarded(&thing(Kind::Button, name)), "{name}") }
        for name in ["Comprar agora", "Excluir"] { assert!(is_guarded(&thing(Kind::Link, name)), "{name}") }
    }

    #[test]
    fn going_somewhere_and_playing_do_not_ask() {
        for name in ["Pausa (k)", "Reproduzir", "Voltar", "Avançar", "Tela cheia (f)", "Inscrever-se", "Menu", "Pesquisar", "Next", "Mute", "Próxima página", "Page 2", "Replay", "Comentários", "23 comments", "Postagens", "Does it work"] { assert!(!is_guarded(&thing(Kind::Button, name)), "{name}") }
        for name in ["Como comprar um PC gamer barato em 2026 12 minutos", "How to delete a branch in git the right way"] { assert!(!is_guarded(&thing(Kind::Link, name)), "{name}") }
        assert!(!is_guarded(&thing(Kind::Tab, "Vídeos")));
    }
}

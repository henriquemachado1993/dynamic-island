//! What looks like a password or a key. By the name, a file is not even seen; by what is written in it, it is not sent.

use super::plain_words::{plain, words};

/// Anywhere in the name: they are long enough not to be part of another word.
const IN_A_NAME: &[&str] = &["password", "passwd", "credential", "credencia", "apikey", "keepass", "bitwarden", "1password", "lastpass", "privatekey"];
/// Only as words of their own.
const AS_A_WORD: &[&str] = &["env", "secret", "secrets", "token", "tokens", "pwd", "id_rsa", "rsa", "ed25519", "ecdsa"];
const TOGETHER: &[&str] = &["api key", "api keys", "private key", "recovery code", "recovery codes", "backup codes", "seed phrase", "codigos de recuperacao", "codigos de backup", "chave privada", "chave de api"];
const KEY_FILES: &[&str] = &["pem", "key", "pfx", "p12", "ppk", "kdbx", "kdb", "jks", "keystore", "asc", "gpg", "pgp", "ovpn", "opvault", "1pux", "agilekeychain", "wallet", "cer", "crt", "der", "netrc", "npmrc", "rdg"];
const KNOWN_FILES: &[&str] = &["wallet.dat", "logins.json", "key4.db", "key3.db", "login data", "cookies", "cookies.sqlite", "_netrc"];

/// "senha" is also inside "desenha" and "resenha".
fn has_senha(name: &str) -> bool {
    name.match_indices("senha").any(|(at, _)| !["de", "re"].iter().any(|before| name[..at].ends_with(before)))
}
fn names_a_secret(text: &str) -> bool {
    let (name, words) = (plain(text), words(text));
    let joined = format!(" {} ", words.join(" "));
    has_senha(&name) || IN_A_NAME.iter().any(|piece| name.contains(piece)) || words.iter().any(|word| AS_A_WORD.contains(&word.as_str())) || TOGETHER.iter().any(|pair| joined.contains(&format!(" {pair} ")))
}

pub fn is_secret_name(name: &str) -> bool {
    let name = name.to_lowercase();
    KNOWN_FILES.contains(&name.as_str()) || name.rsplit_once('.').is_some_and(|(_, extension)| KEY_FILES.contains(&extension)) || names_a_secret(&name)
}

/// How the keys of known services start, and the least they have after it.
const KEY_STARTS: &[(&str, usize)] = &[
    ("sk-", 20), ("sk_live_", 10), ("rk_live_", 10), ("ghp_", 20), ("gho_", 20), ("ghs_", 20), ("ghu_", 20), ("github_pat_", 20), ("glpat-", 15), ("AKIA", 16), ("ASIA", 16), ("AIza", 30), ("ya29.", 20), ("xoxb-", 10), ("xoxp-", 10), ("xapp-", 10), ("xai-", 20),
    ("npm_", 30), ("hf_", 30), ("AGE-SECRET-KEY-", 20), ("eyJ", 60),
];
const LEAST_PASSWORD: usize = 4;

fn is_known_key(piece: &str) -> bool {
    KEY_STARTS.iter().any(|(start, least)| piece.strip_prefix(start).is_some_and(|rest| rest.len() >= *least && rest.bytes().all(|byte| byte.is_ascii_alphanumeric() || b"-_.".contains(&byte))))
}
/// "https://ana:1234@site.com"
fn has_sign_in(piece: &str) -> bool {
    piece.split_once("://").and_then(|(_, rest)| rest.split('/').next()?.rsplit_once('@')).is_some_and(|(who, _)| who.split_once(':').is_some_and(|(_, password)| !password.is_empty()))
}
/// "senha: x7k2", "API_KEY=abc". A sentence after the colon is only talking about it, unless a password is its first word.
fn gives_a_secret(line: &str) -> bool {
    let Some((name, value)) = line.split_once([':', '=']) else { return false };
    let value = value.trim().trim_matches(['"', '\'', '`', ',', ';']);
    let first = value.split_whitespace().next().unwrap_or_default();
    let is_password = first.chars().count() >= LEAST_PASSWORD && (first == value || first.chars().any(|letter| letter.is_ascii_digit()));
    is_password && name.split_whitespace().count() <= 6 && names_a_secret(name)
}
/// "a senha do wifi é gato1234". In a sentence, only a number in it tells a password from any other word.
const SAYS_IT: &[&str] = &[" é ", " eh ", " is "];
fn says_a_secret(line: &str, is_password: impl Fn(&str) -> bool) -> bool {
    let line = line.to_lowercase();
    SAYS_IT.iter().filter_map(|says| line.split_once(says)).any(|(name, value)| names_a_secret(name) && value.split_whitespace().next().is_some_and(&is_password))
}
fn has_number(word: &str) -> bool { word.chars().count() >= LEAST_PASSWORD && word.chars().any(|letter| letter.is_ascii_digit()) }
fn is_card(digits: &[u32]) -> bool {
    let is_long_enough = matches!((digits.len(), digits.first()), (16, Some(2..=6)) | (15, Some(3)));
    let sum: u32 = digits.iter().rev().enumerate().map(|(i, digit)| if i % 2 == 0 { *digit } else { let twice = digit * 2; if twice > 9 { twice - 9 } else { twice } }).sum();
    is_long_enough && sum % 10 == 0
}
fn has_card(line: &str) -> bool {
    line.split(|letter: char| !letter.is_ascii_digit() && letter != ' ' && letter != '-').any(|run| is_card(&run.chars().filter_map(|letter| letter.to_digit(10)).collect::<Vec<_>>()))
}

/// Not every password can be told from a word, which is why reading a file always asks as well.
pub fn has_secret(text: &str) -> bool {
    let is_split = |letter: char| letter.is_whitespace() || "\"'`,;()<>[]{}=".contains(letter);
    text.contains("PRIVATE KEY-----") || text.split(is_split).any(|piece| is_known_key(piece) || has_sign_in(piece)) || text.lines().any(|line| gives_a_secret(line) || says_a_secret(line, has_number) || has_card(line))
}

/// For what would be remembered for good, where whatever is said to be a password counts as one.
const ALSO_SECRET: &[&str] = &["pin", "cvv", "passcode"];
pub fn tells_a_secret(text: &str) -> bool {
    let names_it = |name: &str| names_a_secret(name) || words(name).iter().any(|word| ALSO_SECRET.contains(&word.as_str()));
    let says_it = |line: &str| { let line = line.to_lowercase(); [":", "="].iter().chain(SAYS_IT).filter_map(|says| line.split_once(says)).any(|(name, value)| names_it(name) && !value.trim().is_empty()) };
    has_secret(text) || text.lines().any(says_it)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn files_with_passwords_are_known_by_name() {
        for name in [".env", "prod.env", "env.txt", ".env.local", "Senhas.txt", "minhas_senhas.xlsx", "MinhasSenhas.docx", "passwords.csv", "chrome password export.csv", "id_rsa", "id_ed25519", "server.pem", "vault.kdbx", "credentials.json", "Credenciais do banco.pdf", "api-key.txt", "recovery codes.txt", "token.txt", "wallet.dat", "Códigos de Recuperação.pdf", "secrets.yaml", "cliente.ovpn"] {
            assert!(is_secret_name(name), "{name}");
        }
        for name in ["relatório.pdf", "desenhar.png", "Resenha do livro.docx", "ambiente.txt", "environment.md", "tokenizer.txt", "secretaria.docx", "chave do carro.jpg", "keyboard.png", "monkey.jpg"] {
            assert!(!is_secret_name(name), "{name}");
        }
    }

    #[test]
    fn a_text_with_a_password_is_known_by_what_it_says() {
        for text in [
            "wifi\nsenha: gato1234\n", "Password=hunter2", "API_KEY = \"abcdef\"", "senha do banco: 8841 (nova)", "-----BEGIN OPENSSH PRIVATE KEY-----\nabc", "ghp_abcdefghijklmnopqrstuvwxyz0123456789", "postgres://ana:segredo@host/db",
            "cartão 4111 1111 1111 1111 validade 12/30", "a senha do wifi é gato1234", "my password is hunter22!", "export AWS=AKIAIOSFODNN7EXAMPLE",
        ] { assert!(has_secret(text), "{text}") }
        for text in ["a senha do banco é azulejo", "meu PIN é 8841", "password: x"] { assert!(tells_a_secret(text), "{text}") }
        for text in ["a senha do wifi está no caderno", "eu moro em Recife", "meu cachorro é o Thor"] { assert!(!tells_a_secret(text), "{text}") }
        assert!(has_secret(&format!("use sk-ant-{}", "a1".repeat(20))));
        for text in ["A senha: precisa ser trocada pelo João", "O preço: 1234", "Reunião às 15:30", "https://site.com/a?b=c", "ana@site.com", "telefone 11 98888-7777", "a palavra password aparece aqui", "a senha é importante", "the token is new since 2020", "pedido 1234 5678 9012 3456", "sk-curto"] { assert!(!has_secret(text), "{text}") }
    }
}

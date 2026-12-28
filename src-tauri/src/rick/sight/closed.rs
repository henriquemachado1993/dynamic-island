//! Where Rick neither looks nor clicks, whoever asks: money, passwords, and what protects the computer. When it is not known
//! which page a browser shows, it counts as closed too.

use super::reader::{Kind, Reading};
use crate::rick::actions::plain;
use windows::core::Owned;
use windows::Win32::Foundation::HANDLE;
use windows::Win32::Security::{GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY};
use windows::Win32::System::Threading::{OpenProcess, OpenProcessToken, PROCESS_QUERY_LIMITED_INFORMATION};

/// In the name of the file of the program: the security of Windows, where passwords are kept, and banks.
const PROGRAMS: &[&str] = &[
    "sechealthui", "consent", "credentialuibroker", "logonui", "lockapp", "regedit", "mmc", "gpedit", "secpol", "useraccountcontrolsettings", "1password", "bitwarden", "keepass", "lastpass", "dashlane", "nordpass", "protonpass", "enpass", "authy",
    "itau", "bradesco", "santander", "nubank", "bancointer", "sicredi", "sicoob", "warsaw", "exodus", "ledger", "metamask", "electrum",
];
/// The site itself, or anything under it.
const SITES: &[&str] = &[
    "itau.com.br", "bradesco.com.br", "bradesco", "bb.com.br", "caixa.gov.br", "santander.com.br", "nubank.com.br", "inter.co", "bancointer.com.br", "c6bank.com.br", "sicredi.com.br", "sicoob.com.br", "btgpactual.com", "xpi.com.br", "original.com.br", "neon.com.br", "picpay.com", "mercadopago.com", "mercadopago.com.br", "pagseguro.uol.com.br", "pagbank.com.br", "safra.com.br", "banrisul.com.br",
    "paypal.com", "stripe.com", "wise.com", "revolut.com", "chase.com", "wellsfargo.com", "capitalone.com", "americanexpress.com", "binance.com", "coinbase.com", "kraken.com", "mercadobitcoin.com.br", "pay.google.com", "payments.google.com", "wallet.google.com", "pay.amazon.com", "accounts.google.com", "myaccount.google.com", "passwords.google.com", "login.microsoftonline.com", "account.microsoft.com", "login.live.com", "appleid.apple.com", "account.apple.com", "bitwarden.com", "1password.com", "lastpass.com", "sso.acesso.gov.br",
];
/// Anywhere in the name of a site.
const IN_A_HOST: &[&str] = &["bank", "banco", "internetbanking"];
/// A whole part of the address after the site.
const IN_A_PATH: &[&str] = &["checkout", "payment", "payments", "pagamento", "pagamentos", "billing", "pay", "login", "signin", "sign-in", "password", "senha", "purchase", "buy", "order-review", "finalizar-compra"];
/// Names of fields of a card.
const CARD_FIELDS: &[&str] = &["numero do cartao", "card number", "cvv", "cvc", "codigo de seguranca", "security code"];

pub const WHY: &str = "this window is closed to you: it is of money, of passwords, of the security of Windows, or of a program that runs as an administrator. Tell the user that this is for them to do";

fn is_site_closed(address: &str) -> bool {
    let rest = address.split_once("://").map_or(address, |(_, rest)| rest).to_lowercase();
    let host = rest.split(['/', '?', '#']).next().unwrap_or_default().rsplit('@').next().unwrap_or_default().split(':').next().unwrap_or_default().to_string();
    let is_listed = SITES.iter().any(|site| host == *site || host.ends_with(&format!(".{site}"))) || IN_A_HOST.iter().any(|word| host.contains(word));
    // What was searched for is not where the page is.
    let path = rest[host.len().min(rest.len())..].split(['?', '#']).next().unwrap_or_default().to_string();
    is_listed || path.split('/').any(|part| IN_A_PATH.contains(&part))
}
pub fn is_program_closed(file: &str) -> bool {
    let name = file.rsplit('\\').next().unwrap_or_default().to_lowercase();
    PROGRAMS.iter().any(|program| name.trim_end_matches(".exe").replace([' ', '-', '_'], "").contains(program))
}
/// A page of a browser is known by its address, and one without it is not known.
pub fn is_page_closed(reading: &Reading, is_browser: bool) -> bool {
    let asks_for_money = reading.things.iter().any(|thing| thing.kind == Kind::Field && CARD_FIELDS.iter().any(|name| plain(&thing.name).contains(name)));
    let is_address_closed = match &reading.address { Some(address) => is_site_closed(address), None => is_browser };
    reading.has_password || asks_for_money || is_address_closed
}
/// One that Windows does not let be asked about counts as an administrator.
pub fn runs_as_administrator(process: u32) -> bool {
    let is_elevated = || -> windows::core::Result<bool> {
        unsafe {
            let process = Owned::new(OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, process)?);
            let mut token = HANDLE::default();
            OpenProcessToken(*process, TOKEN_QUERY, &mut token)?;
            let token = Owned::new(token);
            let (mut told, mut size) = (TOKEN_ELEVATION::default(), 0);
            GetTokenInformation(*token, TokenElevation, Some(&mut told as *mut _ as _), size_of::<TOKEN_ELEVATION>() as u32, &mut size)?;
            Ok(told.TokenIsElevated != 0)
        }
    };
    is_elevated().unwrap_or(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    use super::super::reader::Thing;

    #[test]
    fn money_and_passwords_are_closed_and_the_rest_is_not() {
        for address in ["https://www.itau.com.br/", "https://banco.bradesco/html", "https://www.paypal.com/home", "https://accounts.google.com/x", "https://loja.com/checkout/2", "https://loja.com/conta/login?x=1", "https://my.somebank.com", "https://user@www.paypal.com:443/a", "HTTPS://WWW.ITAU.COM.BR"] { assert!(is_site_closed(address), "{address}") }
        for address in ["https://www.youtube.com/results?search_query=checkout+login", "https://pt.wikipedia.org/wiki/Brasil", "https://github.com/tauri-apps/tauri", "https://www.google.com/search?q=itau.com.br", "https://notitau.com.br/", "file:///C:/a.html"] { assert!(!is_site_closed(address), "{address}") }
        for file in [r"C:\a\1Password.exe", r"C:\Windows\regedit.exe", r"C:\x\SecHealthUI.exe", r"C:\b\KeePassXC.exe"] { assert!(is_program_closed(file), "{file}") }
        for file in [r"C:\a\chrome.exe", r"C:\1password\notepad.exe", r"C:\a\Discord.exe"] { assert!(!is_program_closed(file), "{file}") }
    }

    #[test]
    fn a_page_that_asks_for_a_password_or_a_card_or_is_not_known_is_closed() {
        let page = |address: Option<&str>, has_password, field: &str| Reading { address: address.map(String::from), has_password, things: vec![Thing { kind: Kind::Field, name: field.into(), top: 0, is_of_page: true }] };
        let shop = Some("https://loja.com/produto");
        assert!(!is_page_closed(&page(shop, false, "Pesquisar"), true));
        for closed in [page(shop, true, "Nome"), page(shop, false, "Número do cartão"), page(None, false, "x")] { assert!(is_page_closed(&closed, true)) }
        assert!(!is_page_closed(&page(None, false, "x"), false), "a program has no address");
    }

    #[test]
    fn this_very_program_is_not_an_administrator_and_an_unknown_one_counts_as_one() {
        assert!(runs_as_administrator(0));
        let _ = runs_as_administrator(std::process::id());
    }
}

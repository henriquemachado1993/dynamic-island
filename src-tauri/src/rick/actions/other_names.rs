//! Names people use for a program that Windows calls something else, without capitals or accents.

const ALSO_CALLED: &[(&str, &str)] = &[
    ("bloco de notas", "notepad"), ("calculadora", "calculator"), ("explorador de arquivos", "file explorer"), ("explorador", "file explorer"), ("gerenciador de arquivos", "file explorer"),
    ("gerenciador de tarefas", "task manager"), ("painel de controle", "control panel"), ("relogio", "clock"), ("fotos", "photos"),
    ("ferramenta de captura", "snipping tool"), ("configuracoes do windows", "settings"), ("configuracoes", "settings"), ("prompt de comando", "command prompt"), ("loja da microsoft", "microsoft store"),
    ("vs code", "visual studio code"), ("vscode", "visual studio code"), ("whatsapp", "whatsapp web"), ("zap", "whatsapp"), ("zap", "whatsapp web"), ("zap zap", "whatsapp"), ("whats", "whatsapp"), ("whats", "whatsapp web"), ("claude desktop", "claude"), ("discord app", "discord"),
];

/// The others by which it may be here, in either language.
pub fn of(asked: &str) -> impl Iterator<Item = &'static str> + '_ {
    ALSO_CALLED.iter().filter_map(move |(one, other)| if *one == asked { Some(*other) } else if *other == asked { Some(*one) } else { None })
}

#[cfg(test)]
mod tests {
    #[test]
    fn a_name_is_known_in_both_languages() {
        assert_eq!(super::of("bloco de notas").collect::<Vec<_>>(), ["notepad"]);
        assert_eq!(super::of("calculator").collect::<Vec<_>>(), ["calculadora"]);
        assert_eq!(super::of("discord").next(), Some("discord app"));
    }
}

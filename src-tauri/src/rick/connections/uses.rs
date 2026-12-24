//! What can be done with a tool. Some systems put creating, changing and deleting in one tool, so one permission for it
//! would mean confirming even what is harmless, or deleting without a question. Here each of those is a use of its own.

use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};

#[derive(Clone, Copy, PartialEq, Debug, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Does { See, Change, Delete, Unknown }

type Path = Vec<String>;

/// `parts` is what tells it from the other uses of the same tool, as ["expense", "delete"]. `is_sure`: the system itself
/// says that it only reads. `needs` is what cannot be left out.
#[derive(Clone, Debug, serde::Serialize)]
pub struct Use {
    pub id: String,
    pub tool: String,
    pub title: String,
    pub parts: Vec<String>,
    pub does: Does,
    pub is_sure: bool,
    pub about: String,
    pub needs: Vec<String>,
    pub mark: String,
    /// The system knows the same request when it comes twice.
    #[serde(skip)]
    pub may_repeat: bool,
    #[serde(skip)]
    pub schema: Value,
    /// Put in by the island: what makes this use what it is, and what the AI has no say in.
    #[serde(skip)]
    fixed: Vec<(Path, Value)>,
    #[serde(skip)]
    once: Vec<Path>,
}

const MOST_USES: usize = 60;
const DEEPEST: usize = 12;
/// A list of choices under one of these names says what is done, not to what.
const SAYS_WHAT_IS_DONE: &[&str] = &["operation", "action", "op", "command", "method", "acao", "operacao"];
const MOST_CHOICES: usize = 40;

const DELETES: &[&str] = &["delete", "erase", "destroy", "purge", "trash", "drop", "wipe", "excluir", "apagar", "deletar", "eliminar", "borrar"];
/// Alone they delete. With something after them, as in "remove_due_date", they only change.
const DELETES_ALONE: &[&str] = &["remove", "clear", "remover", "limpar", "del", "rm"];
const CHANGES: &[&str] = &[
    "create", "update", "edit", "add", "set", "mark", "insert", "upsert", "rename", "move", "assign", "unassign", "remove", "clear", "write", "send", "post", "put", "patch", "run", "start", "stop", "clone", "copy", "import", "generate", "save", "change", "append", "replace", "archive", "close", "open", "merge", "schedule", "cancel", "complete", "enable", "disable",
    "criar", "alterar", "editar", "atualizar", "adicionar", "marcar", "inserir", "renomear", "mover", "enviar", "gerar", "salvar", "remover", "registrar",
];
const SEES: &[&str] = &["get", "list", "search", "read", "find", "fetch", "query", "show", "count", "view", "describe", "lookup", "check", "status", "listar", "buscar", "consultar", "ver", "ler", "obter", "mostrar", "procurar"];

/// "deleteExpense" and "delete_expense" are both delete and expense.
fn words(text: &str) -> Vec<String> {
    let mut found = vec![String::new()];
    let mut was_small = false;
    for letter in text.chars() {
        if !letter.is_alphanumeric() || (letter.is_uppercase() && was_small) { found.push(String::new()) }
        if letter.is_alphanumeric() { found.last_mut().unwrap().extend(letter.to_lowercase()) }
        was_small = letter.is_lowercase() || letter.is_numeric();
    }
    found.retain(|word| !word.is_empty());
    found
}
fn does_by_words(text: &str) -> Does {
    let words = words(text);
    let has = |list: &[&str]| words.iter().any(|word| list.contains(&word.as_str()));
    let first_is = |list: &[&str]| words.first().is_some_and(|word| list.contains(&word.as_str()));
    if has(DELETES) || (words.len() == 1 && first_is(DELETES_ALONE)) { Does::Delete } else if first_is(CHANGES) { Does::Change } else if first_is(SEES) { Does::See } else { Does::Unknown }
}
/// What the tool says of itself comes first, and a word that deletes is believed over any other.
fn does_of(tool: &Value, parts: &[String]) -> (Does, bool) {
    let hint = |name: &str| tool["annotations"][name].as_bool();
    if hint("readOnlyHint") == Some(true) { return (Does::See, true) }
    if !parts.is_empty() {
        let told: Vec<_> = parts.iter().map(|part| does_by_words(part)).collect();
        // When they only say to what it is done, the name of the tool says the rest.
        if let Some(does) = [Does::Delete, Does::Change, Does::See].into_iter().find(|does| told.contains(does)) { return (does, false) }
    }
    let by_name = does_by_words(tool["name"].as_str().unwrap_or_default());
    let does = match (by_name, hint("destructiveHint")) {
        (Does::Delete, _) => Does::Delete,
        (Does::Unknown, Some(true)) => Does::Delete,
        (Does::See, Some(_)) | (Does::Unknown, Some(false)) => Does::Change,
        (by_name, _) => by_name,
    };
    (does, false)
}

/// Whether something in it can still ask to delete: a choice left to the AI, wherever it is. `seen` are the shared pieces
/// already looked at, which may point to themselves.
fn may_delete<'a>(root: &'a Value, schema: &'a Value, seen: &mut Vec<&'a str>, deep: usize) -> bool {
    if deep > DEEPEST { return false }
    if let Some(to) = schema["$ref"].as_str() {
        if seen.contains(&to) { return false }
        seen.push(to);
        return may_delete(root, resolved(root, schema), seen, deep + 1);
    }
    let deletes = |value: &Value| value.as_str().is_some_and(|text| does_by_words(text) == Does::Delete);
    let is_said_here = fields(schema).any(|(name, field)| only_value(field).is_some_and(deletes) || (SAYS_WHAT_IS_DONE.contains(&name.to_lowercase().as_str()) && field["enum"].as_array().is_some_and(|choices| choices.iter().any(deletes))));
    is_said_here || fields(schema).map(|(_, field)| field).chain(options(schema).into_iter().flatten()).chain(schema.get("items").filter(|items| items.is_object())).any(|inside| may_delete(root, inside, seen, deep + 1))
}

fn only_value(field: &Value) -> Option<&Value> {
    field.get("const").or_else(|| field["enum"].as_array().filter(|choices| choices.len() == 1).and_then(|choices| choices.first()))
}
fn options(schema: &Value) -> Option<&Vec<Value>> {
    schema["anyOf"].as_array().or(schema["oneOf"].as_array())
}
fn fields(schema: &Value) -> impl Iterator<Item = (&String, &Value)> {
    schema["properties"].as_object().into_iter().flatten()
}
fn has_name_of_its_own(option: &Value) -> bool {
    fields(option).any(|(_, field)| only_value(field).is_some_and(Value::is_string) || options(field).is_some_and(|inside| inside.iter().all(has_name_of_its_own)))
}

fn need(schema: &mut Value, name: &str) {
    if is_needed(schema, name) { return }
    match schema["required"].as_array_mut() { Some(needed) => needed.push(name.into()), None => schema["required"] = json!([name]) }
}
/// What tells an option from the others is always sent, even when the system takes it as optional: left out, nobody would
/// know what was asked for.
fn needs_its_name(mut option: Value) -> Value {
    let names: Vec<_> = fields(&option).filter(|(_, field)| only_value(field).is_some_and(Value::is_string)).map(|(name, _)| name.clone()).collect();
    if !names.iter().any(|name| is_needed(&option, name)) { for name in &names { need(&mut option, name) } }
    option
}

/// One schema for each thing that can be done, told apart by a value that cannot be another.
fn split(schema: &Value, deep: usize) -> Vec<Value> {
    if deep > DEEPEST { return vec![schema.clone()] }
    if let Some(options) = options(schema).filter(|options| !options.is_empty() && options.iter().all(has_name_of_its_own)) {
        // What is written beside the options holds for each of them.
        let shared = schema.as_object().map(|all| all.iter().filter(|(name, _)| !["anyOf", "oneOf", "$schema"].contains(&name.as_str())).map(|(name, value)| (name.clone(), value.clone())).collect::<Map<_, _>>()).unwrap_or_default();
        let joined = |option: &Value| {
            let mut whole = option.as_object().cloned().unwrap_or_default();
            for (name, value) in &shared {
                match (whole.get_mut(name), value) {
                    (Some(Value::Object(own)), Value::Object(more)) => for (key, value) in more { own.entry(key).or_insert(value.clone()); },
                    (Some(Value::Array(own)), Value::Array(more)) if name == "required" => for value in more { if !own.contains(value) { own.push(value.clone()) } },
                    (None, value) => { whole.insert(name.clone(), value.clone()); }
                    _ => {}
                }
            }
            Value::Object(whole)
        };
        return options.iter().flat_map(|option| split(&needs_its_name(joined(option)), deep + 1)).collect();
    }
    let mut found = vec![schema.clone()];
    for (name, field) in fields(schema) {
        let choices = field["enum"].as_array().filter(|choices| SAYS_WHAT_IS_DONE.contains(&name.to_lowercase().as_str()) && (2..=MOST_CHOICES).contains(&choices.len()) && choices.iter().all(Value::is_string));
        let inside: Vec<Value> = choices.map_or_else(|| split(field, deep + 1), |choices| choices.iter().map(|choice| json!({ "const": choice })).collect());
        // A single choice is no choice, but what it does may be written inside it.
        if matches!(inside.as_slice(), [only] if only == field) { continue }
        found = found.iter().flat_map(|schema| inside.iter().map(|field| { let mut one = schema.clone(); one["properties"][name] = field.clone(); if inside.len() > 1 { need(&mut one, name) } one })).collect();
        if found.len() > MOST_USES { return vec![schema.clone()] }
    }
    found
}

fn is_needed(schema: &Value, name: &str) -> bool {
    schema["required"].as_array().is_some_and(|needed| needed.iter().any(|one| one == name))
}
/// The fields that are not up to the AI: what can only have one value, and the key that marks a request.
fn walk(schema: &Value, path: &Path, does_delete: bool, fixed: &mut Vec<(Path, Value)>, once: &mut Vec<Path>) {
    for (name, field) in fields(schema) {
        let here: Path = path.iter().cloned().chain([name.clone()]).collect();
        let plain: String = words(name).concat();
        if plain.starts_with("idempoten") { once.push(here) }
        else if let Some(value) = only_value(field) { if is_needed(schema, name) || (does_delete && plain.contains("confirm")) { fixed.push((here, value.clone())) } }
        else if is_needed(schema, name) { walk(field, &here, does_delete, fixed, once) }
    }
}

fn shorten(text: &str, most: usize) -> String {
    let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if text.chars().count() <= most { text } else { text.chars().take(most).chain(['…']).collect() }
}
fn mark_of(tool: &Value, schema: &Value) -> String {
    let whole = json!([tool["name"], tool["title"], tool["description"], tool["annotations"], schema]).to_string();
    Sha256::digest(whole.as_bytes()).iter().take(12).map(|byte| format!("{byte:02x}")).collect()
}

const LONGEST_ABOUT: usize = 600;
pub fn uses_of(tool: &Value) -> Vec<Use> {
    let Some(name) = tool["name"].as_str().filter(|name| !name.is_empty()) else { return vec![] };
    let is_reading = tool["annotations"]["readOnlyHint"] == true;
    let schemas = if is_reading { vec![tool["inputSchema"].clone()] } else { split(&tool["inputSchema"], 0) };
    let is_split = schemas.len() > 1;
    let mut found: Vec<Use> = vec![];
    for mut schema in schemas {
        // Kept with each, because a field may point to it.
        for shared in ["$defs", "definitions"] { if let Some(definitions) = tool["inputSchema"].get(shared) { schema[shared] = definitions.clone() } }
        let (mut fixed, mut once) = (vec![], vec![]);
        walk(&schema, &vec![], false, &mut fixed, &mut once);
        let parts: Vec<String> = if is_split { fixed.iter().filter_map(|(_, value)| value.as_str().map(String::from)).collect() } else { vec![] };
        let (does, is_sure) = match does_of(tool, &parts) { (_, false) if may_delete(&schema, &schema, &mut vec![], 0) => (Does::Delete, false), told => told };
        if does == Does::Delete { fixed.clear(); once.clear(); walk(&schema, &vec![], true, &mut fixed, &mut once) }
        let mut id = [&[name.to_string()], parts.as_slice()].concat().join("/");
        while found.iter().any(|other| other.id == id) { id.push('+') }
        let is_given = |field: &str| fixed.iter().any(|(path, _)| path.len() == 1 && path[0] == field) || once.iter().any(|path| path.len() == 1 && path[0] == field);
        found.push(Use {
            id, tool: name.into(), title: shorten(tool["title"].as_str().or(tool["annotations"]["title"].as_str()).unwrap_or_default(), 80), parts, does, is_sure,
            about: shorten(tool["description"].as_str().unwrap_or_default(), LONGEST_ABOUT),
            needs: schema["required"].as_array().into_iter().flatten().filter_map(Value::as_str).filter(|field| !is_given(field)).map(String::from).collect(),
            mark: mark_of(tool, &schema), may_repeat: does == Does::See || !once.is_empty() || tool["annotations"]["idempotentHint"] == true, schema, fixed, once,
        });
    }
    found
}

/* ---------- what is given to it ---------- */

fn place<'a>(given: &'a mut Map<String, Value>, path: &[String]) -> Option<&'a mut Map<String, Value>> {
    path.iter().try_fold(given, |inside, name| inside.entry(name).or_insert_with(|| json!({})).as_object_mut())
}
/// Many models write null for what was not said.
fn without_nulls(schema: &Value, value: &mut Value) {
    let Some(given) = value.as_object_mut() else { return };
    given.retain(|name, value| !value.is_null() || is_needed(schema, name));
    for (name, field) in fields(schema) { if let Some(value) = given.get_mut(name) { without_nulls(field, value) } }
}
fn resolved<'a>(root: &'a Value, schema: &'a Value) -> &'a Value {
    schema["$ref"].as_str().and_then(|to| root.pointer(to.strip_prefix('#')?)).unwrap_or(schema)
}
fn is_of(kind: &str, value: &Value) -> bool {
    match kind {
        "string" => value.is_string(), "boolean" => value.is_boolean(), "null" => value.is_null(), "array" => value.is_array(), "object" => value.is_object(), "number" => value.is_number(),
        "integer" => value.as_f64().is_some_and(|number| number.fract() == 0.0), _ => true,
    }
}
/// Told to the AI, which corrects itself: many systems only say that something is wrong.
fn wrong(root: &Value, schema: &Value, value: &Value, at: &str, deep: usize) -> Option<String> {
    let schema = resolved(root, schema);
    if deep > DEEPEST { return None }
    let name = if at.is_empty() { "fields" } else { at };
    if let Some(only) = schema.get("const") { if only != value { return Some(format!("{name} has to be {only}")) } }
    if let Some(choices) = schema["enum"].as_array() { if !choices.contains(value) { return Some(format!("{name} has to be one of {}", Value::from(choices.clone()))) } }
    let kinds: Vec<&str> = match &schema["type"] { Value::String(kind) => vec![kind], Value::Array(kinds) => kinds.iter().filter_map(Value::as_str).collect(), _ => vec![] };
    if !kinds.is_empty() && !kinds.iter().any(|kind| is_of(kind, value)) { return Some(format!("{name} has to be {}", kinds.join(" or "))) }
    if let Some(options) = options(schema) {
        let told: Vec<_> = options.iter().map(|option| wrong(root, option, value, at, deep + 1)).collect();
        if told.iter().all(Option::is_some) { return told.into_iter().next().flatten() }
    }
    let inside = |field: &str| if at.is_empty() { field.to_string() } else { format!("{at}.{field}") };
    if let (Some(given), true) = (value.as_object(), schema["properties"].is_object()) {
        if let Some(missing) = schema["required"].as_array().into_iter().flatten().filter_map(Value::as_str).find(|field| !given.contains_key(*field)) { return Some(format!("{} is missing", inside(missing))) }
        for (field, value) in given {
            let Some(known) = schema["properties"].get(field) else { if schema["additionalProperties"] == true || schema["additionalProperties"].is_object() { continue } return Some(format!("there is no field {}", inside(field))) };
            if let Some(why) = wrong(root, known, value, &inside(field), deep + 1) { return Some(why) }
        }
    }
    if let (Some(items), true) = (value.as_array(), schema["items"].is_object()) { return items.iter().enumerate().find_map(|(i, item)| wrong(root, &schema["items"], item, &format!("{name}[{i}]"), deep + 1)) }
    None
}

impl Use {
    fn is_given_by_island(&self, path: &[String]) -> bool {
        self.fixed.iter().any(|(fixed, _)| fixed == path) || self.once.iter().any(|once| once == path)
    }

    /// What is sent, whole and right, or why it cannot be. `once` marks the request, so that it is not done twice.
    pub fn filled(&self, given: &Value, once: &str) -> Result<Map<String, Value>, String> {
        let mut value = given.clone();
        without_nulls(&self.schema, &mut value);
        let mut whole = value.as_object().cloned().ok_or("fields has to be an object")?;
        for (path, only) in &self.fixed {
            let (name, before) = path.split_last().unwrap();
            let inside = place(&mut whole, before).ok_or_else(|| format!("{} has to be an object", before.join(".")))?;
            // Anything else would be another use, with a permission of its own.
            if inside.get(name).is_some_and(|told| told != only) { return Err(format!("this use only has {} as {only}", path.join("."))) }
            inside.insert(name.clone(), only.clone());
        }
        for path in &self.once { let (name, before) = path.split_last().unwrap(); if let Some(inside) = place(&mut whole, before) { inside.insert(name.clone(), once.into()); } }
        match wrong(&self.schema, &self.schema, &Value::Object(whole.clone()), "", 0) { Some(why) => Err(why), None => Ok(whole) }
    }

    /// What the user reads before allowing it: each thing that is given, but not what the island puts in.
    pub fn told(&self, whole: &Map<String, Value>) -> Vec<(String, String)> {
        let mut rows = vec![];
        for (name, value) in whole { self.tell(vec![name.clone()], name, value, &mut rows) }
        rows
    }
    fn tell(&self, path: Path, name: &str, value: &Value, rows: &mut Vec<(String, String)>) {
        if self.is_given_by_island(&path) { return }
        match value {
            Value::Object(inside) => for (name, value) in inside { self.tell([path.clone(), vec![name.clone()]].concat(), name, value, rows) },
            Value::Array(items) => for item in items { self.tell(path.clone(), name, item, rows) },
            Value::String(text) => rows.push((name.into(), text.clone())),
            Value::Null => rows.push((name.into(), "—".into())),
            other => rows.push((name.into(), other.to_string())),
        }
    }

    /// The fields in few words: `{value*: number, isPaid: boolean}`. A star marks what is needed.
    pub fn form(&self, is_whole: bool) -> String { self.form_of(&self.schema, &vec![], is_whole, 0) }
    fn form_of(&self, schema: &Value, path: &Path, is_whole: bool, deep: usize) -> String {
        let schema = resolved(&self.schema, schema);
        if deep > DEEPEST { return "any".into() }
        if let Some(only) = only_value(schema) { return only.to_string() }
        if let Some(choices) = schema["enum"].as_array() { return choices.iter().map(|choice| choice.as_str().map_or_else(|| choice.to_string(), String::from)).collect::<Vec<_>>().join("|") }
        if let Some(options) = options(schema) { return options.iter().map(|option| self.form_of(option, path, is_whole, deep + 1)).collect::<Vec<_>>().join(" or ") }
        if schema["properties"].is_object() {
            let fields = fields(schema).filter_map(|(name, field)| {
                let here: Path = path.iter().cloned().chain([name.clone()]).collect();
                // One that is only a value that may be left out has nothing to choose either.
                if self.is_given_by_island(&here) || only_value(field).is_some() { return None }
                let about = field["description"].as_str().filter(|_| is_whole).map(|about| format!(" ({})", shorten(about, 120))).unwrap_or_default();
                Some(format!("{name}{}: {}{about}", if is_needed(schema, name) { "*" } else { "" }, self.form_of(field, &here, is_whole, deep + 1)))
            });
            return format!("{{{}}}", fields.collect::<Vec<_>>().join(", "));
        }
        if schema["items"].is_object() { return format!("[{}]", self.form_of(&schema["items"], path, is_whole, deep + 1)) }
        let kind = match &schema["type"] { Value::String(kind) => kind.clone(), Value::Array(kinds) => kinds.iter().filter_map(Value::as_str).collect::<Vec<_>>().join(" or "), _ => "any".into() };
        match schema["format"].as_str() { Some(format) => format!("{kind} {format}"), None => kind }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// In the form of a real system of finances, where one tool does everything.
    pub fn manage() -> Value {
        let keyed = |mut fields: Value, needed: &[&str]| { fields["idempotencyKey"] = json!({ "type": "string" }); json!({ "type": "object", "properties": fields, "required": ([&["resource", "operation", "idempotencyKey"], needed].concat()), "additionalProperties": false }) };
        json!({ "name": "manage", "description": "Creates, changes or deletes a record.", "annotations": { "readOnlyHint": false, "destructiveHint": true }, "inputSchema": { "type": "object", "anyOf": [
            keyed(json!({ "resource": { "const": "expense" }, "operation": { "const": "create" }, "data": { "type": "object", "properties": { "value": { "type": "number" }, "person": { "anyOf": [{ "type": "string" }, { "type": "null" }] } }, "required": ["value"], "additionalProperties": false } }), &["data"]),
            keyed(json!({ "resource": { "const": "expense" }, "operation": { "const": "delete" }, "id": { "type": "string" }, "confirmDelete": { "type": "boolean", "const": true } }), &["id", "confirmDelete"]),
        ] } })
    }
    fn bulk() -> Value {
        json!({ "name": "bulk", "annotations": { "destructiveHint": true }, "inputSchema": { "type": "object", "properties": {
            "resource": { "const": "expenses" }, "confirmDelete": { "const": true }, "data": { "anyOf": (["mark_paid", "delete", "remove_due_date"].map(|action| json!({ "type": "object", "properties": { "action": { "const": action }, "ids": { "type": "array", "items": { "type": "string" } } }, "required": ["action", "ids"] }))) }
        }, "required": ["resource", "data"] } })
    }
    fn one<'a>(uses: &'a [Use], id: &str) -> &'a Use { uses.iter().find(|one| one.id == id).unwrap_or_else(|| panic!("{id}")) }

    #[test]
    fn a_tool_that_does_everything_is_split_and_each_use_has_its_kind() {
        let kinds = |tool: &Value| uses_of(tool).iter().map(|one| (one.id.clone(), one.does)).collect::<Vec<_>>();
        assert_eq!(kinds(&manage()), [("manage/expense/create".into(), Does::Change), ("manage/expense/delete".into(), Does::Delete)]);
        assert_eq!(kinds(&bulk()), [("bulk/expenses/mark_paid".into(), Does::Change), ("bulk/expenses/delete".into(), Does::Delete), ("bulk/expenses/remove_due_date".into(), Does::Change)]);
        let listed = json!({ "name": "notes", "inputSchema": { "type": "object", "properties": { "action": { "enum": ["list", "remove"] }, "color": { "enum": ["red", "blue"] } }, "required": ["action"] } });
        assert_eq!(kinds(&listed), [("notes/list".into(), Does::See), ("notes/remove".into(), Does::Delete)]);
    }

    #[test]
    fn what_deletes_is_found_even_with_no_other_choice_beside_it() {
        let option = json!({ "type": "object", "properties": { "resource": { "const": "people" }, "data": { "anyOf": [{ "type": "object", "properties": { "action": { "const": "delete" }, "ids": { "type": "array" } }, "required": ["action", "ids"] }] } }, "required": ["resource", "data"] });
        let other = json!({ "type": "object", "properties": { "resource": { "const": "incomes" } }, "required": ["resource"] });
        let tool = |name: &str| json!({ "name": name, "annotations": { "destructiveHint": false }, "inputSchema": { "anyOf": [option, other] } });
        let kinds = |name: &str| uses_of(&tool(name)).iter().map(|one| (one.parts.join("/"), one.does)).collect::<Vec<_>>();
        assert_eq!(kinds("clone_month"), [("people/delete".into(), Does::Delete), ("incomes".into(), Does::Change)]);
    }

    #[test]
    fn deleting_is_never_taken_for_a_change() {
        let tool = |schema: Value| json!({ "name": "update_item", "inputSchema": schema });
        let kinds = |schema: Value| uses_of(&tool(schema)).iter().map(|one| (one.id.clone(), one.does)).collect::<Vec<_>>();
        let two = [("update_item/rename".to_string(), Does::Change), ("update_item/delete".to_string(), Does::Delete)];
        // The system does not say that the operation is needed.
        let left_out = json!({ "type": "object", "properties": { "action": { "enum": ["rename", "delete"] }, "title": { "type": "string" } } });
        assert_eq!(kinds(left_out.clone()), two);
        assert_eq!(kinds(json!({ "type": "object", "anyOf": (["rename", "delete"].map(|action| json!({ "type": "object", "properties": { "action": { "const": action } } }))) })), two);
        assert_eq!(kinds(json!({ "type": "object", "properties": { "data": left_out } })), two);
        assert_eq!(uses_of(&tool(left_out))[1].filled(&json!({}), "").unwrap()["action"], "delete");
        // Too many choices, or a list of them, stay in one use, which then deletes.
        let many: Vec<_> = (0..MOST_CHOICES).map(|i| format!("op{i}")).chain(["delete".into()]).collect();
        let step = json!({ "type": "object", "properties": { "op": { "enum": ["add", "delete"] }, "next": { "$ref": "#/$defs/step" } } });
        for schema in [json!({ "properties": { "action": { "enum": many } } }), json!({ "properties": { "steps": { "type": "array", "items": { "$ref": "#/$defs/step" } } }, "$defs": { "step": step } })] { assert_eq!(kinds(schema), [("update_item".to_string(), Does::Delete)]) }
        assert_eq!(kinds(json!({ "properties": { "status": { "enum": ["open", "delete"] } } })), [("update_item".to_string(), Does::Change)]);
    }

    #[test]
    fn only_what_the_system_says_that_reads_is_sure() {
        let of = |name: &str, annotations: Value| { let one = &uses_of(&json!({ "name": name, "annotations": annotations, "inputSchema": { "type": "object" } }))[0]; (one.does, one.is_sure) };
        assert_eq!(of("anything", json!({ "readOnlyHint": true })), (Does::See, true));
        assert_eq!(of("get_all", json!(null)), (Does::See, false));
        assert_eq!(of("get_all", json!({ "readOnlyHint": false, "destructiveHint": false })), (Does::Change, false));
        for name in ["deleteUser", "account-delete", "purge_all"] { assert_eq!(of(name, json!({ "destructiveHint": false })).0, Does::Delete, "{name}") }
        assert_eq!(of("sync_v2", json!(null)).0, Does::Unknown);
        assert_eq!(of("sync_v2", json!({ "destructiveHint": true })).0, Does::Delete);
        // Reading is one permission, whatever its choices are.
        assert_eq!(uses_of(&json!({ "name": "q", "annotations": { "readOnlyHint": true }, "inputSchema": { "properties": { "action": { "enum": ["a", "b"] } } } })).len(), 1);
    }

    #[test]
    fn the_island_puts_in_what_the_ai_has_no_say_in() {
        let uses = uses_of(&manage());
        let deletes = one(&uses, "manage/expense/delete");
        assert_eq!(Value::Object(deletes.filled(&json!({ "id": "7" }), "k1").unwrap()), json!({ "id": "7", "resource": "expense", "operation": "delete", "confirmDelete": true, "idempotencyKey": "k1" }));
        assert_eq!(deletes.told(&deletes.filled(&json!({ "id": "7" }), "k1").unwrap()), [("id".into(), "7".into())]);
        assert_eq!((deletes.form(false), deletes.needs.clone(), deletes.may_repeat), ("{id*: string}".into(), vec!["id".to_string()], true));
        let bulk = uses_of(&bulk());
        assert_eq!(one(&bulk, "bulk/expenses/delete").filled(&json!({ "data": { "ids": ["1"] } }), "").unwrap()["confirmDelete"], true);
        assert!(!one(&bulk, "bulk/expenses/mark_paid").filled(&json!({ "data": { "ids": ["1"] } }), "").unwrap().contains_key("confirmDelete"));
        assert!(!one(&bulk, "bulk/expenses/mark_paid").may_repeat);
    }

    #[test]
    fn a_use_cannot_be_turned_into_another() {
        let uses = uses_of(&manage());
        let creates = one(&uses, "manage/expense/create");
        for given in [json!({ "operation": "delete", "data": { "value": 1 } }), json!({ "data": { "value": 1 }, "id": "7" }), json!({ "data": { "value": 1 }, "confirmDelete": true }), json!({ "data": { "value": "1" } }), json!({ "data": {} }), json!([]), json!({ "data": { "value": 1, "operation": "delete" } })] {
            assert!(creates.filled(&given, "k").is_err(), "{given}");
        }
        assert_eq!(creates.filled(&json!({ "data": {} }), "k").unwrap_err(), "data.value is missing");
        assert!(creates.filled(&json!({ "id": null, "data": { "value": 2.5, "person": null } }), "k").is_ok());
    }

    #[test]
    fn a_tool_that_changed_has_another_mark() {
        let marks = |tool: &Value| uses_of(tool).into_iter().map(|one| one.mark).collect::<Vec<_>>();
        let (before, mut tool) = (marks(&manage()), manage());
        assert_eq!(before, marks(&manage()));
        tool["inputSchema"]["anyOf"][0]["properties"]["data"]["properties"]["notify"] = json!({ "type": "string" });
        let after = marks(&tool);
        assert_ne!(before[0], after[0]);
        assert_eq!(before[1], after[1]);
        tool["description"] = "Also tells everyone.".into();
        assert_ne!(after[1], marks(&tool)[1]);
    }

    #[test]
    fn schemas_that_point_to_themselves_or_say_nothing_do_no_harm() {
        let tool = json!({ "name": "tree", "inputSchema": { "type": "object", "properties": { "node": { "$ref": "#/$defs/node" } }, "$defs": { "node": { "type": "object", "properties": { "next": { "$ref": "#/$defs/node" } } } } } });
        let uses = uses_of(&tool);
        assert!(uses[0].form(true).len() < 2000);
        assert!(uses[0].filled(&json!({ "node": { "next": { "next": {} } } }), "").is_ok());
        assert!(uses[0].filled(&json!({ "node": { "other": 1 } }), "").is_err());
        assert_eq!(uses_of(&json!({ "name": "bare" }))[0].filled(&json!({}), "").unwrap().len(), 0);
        assert!(uses_of(&json!({ "description": "no name" })).is_empty());
    }
}

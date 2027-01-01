//! An alert's pattern is written for JavaScript (the editor checks it with `new RegExp(src, 'i')`).
//! Some spellings JavaScript takes as plain text are errors here, or mean something else: `{C}`,
//! `[^]`, `[[]`, `\<`. [`from_js`] writes them the way this crate reads the same meaning.
//!
//! `\d` and `\w` are written out as JavaScript means them, plain letters and digits: this crate's hold
//! every alphabet, and `\w{255}` of those is already too big to compile.
//!
//! What has no equivalent (lookaround, back-references) comes out as it went in and does not compile;
//! the editor refuses those (`src/shared/enginePattern.ts`). `tests/fixtures/alert-patterns.json` holds
//! both sides to the same answers.

/// One member of a `[...]`: a character, a set such as `\d`, or text this crate must refuse.
enum Member {
    Char(char),
    Set(String),
}

/// `src` as this crate must read it to match what JavaScript matches.
pub fn from_js(src: &str) -> String {
    let c: Vec<char> = src.chars().collect();
    let mut out = String::with_capacity(src.len() + 8);
    let mut i = 0;
    while i < c.len() {
        i = match c[i] {
            '\\' => escape(&c, i, &mut out),
            '[' => class(&c, i, &mut out),
            '{' if !is_quantifier(&c[i..]) => {
                out.push_str(r"\{");
                i + 1
            }
            other => {
                out.push(other);
                i + 1
            }
        };
    }
    out
}

/// `{3}`, `{3,}` or `{3,5}`. JavaScript reads any other `{` as the character.
fn is_quantifier(c: &[char]) -> bool {
    let digits = |from: usize| c[from..].iter().take_while(|d| d.is_ascii_digit()).count();
    let least = digits(1);
    if least == 0 {
        return false;
    }
    let mut at = 1 + least;
    if c.get(at) == Some(&',') {
        at += 1 + digits(at + 1);
    }
    c.get(at) == Some(&'}')
}

/// The escape at `c[i]`, outside a class. Answers where to go on.
fn escape(c: &[char], i: usize, out: &mut String) -> usize {
    let Some(&e) = c.get(i + 1) else {
        out.push('\\');
        return i + 1;
    };
    let as_written = match e {
        'b' | 'B' | '1'..='9' => true,
        'k' => c.get(i + 2) == Some(&'<'),
        _ => false,
    };
    if let Some(set) = named_set(e) {
        out.push_str(set);
        return i + 2;
    }
    if as_written {
        out.extend(['\\', e]);
        return i + 2;
    }
    match escaped_char(c, i) {
        Some((ch, next)) => {
            push_literal(ch, out);
            next
        }
        None => {
            out.extend(['\\', e]);
            i + 2
        }
    }
}

/// `\d`, `\w`, `\s` and their opposites; the same text works inside a `[...]`.
fn named_set(e: char) -> Option<&'static str> {
    Some(match e {
        'd' => "[0-9]",
        'D' => "[^0-9]",
        'w' => "[0-9A-Za-z_]",
        'W' => "[^0-9A-Za-z_]",
        's' => r"\s",
        'S' => r"\S",
        _ => return None,
    })
}

/// The control characters an escape names by a letter.
const CONTROLS: &[(char, char)] = &[
    ('n', '\n'),
    ('r', '\r'),
    ('t', '\t'),
    ('f', '\u{c}'),
    ('v', '\u{b}'),
];

/// The character an escape stands for and where it ends; `None` for one this crate cannot say
/// (an octal escape, half of a surrogate pair).
fn escaped_char(c: &[char], i: usize) -> Option<(char, usize)> {
    let hex = |digits: usize| {
        let text: String = c.get(i + 2..i + 2 + digits)?.iter().collect();
        text.bytes()
            .all(|b| b.is_ascii_hexdigit())
            .then(|| u32::from_str_radix(&text, 16).ok())
            .flatten()
    };
    let e = *c.get(i + 1)?;
    if let Some(&(_, ch)) = CONTROLS.iter().find(|(letter, _)| *letter == e) {
        return Some((ch, i + 2));
    }
    Some(match e {
        '0' if !c.get(i + 2).is_some_and(char::is_ascii_digit) => ('\0', i + 2),
        '0'..='9' => return None,
        'x' => hex(2).map_or(Some(('x', i + 2)), |n| Some((char::from_u32(n)?, i + 4)))?,
        'u' => hex(4).map_or(Some(('u', i + 2)), |n| Some((char::from_u32(n)?, i + 6)))?,
        // `\cJ` is the control character; `\c` before anything else is the backslash itself.
        'c' => match c.get(i + 2).filter(|l| l.is_ascii_alphabetic()) {
            Some(&l) => (char::from(l as u8 % 32), i + 3),
            None => ('\\', i + 1),
        },
        // Any other escaped character is that character: `\<`, `\/`, and a letter with no meaning.
        other => (other, i + 2),
    })
}

fn push_literal(ch: char, out: &mut String) {
    if ch.is_ascii_punctuation() && !matches!(ch, '<' | '>') {
        out.push('\\');
    }
    out.push(ch);
}

/// The `[...]` at `c[i]`. Answers where to go on.
fn class(c: &[char], i: usize, out: &mut String) -> usize {
    let negated = c.get(i + 1) == Some(&'^');
    let mut at = i + 1 + usize::from(negated);
    let mut body = String::new();
    while c.get(at).is_some_and(|&x| x != ']') {
        let (first, next) = member(c, at);
        at = next;
        let ranged = c.get(at) == Some(&'-') && c.get(at + 1).is_some_and(|&x| x != ']');
        if !ranged {
            push_member(&first, &mut body);
            continue;
        }
        let (last, next) = member(c, at + 1);
        at = next;
        push_member(&first, &mut body);
        // `[\w-.]` has no range in it: JavaScript takes the dash as a dash.
        let range = matches!((&first, &last), (Member::Char(_), Member::Char(_)));
        body.push_str(if range { "-" } else { r"\-" });
        push_member(&last, &mut body);
    }
    match (body.is_empty(), negated) {
        // `[^]` is any character and `[]` is none; here the `]` would open the list.
        (true, true) => out.push_str(r"[\s\S]"),
        (true, false) => out.push_str(r"[^\s\S]"),
        (false, _) => {
            out.push_str(if negated { "[^" } else { "[" });
            out.push_str(&body);
            out.push(']');
        }
    }
    at + 1
}

fn member(c: &[char], i: usize) -> (Member, usize) {
    if c[i] != '\\' {
        return (Member::Char(c[i]), i + 1);
    }
    if let Some(set) = c.get(i + 1).and_then(|e| named_set(*e)) {
        return (Member::Set(set.to_owned()), i + 2);
    }
    match c.get(i + 1) {
        Some('b') => (Member::Char('\u{8}'), i + 2),
        Some(e) => match escaped_char(c, i) {
            Some((ch, next)) => (Member::Char(ch), next),
            None => (Member::Set(format!(r"\{e}")), i + 2),
        },
        None => (Member::Char('\\'), i + 1),
    }
}

fn push_member(m: &Member, out: &mut String) {
    match m {
        Member::Char(ch) => push_literal(*ch, out),
        Member::Set(s) => out.push_str(s),
    }
}

#[cfg(test)]
mod tests {
    use super::super::build_regex;

    /// The list both sides read: a pattern compiles here exactly when the editor lets it through, and
    /// then matches the texts JavaScript matches (`tests/enginePattern.test.mts` checks that half).
    #[test]
    fn a_pattern_the_editor_accepts_compiles_and_matches_what_javascript_does() {
        let list: serde_json::Value = serde_json::from_str(include_str!(
            "../../../../../tests/fixtures/alert-patterns.json"
        ))
        .unwrap();
        let texts: Vec<&str> = list["texts"]
            .as_array()
            .unwrap()
            .iter()
            .map(|t| t.as_str().unwrap())
            .collect();
        let mut wrong = Vec::new();
        for row in list["patterns"].as_array().unwrap() {
            let pattern = row["pattern"].as_str().unwrap();
            let want: Vec<u64> = row["matches"]
                .as_array()
                .map(|m| m.iter().filter_map(serde_json::Value::as_u64).collect())
                .unwrap_or_default();
            match build_regex(pattern) {
                Ok(re) => {
                    let got: Vec<u64> = (0u64..)
                        .zip(&texts)
                        .filter(|(_, t)| re.is_match(t))
                        .map(|(i, _)| i)
                        .collect();
                    if got != want {
                        wrong.push(format!("{pattern}: {got:?}, not {want:?}"));
                    }
                }
                Err(e) if row["runs"] == true => wrong.push(format!("{pattern}: {e}")),
                Err(_) => {}
            }
        }
        assert!(wrong.is_empty(), "{}", wrong.join("\n"));
    }
}

use crate::rx;
use std::sync::LazyLock;

const LIST: &str = include_str!("words.txt");

static BOOK: LazyLock<Vec<(String, &'static str)>> = LazyLock::new(|| {
    let mut out: Vec<(String, &str)> = LIST.split('|').filter_map(|row| row.split_once('=')).flat_map(|(left, right)| left.split(',').map(move |stem| (stem.replace('ё', "е"), right))).collect();
    out.sort_by_key(|(stem, _)| std::cmp::Reverse(stem.chars().count()));
    out
});

pub fn has_cyrillic(text: &str) -> bool {
    rx!(r"(?i)[а-яёіїєґ]").is_match(text)
}

fn fits(word: &str, stem: &str) -> bool {
    word.starts_with(stem) && (stem.chars().count() > 3 || word.chars().count() - stem.chars().count() <= 2)
}

pub fn to_english(query: &str) -> String {
    let low = query.to_lowercase().replace('ё', "е");
    let words: Vec<&str> = low.split(|c: char| !(c.is_alphanumeric() || "'’-".contains(c))).filter(|w| !w.is_empty()).collect();
    if !words.iter().any(|w| has_cyrillic(w)) {
        return String::new();
    }
    let (mut out, mut known): (Vec<&str>, bool) = (Vec::new(), false);
    for word in words {
        if !has_cyrillic(word) {
            out.push(word);
        } else if let Some((_, found)) = BOOK.iter().find(|(stem, _)| fits(word, stem)) {
            known = true;
            out.extend(found.split(' '));
        }
    }
    if !known {
        return String::new();
    }
    let mut unique: Vec<&str> = Vec::new();
    for word in out {
        if !unique.contains(&word) {
            unique.push(word);
        }
    }
    unique.join(" ")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn speaks_english() {
        assert_eq!(to_english("миникарта"), "minimap");
        assert_eq!(to_english("рюкзаки create"), "backpack create");
        assert_eq!(to_english("sodium"), "");
        assert_eq!(to_english("ыыы"), "");
        assert_eq!(to_english("адмирал"), "");
    }
}

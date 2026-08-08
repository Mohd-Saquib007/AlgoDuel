// Lightweight code-similarity check between two battle opponents' submitted
// source. This is a heuristic screen, not a proof — it flags matches for
// human review rather than auto-penalizing anyone, since token-overlap
// similarity has real false positives (short/simple solutions, shared
// boilerplate, common idioms).

function normalize(code) {
    return String(code || "")
        // strip line + block comments (best-effort across C-like/Python/etc.)
        .replace(/\/\/.*$/gm, "")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/#.*$/gm, "")
        // collapse all whitespace and lowercase — we're comparing structure/
        // tokens, not formatting or naming style
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
}

function tokenize(normalized) {
    return normalized.split(/[^a-z0-9_]+/).filter(Boolean);
}

// Keywords/stdlib names across the languages this platform actually grades
// (cpp/java/python/javascript) — anything NOT in this set is assumed to be
// a user-chosen identifier (variable/function/class name) and gets folded
// into a single placeholder token before comparison. Without this, renaming
// every variable is enough to evade pure token-overlap similarity entirely,
// since identifiers are the majority of tokens in most short solutions.
const KEYWORDS = new Set([
    // C++ / Java
    "int", "long", "short", "float", "double", "char", "bool", "boolean", "void",
    "class", "struct", "public", "private", "protected", "static", "final", "const",
    "return", "if", "else", "for", "while", "do", "switch", "case", "default", "break",
    "continue", "new", "delete", "this", "super", "true", "false", "null", "nullptr",
    "vector", "string", "map", "set", "unordered_map", "unordered_set", "pair", "list",
    "queue", "stack", "priority_queue", "array", "arraylist", "hashmap", "hashset",
    "include", "using", "namespace", "std", "template", "typename", "auto", "size",
    "push_back", "pop_back", "size_t", "throws", "extends", "implements", "interface",
    "import", "package", "system", "out", "println", "print",
    // Python
    "def", "elif", "not", "and", "or", "in", "is", "lambda", "self", "none", "pass",
    "try", "except", "finally", "raise", "with", "as", "yield", "global", "nonlocal",
    "len", "range", "append", "sorted", "reversed", "enumerate", "zip", "dict",
    // JavaScript
    "function", "var", "let", "const", "typeof", "instanceof", "undefined", "console",
    "log", "prototype", "require", "module", "exports", "async", "await",
]);

const IDENTIFIER_PLACEHOLDER = "ID";

function normalizeIdentifiers(tokens) {
    return tokens.map((t) => {
        if (KEYWORDS.has(t)) return t;
        if (/^\d+$/.test(t)) return t; // keep numeric literals distinct from identifiers
        return IDENTIFIER_PLACEHOLDER;
    });
}

function jaccardSimilarity(itemsA, itemsB) {
    const setA = new Set(itemsA);
    const setB = new Set(itemsB);
    if (setA.size === 0 || setB.size === 0) return 0;

    let intersection = 0;
    for (const item of setA) {
        if (setB.has(item)) intersection++;
    }
    const union = setA.size + setB.size - intersection;
    return union === 0 ? 0 : intersection / union;
}

// Trigrams over the (identifier-normalized) token STREAM, not the set — a
// pure bag-of-tokens comparison is blind to order, so two solutions that
// happen to use the same vocabulary in a totally different structure would
// still score high. Overlapping consecutive-token windows capture local
// structure/order, which is what actually distinguishes "copied logic" from
// "coincidentally similar vocabulary."
function ngrams(tokens, n = 3) {
    if (tokens.length < n) return [tokens.join(" ")];
    const grams = [];
    for (let i = 0; i <= tokens.length - n; i++) {
        grams.push(tokens.slice(i, i + n).join(" "));
    }
    return grams;
}

const FLAG_THRESHOLD = 0.85;
const MIN_TOKENS = 15; // below this, similarity is too noisy to mean anything

function checkPlagiarism(codeA, codeB) {
    const rawTokensA = tokenize(normalize(codeA));
    const rawTokensB = tokenize(normalize(codeB));

    if (rawTokensA.length < MIN_TOKENS || rawTokensB.length < MIN_TOKENS) {
        return { similarity: 0, flagged: false, reason: "too_short" };
    }

    const idTokensA = normalizeIdentifiers(rawTokensA);
    const idTokensB = normalizeIdentifiers(rawTokensB);

    // Two independent signals — vocabulary overlap (set) and local structure
    // (sequence) — combined by taking the max, since either one alone
    // crossing the threshold is meaningful evidence, not just their average.
    const vocabularySimilarity = jaccardSimilarity(idTokensA, idTokensB);
    const structureSimilarity = jaccardSimilarity(ngrams(idTokensA, 3), ngrams(idTokensB, 3));
    const similarity = Math.max(vocabularySimilarity, structureSimilarity);

    return {
        similarity,
        flagged: similarity >= FLAG_THRESHOLD,
        vocabularySimilarity,
        structureSimilarity,
    };
}

module.exports = { checkPlagiarism, FLAG_THRESHOLD };

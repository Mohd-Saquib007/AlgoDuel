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

function jaccardSimilarity(tokensA, tokensB) {
    const setA = new Set(tokensA);
    const setB = new Set(tokensB);
    if (setA.size === 0 || setB.size === 0) return 0;

    let intersection = 0;
    for (const tok of setA) {
        if (setB.has(tok)) intersection++;
    }
    const union = setA.size + setB.size - intersection;
    return union === 0 ? 0 : intersection / union;
}

const FLAG_THRESHOLD = 0.85;
const MIN_TOKENS = 15; // below this, similarity is too noisy to mean anything

function checkPlagiarism(codeA, codeB) {
    const tokensA = tokenize(normalize(codeA));
    const tokensB = tokenize(normalize(codeB));

    if (tokensA.length < MIN_TOKENS || tokensB.length < MIN_TOKENS) {
        return { similarity: 0, flagged: false, reason: "too_short" };
    }

    const similarity = jaccardSimilarity(tokensA, tokensB);
    return { similarity, flagged: similarity >= FLAG_THRESHOLD };
}

module.exports = { checkPlagiarism, FLAG_THRESHOLD };

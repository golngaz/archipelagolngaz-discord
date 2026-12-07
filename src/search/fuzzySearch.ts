/**
 * Recherche textuelle volontairement très permissive :
 * insensible à la casse, aux accents, à la ponctuation (`King's_Idol` ≈ `kings idol`),
 * à l'ordre des mots, aux mots incomplets et aux petites fautes de frappe.
 *
 * Exemples qui trouvent « Big Silver Shield » : `shield`, `silver big`, `shiled`, `bss`, `bigsilv`.
 */

/** Plus le score est haut, meilleure est la correspondance. */
const SCORES = {
  exact: 100,
  substring: 80,
  allWordsContained: 60,
  allWordsApproximate: 40,
  initials: 30,
  subsequence: 20,
} as const;

/** Trie les entrées qui correspondent à la requête, de la plus pertinente à la moins pertinente. */
export function fuzzySearch<T>(entries: readonly T[], query: string, textOf: (entry: T) => string): T[] {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) {
    return [...entries];
  }

  return entries
    .map((entry) => ({ entry, score: matchScore(normalize(textOf(entry)), normalizedQuery) }))
    .filter((result): result is { entry: T; score: number } => result.score !== undefined)
    .sort((a, b) => b.score - a.score)
    .map((result) => result.entry);
}

function matchScore(text: string, query: string): number | undefined {
  if (text === query) return SCORES.exact;
  if (text.includes(query)) return SCORES.substring;

  const textWords = text.split(" ");
  const queryWords = query.split(" ");
  if (queryWords.every((word) => text.includes(word))) return SCORES.allWordsContained;
  if (queryWords.every((word) => textWords.some((textWord) => isApproximately(textWord, word)))) {
    return SCORES.allWordsApproximate;
  }

  const compactQuery = query.replaceAll(" ", "");
  const initials = textWords.map((word) => word[0]).join("");
  if (initials.startsWith(compactQuery)) return SCORES.initials;
  if (isSubsequence(compactQuery, text.replaceAll(" ", ""))) return SCORES.subsequence;

  return undefined;
}

/** Minuscules, sans accents, sans ponctuation, espaces uniques. */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Le mot de la requête est un début de mot, ou le mot avec une faute de frappe tolérée. */
function isApproximately(textWord: string, queryWord: string): boolean {
  if (textWord.startsWith(queryWord)) return true;
  const allowedTypos = queryWord.length >= 8 ? 2 : queryWord.length >= 4 ? 1 : 0;
  return allowedTypos > 0 && levenshtein(textWord, queryWord) <= allowedTypos;
}

/** Toutes les lettres de `needle` apparaissent dans `haystack`, dans le même ordre. */
function isSubsequence(needle: string, haystack: string): boolean {
  let position = 0;
  for (const char of haystack) {
    if (char === needle[position]) position++;
    if (position === needle.length) return true;
  }
  return false;
}

/** Nombre minimal d'insertions, suppressions ou substitutions pour passer de `a` à `b`. */
function levenshtein(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const substitution = (previous[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1);
      current[j] = Math.min((previous[j] ?? 0) + 1, (current[j - 1] ?? 0) + 1, substitution);
    }
    previous = current;
  }
  return previous[b.length] ?? 0;
}

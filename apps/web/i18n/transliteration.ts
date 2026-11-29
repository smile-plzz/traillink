/**
 * TrailLink Deterministic Bilingual & Transliteration Search Utility (T-207)
 * Implements `apps/web/i18n/localisation-spec.md` §5 (`FR-LANG-05`, `FR-GEO-03`, `FR-GEO-10`).
 */

export interface SearchableDestination {
  destination_id: string;
  slug: string;
  name_en: string;
  name_bn: string;
  upazila_slug?: string;
  aliases?: Array<{
    value: string;
    weight?: number;
  }>;
}

export interface SearchMatchResult<T extends SearchableDestination> {
  item: T;
  score: number;
  matchedAlias?: string;
}

const GENERIC_GEO_SUFFIXES = new Set([
  'para',
  'pahar',
  'peak',
  'lake',
  'waterfall',
  'jhorna',
  'jharna',
  'khum',
  'bazar',
  'hill',
  'jhiri',
  'chhara',
  'chora',
]);

const BANGLA_CHAR_MAP: Record<string, string> = {
  // Independent vowels
  অ: 'o',
  আ: 'a',
  ই: 'i',
  ঈ: 'i',
  উ: 'u',
  ঊ: 'u',
  ঋ: 'ri',
  এ: 'e',
  ঐ: 'oi',
  ও: 'o',
  ঔ: 'ou',
  // Dependent vowel signs (matras)
  'া': 'a',
  'ি': 'i',
  'ী': 'i',
  'ু': 'u',
  'ূ': 'u',
  'ৃ': 'ri',
  'ে': 'e',
  'ৈ': 'oi',
  'ো': 'o',
  'ৌ': 'ou',
  // Consonants
  ক: 'k',
  খ: 'kh',
  গ: 'g',
  ঘ: 'gh',
  ঙ: 'ng',
  চ: 'c',
  ছ: 'ch',
  জ: 'j',
  ঝ: 'jh',
  ঞ: 'n',
  ট: 't',
  ঠ: 'th',
  ড: 'd',
  ঢ: 'dh',
  ণ: 'n',
  ত: 't',
  থ: 'th',
  দ: 'd',
  ধ: 'dh',
  ন: 'n',
  প: 'p',
  ফ: 'f',
  ব: 'b',
  ভ: 'bh',
  ম: 'm',
  য: 'j',
  র: 'r',
  ল: 'l',
  শ: 's',
  ষ: 's',
  স: 's',
  হ: 'h',
  ড়: 'r',
  ঢ়: 'r',
  য়: 'y',
  ৎ: 't',
  // Signs
  'ং': 'ng',
  'ঃ': 'h',
  'ঁ': '',
  '্': '',
};

/**
 * Normalizes Bangla/English/Banglish text into deterministic lowercase NFC space-collapsed form.
 */
export function normalizeSearchText(raw: string): string {
  const nfc = raw
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    // Normalize composite Bangla nukta variants
    .replace(/\u09AF\u09BC/g, '\u09DF')
    .replace(/\u09A1\u09BC/g, '\u09DC')
    .replace(/\u09A2\u09BC/g, '\u09DD')
    .replace(/\u09CE/g, '\u09A4')
    .replace(/\u0981/g, '')
    .replace(/[\u0982\u0999]/g, 'ং');

  return nfc
    .toLowerCase()
    .replace(/[-_/'"().,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function compactSearchText(normalized: string): string {
  return normalized.replace(/\s+/g, '');
}

function transliterateBanglaToLatin(normalized: string): string {
  let out = '';
  for (const ch of normalized) {
    if (ch in BANGLA_CHAR_MAP) {
      out += BANGLA_CHAR_MAP[ch] ?? '';
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Generates script-independent phonetic keys (`phoneticFull` and vowel-stripped `phoneticConsonant`).
 */
export function toPhoneticSkeleton(raw: string): {
  normalized: string;
  compact: string;
  phoneticFull: string;
  phoneticConsonant: string;
} {
  const normalized = normalizeSearchText(raw);
  const compact = compactSearchText(normalized);
  const latinized = transliterateBanglaToLatin(normalized);

  const canonical = latinized
    .replace(/ph/g, 'f')
    .replace(/chh|ch/g, 'c')
    .replace(/sh/g, 's')
    .replace(/kh/g, 'k')
    .replace(/gh/g, 'g')
    .replace(/jh/g, 'j')
    .replace(/th/g, 't')
    .replace(/dh/g, 'd')
    .replace(/bh/g, 'b')
    .replace(/rh/g, 'r')
    .replace(/ngh/g, 'ng')
    .replace(/oo/g, 'u')
    .replace(/ee/g, 'i')
    .replace(/aa/g, 'a')
    .replace(/ou|ow|ew|eo|oa/g, 'o')
    .replace(/z/g, 'j')
    .replace(/v/g, 'b')
    .replace(/q/g, 'k')
    .replace(/w/g, 'b')
    .replace(/c(?=[aou\s]|$)/g, 'k')
    .replace(/([a-z])\1+/g, '$1');

  const phoneticFull = canonical.replace(/[ei]/g, 'i').replace(/[ou]/g, 'u').replace(/\s+/g, '');

  const words = canonical.split(/\s+/).filter(Boolean);
  const consonantWords = words.map((word) => {
    const first = word.charAt(0);
    const rest = word.slice(1).replace(/[aeiou]/g, '');
    return first + rest;
  });
  const phoneticConsonant = consonantWords.join('').replace(/([a-z])\1+/g, '$1');

  return {
    normalized,
    compact,
    phoneticFull,
    phoneticConsonant,
  };
}

function stripGenericSuffix(text: string): string {
  const tokens = text.split(/\s+/).filter((t) => t && !GENERIC_GEO_SUFFIXES.has(t));
  return tokens.join(' ');
}

function damerauLevenshtein(a: string, b: string): number {
  const la = a.length;
  const lb = b.length;
  if (la === 0) return lb;
  if (lb === 0) return la;

  const dp: number[][] = Array.from({ length: la + 1 }, () => Array<number>(lb + 1).fill(0));
  for (let i = 0; i <= la; i++) {
    const row = dp[i];
    if (row) row[0] = i;
  }
  for (let j = 0; j <= lb; j++) {
    const firstRow = dp[0];
    if (firstRow) firstRow[j] = j;
  }

  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const curRow = dp[i];
      const prevRow = dp[i - 1];
      const prevPrevRow = dp[i - 2];
      if (!curRow || !prevRow) continue;

      let best = Math.min(
        (prevRow[j] ?? Infinity) + 1,
        (curRow[j - 1] ?? Infinity) + 1,
        (prevRow[j - 1] ?? Infinity) + cost,
      );

      if (i > 1 && j > 1 && prevPrevRow && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, (prevPrevRow[j - 2] ?? Infinity) + cost);
      }
      curRow[j] = best;
    }
  }
  return dp[la]?.[lb] ?? Infinity;
}

/**
 * Scores and ranks canonical destinations against a Bangla/English/Banglish search query.
 */
export function searchDestinations<T extends SearchableDestination>(
  destinations: readonly T[],
  rawQuery: string,
): Array<SearchMatchResult<T>> {
  const querySkel = toPhoneticSkeleton(rawQuery);
  if (!querySkel.normalized) {
    return destinations.map((item) => ({ item, score: 1 }));
  }

  const strippedQuery = stripGenericSuffix(querySkel.normalized);
  const strippedQuerySkel = strippedQuery ? toPhoneticSkeleton(strippedQuery) : querySkel;

  const results: Array<SearchMatchResult<T>> = [];

  for (const item of destinations) {
    const enSkel = toPhoneticSkeleton(item.name_en);
    const bnSkel = toPhoneticSkeleton(item.name_bn);
    const slugNorm = normalizeSearchText(item.slug);
    const slugCompact = compactSearchText(slugNorm);

    let bestScore = 0;
    let matchedAlias: string | undefined;

    // Tier 1: Exact canonical match
    if (
      querySkel.normalized === enSkel.normalized ||
      querySkel.normalized === bnSkel.normalized ||
      querySkel.normalized === slugNorm ||
      querySkel.compact === enSkel.compact ||
      querySkel.compact === bnSkel.compact ||
      querySkel.compact === slugCompact
    ) {
      bestScore = 100;
    }

    // Tier 2: Prefix or registered alias match
    if (
      bestScore < 90 &&
      (enSkel.normalized.startsWith(querySkel.normalized) ||
        bnSkel.normalized.startsWith(querySkel.normalized) ||
        enSkel.compact.startsWith(querySkel.compact) ||
        bnSkel.compact.startsWith(querySkel.compact) ||
        enSkel.normalized.includes(querySkel.normalized) ||
        bnSkel.normalized.includes(querySkel.normalized))
    ) {
      bestScore = 90;
    }

    for (const alias of item.aliases ?? []) {
      const aSkel = toPhoneticSkeleton(alias.value);
      const weight = alias.weight ?? 0.9;
      if (aSkel.normalized === querySkel.normalized || aSkel.compact === querySkel.compact) {
        const aliasScore = Math.round(weight * 95);
        if (aliasScore > bestScore) {
          bestScore = aliasScore;
          matchedAlias = alias.value;
        }
      } else if (
        aSkel.normalized.includes(querySkel.normalized) ||
        aSkel.compact.includes(querySkel.compact)
      ) {
        const aliasScore = Math.round(weight * 85);
        if (aliasScore > bestScore) {
          bestScore = aliasScore;
          matchedAlias = alias.value;
        }
      } else if (
        aSkel.phoneticConsonant === querySkel.phoneticConsonant &&
        querySkel.phoneticConsonant.length >= 3
      ) {
        const aliasScore = Math.round(weight * 84);
        if (aliasScore > bestScore) {
          bestScore = aliasScore;
          matchedAlias = alias.value;
        }
      }
    }

    // Tier 3: Script-independent phonetic skeleton match on canonical names
    if (bestScore < 80 && querySkel.phoneticConsonant.length >= 3) {
      const enStripped = toPhoneticSkeleton(
        stripGenericSuffix(enSkel.normalized) || enSkel.normalized,
      );
      if (
        enSkel.phoneticConsonant === querySkel.phoneticConsonant ||
        bnSkel.phoneticConsonant === querySkel.phoneticConsonant ||
        enStripped.phoneticConsonant === strippedQuerySkel.phoneticConsonant
      ) {
        bestScore = 80;
      }
    }

    // Tier 4: Bounded Damerau-Levenshtein fallback for minor spelling typos
    if (bestScore < 60 && strippedQuerySkel.phoneticConsonant.length >= 4) {
      const enStripped = toPhoneticSkeleton(
        stripGenericSuffix(enSkel.normalized) || enSkel.normalized,
      );
      const target = enStripped.phoneticConsonant;
      const dist = damerauLevenshtein(strippedQuerySkel.phoneticConsonant, target);
      const maxAllowed = target.length >= 8 ? 2 : 1;
      if (dist <= maxAllowed) {
        bestScore = 72 - dist * 6;
      }
    }

    if (bestScore > 0) {
      results.push({ item, score: bestScore, matchedAlias });
    }
  }

  return results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.item.name_en.localeCompare(b.item.name_en);
  });
}

import { z } from 'zod';

/**
 * Short typed answers ("isian singkat"), graded without any LLM: the typed text
 * and every accepted answer go through the same deterministic normalisation and
 * are then compared exactly.
 *
 * Four modes:
 * - number : Indonesian number formats (4.608 / 0,625 / 5/12 / 1 1/2), compared
 *            as exact fractions, never as floats. An optional unit is shown next
 *            to the input box and may also be typed.
 * - time   : a clock time (3.30 / 03:30 / pukul 3.30 WIB); `clock12` also takes
 *            15.30 for 3.30, for questions that do not say morning or afternoon.
 * - text   : one answer from a list of accepted spellings.
 * - set    : several answers in any order ("Asia dan Australia"), each with its
 *            own accepted spellings; scored like pgk_multi.
 *
 * There is deliberately no edit-distance matching: short names one letter apart
 * often mean different things (Al-Qadir / Al-Qahhar, Rahmat / Rahman). For
 * transliterated Arabic names a text or set item can opt into `translit`, a
 * fixed folding of spelling variants (Al-Ikhlas = Al-iklas = Al Ikhlas).
 *
 * Pure and client-safe: no server-only imports. Nothing here throws on any
 * input; an unreadable answer is simply not a match.
 */

export const ISIAN_MAX_LENGTH = 100;

const variants = z.array(z.string().min(1).max(ISIAN_MAX_LENGTH)).min(1).max(30);

/** The answer key of an isian item, as stored and frozen in the snapshot. */
export const isianSpecSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('number'),
    value: z.string().min(1).max(40),
    /** Only a fraction in lowest terms (or a whole number) counts. */
    simplest: z.boolean().optional(),
  }),
  z.object({
    mode: z.literal('time'),
    value: z.string().regex(/^\d{1,2}[.:]\d{2}$/),
    clock12: z.boolean().optional(),
  }),
  z.object({
    mode: z.literal('text'),
    accepted: variants,
    translit: z.boolean().optional(),
    /** Words that may be typed or left out, e.g. "majas" in "majas personifikasi". */
    optionalWords: z.array(z.string().min(1).max(40)).max(20).optional(),
    /** Near misses that must never match, even after translit folding. */
    reject: z.array(z.string().min(1).max(ISIAN_MAX_LENGTH)).max(30).optional(),
  }),
  z.object({
    mode: z.literal('set'),
    items: z.array(variants).min(2).max(20),
    /**
     * How many items the student must name, for "sebutkan 3 macam …" from a
     * longer list. Without it, every item is needed.
     */
    need: z.number().int().min(1).optional(),
    translit: z.boolean().optional(),
    optionalWords: z.array(z.string().min(1).max(40)).max(20).optional(),
  }),
]);
export type IsianSpec = z.infer<typeof isianSpecSchema>;

/**
 * Which keypad and hint the answer box offers. A phone's number keypad has no
 * slash or space, so a fraction answer gets the full keyboard.
 */
export const ISIAN_INPUTS = ['decimal', 'time', 'text'] as const;
export type IsianInput = (typeof ISIAN_INPUTS)[number];

export function isianInputFor(spec: IsianSpec): IsianInput {
  if (spec.mode === 'time') return 'time';
  if (spec.mode === 'number' && !spec.simplest && !spec.value.includes('/')) return 'decimal';
  return 'text';
}

/* ------------------------------------------------------------------ text */

const HONORIFICS = new Set(['pak', 'bapak', 'bu', 'ibu', 'kak', 'si', 'sang', 'mbak', 'mas']);

/**
 * Lowercase, Unicode-normalised text with punctuation removed and spaces
 * collapsed. Latin diacritics are dropped (é = e), Arabic is folded to one
 * spelling (harakat and tatweel removed, أ إ آ ٱ → ا, ى → ي, ة → ه, ؤ → و,
 * ئ → ي), and Arabic-Indic digits become 0-9.
 */
export function normText(input: string): string {
  return foldArabic(String(input).normalize('NFKC'))
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[\p{P}\p{S}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function foldArabic(text: string): string {
  return text
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/** Drop a leading honorific ("Pak Rahmat" → "rahmat") unless nothing would remain. */
function dropHonorific(text: string): string {
  const words = text.split(' ');
  return words.length > 1 && HONORIFICS.has(words[0]) ? words.slice(1).join(' ') : text;
}

function dropWords(text: string, optional: readonly string[]): string {
  if (optional.length === 0) return text;
  const skip = new Set(optional.map(normText));
  const kept = text.split(' ').filter((w) => !skip.has(w));
  return kept.length ? kept.join(' ') : text;
}

/**
 * Transliteration folding for Arabic-derived names, applied to both sides:
 * the article goes (al-, el-, ash-/as-/ar-/an-/… and the glued doubled form
 * "assamad"), then hyphens, spaces and apostrophes, then digraphs fold
 * (sy/sh → s, kh → k, dz/dh → z, ts/th → t, gh → g, q → k), a final -iy/-uw
 * and a final h after a vowel drop, and doubled letters collapse.
 */
export function foldTranslit(input: string): string {
  let s = normText(input).replace(/-/g, ' ');
  s = s
    .replace(/^(al|el)\s+/, '')
    .replace(/^a(sy|sh|dz|dh|ts|th|[dnrstz])\s+/, '')
    .replace(/\s+/g, '');
  s = s.replace(/^a([dnrstz])\1/, '$1').replace(/^(al|el)(?=[a-z]{3,})/, '');
  s = s
    .replace(/sy|sh/g, 's')
    .replace(/kh/g, 'k')
    .replace(/dz|dh/g, 'z')
    .replace(/ts|th/g, 't')
    .replace(/gh/g, 'g')
    .replace(/q/g, 'k')
    .replace(/iy$/, 'i')
    .replace(/uw$/, 'u')
    .replace(/([aiueo])h$/, '$1')
    .replace(/(.)\1+/g, '$1');
  return s;
}

type TextRules = { translit?: boolean; optionalWords?: readonly string[] };

/** The comparison form of one answer under an item's rules. */
export function textForm(input: string, rules: TextRules = {}): string {
  const plain = dropWords(dropHonorific(normText(input)), rules.optionalWords ?? []);
  return rules.translit ? foldTranslit(plain) : plain;
}

/** Split a typed list on commas, "dan", "serta", "&", ";" and "/". */
export function splitList(input: string): string[] {
  return String(input)
    .normalize('NFKC')
    .split(/[,;&/]|\s(?:dan|serta|and)\s/i)
    .map((part) => part.trim())
    .filter(Boolean);
}

/* --------------------------------------------------------------- numbers */

/** An exact rational number; the denominator is always positive. */
export type Rational = { n: bigint; d: bigint };

function gcd(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a;
}

function rational(n: bigint, d: bigint): Rational | null {
  if (d === 0n) return null;
  if (d < 0n) [n, d] = [-n, -d];
  return { n, d };
}

function sameValue(a: Rational, b: Rational): boolean {
  return a.n * b.d === b.n * a.d;
}

function decimalToRational(text: string): Rational | null {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if (!m) return null;
  const frac = m[3] ?? '';
  const n = BigInt(m[2] + frac) * (m[1] ? -1n : 1n);
  return rational(n, 10n ** BigInt(frac.length));
}

/**
 * A single Indonesian-style number, without any fraction slash. The comma is
 * the decimal mark. A dot is a thousands separator only in a well-formed group
 * pattern that does not start with 0 (4.608, 1.250.000); otherwise a single dot
 * is read as a decimal point (1.5, 0.625), since children type both. Digit
 * groups separated by spaces (4 608) are joined.
 */
export function parseDecimal(raw: string): Rational | null {
  let s = raw.replace(/−/g, '-').trim();
  if (/^-?\d{1,3}( \d{3})+(,\d+)?$/.test(s)) s = s.replace(/ /g, '');
  if (!/^-?[\d.,]+$/.test(s) || !/\d/.test(s)) return null;

  const dots = (s.match(/\./g) ?? []).length;
  const commas = (s.match(/,/g) ?? []).length;
  if (commas > 1) return null;

  if (dots > 0 && commas === 1) {
    if (!/^-?[1-9]\d{0,2}(\.\d{3})+,\d+$/.test(s)) return null;
    return decimalToRational(s.replace(/\./g, '').replace(',', '.'));
  }
  if (commas === 1) return decimalToRational(s.replace(',', '.'));
  if (dots === 0) return decimalToRational(s);
  if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) return decimalToRational(s.replace(/\./g, ''));
  if (dots === 1) return decimalToRational(s);
  return null;
}

export type ParsedNumber = { value: Rational; written: 'integer' | 'decimal' | 'fraction' };

/** Strip a unit the student may have typed: the item's own unit, case and spaces ignored. */
function stripUnit(text: string, unit: string | undefined): string {
  if (!unit) return text;
  const u = unit.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  if (!u) return text;
  const compact = text.replace(/\s+$/, '');
  const lower = compact.toLowerCase();
  // Compare without spaces between the number and the unit ("625ml", "625 mL").
  for (const candidate of [u, u.replace(/\^/g, '')]) {
    if (lower.endsWith(candidate)) return compact.slice(0, compact.length - candidate.length).trim();
  }
  return text;
}

/**
 * Parse a typed number: an integer, a decimal, a fraction "a/b", or a mixed
 * number "1 1/2". The item's unit may be typed after it. Null when it is not a
 * number at all.
 */
export function parseNumber(input: string, unit?: string): ParsedNumber | null {
  let s = foldArabic(String(input).normalize('NFKC'))
    .replace(/[  ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  s = stripUnit(s, unit ?? undefined).replace(/\.$/, '').trim();
  if (!s || s.length > 40) return null;

  const mixed = /^(-?)(\d+) (\d+)\s*\/\s*(\d+)$/.exec(s);
  if (mixed) {
    const whole = BigInt(mixed[2]);
    const num = BigInt(mixed[3]);
    const den = BigInt(mixed[4]);
    const value = rational((whole * den + num) * (mixed[1] ? -1n : 1n), den);
    return value ? { value, written: 'fraction' } : null;
  }
  const frac = /^(-?\d+)\s*\/\s*(\d+)$/.exec(s);
  if (frac) {
    const value = rational(BigInt(frac[1]), BigInt(frac[2]));
    return value ? { value, written: 'fraction' } : null;
  }
  const value = parseDecimal(s);
  if (!value) return null;
  return { value, written: value.d === 1n ? 'integer' : 'decimal' };
}

/** Whether a typed number is written as an integer or a fraction in lowest terms. */
function inSimplestForm(input: string, unit?: string): boolean {
  const parsed = parseNumber(input, unit);
  if (!parsed) return false;
  if (parsed.written === 'integer') return true;
  if (parsed.written !== 'fraction') return false;
  const s = stripUnit(String(input).normalize('NFKC').trim(), unit);
  const m = /(\d+)\s*\/\s*(\d+)\s*$/.exec(s);
  if (!m) return false;
  const num = BigInt(m[1]);
  const den = BigInt(m[2]);
  const mixedWhole = /^-?\d+ \d+\s*\//.test(s);
  // A mixed number's fractional part must also be proper (1 3/2 is not simplest).
  if (mixedWhole && num >= den) return false;
  return den > 1n && gcd(num, den) === 1n;
}

/* ------------------------------------------------------------------ time */

/** Minutes after midnight, or null. Accepts "3.30", "03:30", "3,30", "pukul 3.30 WIB", "15". */
export function parseTime(input: string): number | null {
  const s = normText(String(input).replace(/[.:,]/g, ' : '))
    .replace(/^(pukul|pkl|jam)\s+/, '')
    .replace(/\s+(wib|wita|wit)$/, '')
    .trim();
  const m = /^(\d{1,2})(?: (\d{2}))?$/.exec(s);
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] === undefined ? 0 : Number(m[2]);
  if (h > 24 || min > 59 || (h === 24 && min > 0)) return null;
  return (h % 24) * 60 + min;
}

/* --------------------------------------------------------------- grading */

export type IsianResult = { points: number; isCorrect: boolean };

const WRONG: IsianResult = { points: 0, isCorrect: false };

/**
 * Grade one typed answer. `points` is the partial-credit value for set mode;
 * the caller decides whether partial credit applies. Never throws.
 */
export function gradeIsian(spec: IsianSpec, typed: string, unit?: string): IsianResult {
  try {
    const text = String(typed ?? '').slice(0, ISIAN_MAX_LENGTH);
    if (!text.trim()) return WRONG;

    switch (spec.mode) {
      case 'number': {
        const key = parseNumber(spec.value);
        const got = parseNumber(text, unit);
        if (!key || !got || !sameValue(key.value, got.value)) return WRONG;
        if (spec.simplest && !inSimplestForm(text, unit)) return WRONG;
        return { points: 1, isCorrect: true };
      }
      case 'time': {
        const key = parseTime(spec.value);
        const got = parseTime(text);
        if (key === null || got === null) return WRONG;
        const same = spec.clock12 ? key % 720 === got % 720 : key === got;
        return same ? { points: 1, isCorrect: true } : WRONG;
      }
      case 'text': {
        const plainGot = textForm(text, { optionalWords: spec.optionalWords });
        if ((spec.reject ?? []).some((r) => textForm(r, { optionalWords: spec.optionalWords }) === plainGot)) {
          return WRONG;
        }
        const got = textForm(text, spec);
        if (!got) return WRONG;
        return spec.accepted.some((a) => textForm(a, spec) === got) ? { points: 1, isCorrect: true } : WRONG;
      }
      case 'set': {
        const keys = spec.items.map((alts) => new Set(alts.map((a) => textForm(a, spec))));
        const used = new Set<number>();
        let hit = 0;
        let miss = 0;
        const parts = new Set(splitList(text).map((p) => textForm(p, spec)).filter(Boolean));
        for (const part of parts) {
          const at = keys.findIndex((k, i) => !used.has(i) && k.has(part));
          if (at >= 0) {
            used.add(at);
            hit += 1;
          } else {
            miss += 1;
          }
        }
        const need = Math.min(spec.need ?? keys.length, keys.length);
        // Naming more right items than needed is fine; each wrong one cancels a right one.
        const points = Math.min(1, Math.max(0, (Math.min(hit, need) - miss) / need));
        return { points, isCorrect: hit >= need && miss === 0 };
      }
    }
  } catch {
    return WRONG;
  }
}

/* --------------------------------------------------------------- display */

/** The key as shown on the review pages, e.g. "625 mL" or "pembiasan / refraksi". */
export function isianKeyText(spec: IsianSpec, unit?: string): string {
  switch (spec.mode) {
    case 'number':
      return unit ? `${spec.value} ${unit}` : spec.value;
    case 'time':
      return spec.value.replace(':', '.');
    case 'text':
      return spec.accepted.join(' / ');
    case 'set': {
      const all = spec.items.map((alts) => alts[0]).join(', ');
      return spec.need && spec.need < spec.items.length ? `${spec.need} dari: ${all}` : all;
    }
  }
}

/* ------------------------------------------------------------ validation */

/** Problems with an isian key that the bank validator should refuse. */
export function isianSpecIssues(spec: IsianSpec, unit?: string): string[] {
  const issues: string[] = [];
  if (spec.mode === 'number') {
    const key = parseNumber(spec.value);
    if (!key) issues.push(`number answer "${spec.value}" cannot be read as a number`);
    else if (spec.simplest && !inSimplestForm(spec.value)) {
      issues.push(`number answer "${spec.value}" is marked simplest but is not in lowest terms`);
    }
    if (unit && key && !gradeIsian(spec, `${spec.value} ${unit}`, unit).isCorrect) {
      issues.push(`the key typed with its unit ("${spec.value} ${unit}") would not match`);
    }
  }
  if (spec.mode === 'time' && parseTime(spec.value) === null) {
    issues.push(`time answer "${spec.value}" is not a valid clock time`);
  }
  if (spec.mode === 'text') {
    for (const a of spec.accepted) {
      if (!textForm(a, spec)) issues.push(`accepted answer "${a}" is empty after normalisation`);
    }
    for (const r of spec.reject ?? []) {
      if (spec.accepted.some((a) => textForm(a, { optionalWords: spec.optionalWords }) === textForm(r, { optionalWords: spec.optionalWords }))) {
        issues.push(`"${r}" is both accepted and rejected`);
      }
    }
  }
  if (spec.mode === 'set') {
    if (spec.need !== undefined && spec.need > spec.items.length) {
      issues.push(`need (${spec.need}) is more than the ${spec.items.length} items listed`);
    }
    const forms = spec.items.map((alts) => new Set(alts.map((a) => textForm(a, spec))));
    for (let i = 0; i < forms.length; i++) {
      for (let j = i + 1; j < forms.length; j++) {
        if ([...forms[i]].some((f) => forms[j].has(f))) {
          issues.push(`set items ${i + 1} and ${j + 1} share an accepted answer`);
        }
      }
      for (const alt of spec.items[i]) {
        if (splitList(alt).length > 1) issues.push(`set answer "${alt}" contains a list separator`);
      }
    }
  }
  return issues;
}

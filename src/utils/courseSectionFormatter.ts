import type { OcrLineRedMode } from '../types/sheet';

export type NotebookLineKind = 'roman' | 'arabic' | 'lot' | 'body';

export interface ParsedNotebookLine {
  kind: NotebookLineKind;
  marker?: string;
  title?: string;
  raw: string;
}

export type StructuredPartKind =
  | 'section'
  | 'intro'
  | 'roman'
  | 'upper_alpha'
  | 'arabic'
  | 'lower_alpha'
  | 'mixed_sub'
  | 'application'
  | 'example'
  | 'remark'
  | 'reminder'
  | 'dash_item'
  | 'underscore_term'
  | 'quoted_term'
  | 'custom_red';

export interface StructuredCoursePart {
  id: string;
  kind: StructuredPartKind;
  marker: string;
  title: string;
  redSegment: string;
  restSegment: string;
  raw: string;
  lineIndex: number;
  endLineIndex: number;
  /** Enclosing course hierarchy breadcrumb (e.g. ["Section 1 : ...", "IV) ...", "A) ..."]) */
  parentPath: string[];
  /** Human-readable label of where this item sits (for Applications, Exemples, Remarques, Rappels, _Notions, « ») */
  parentContext: string;
  /** Immediate following body lines extracted as a preview snippet */
  bodyLines: string[];
  /** Complete text of this part from the marker line down to the last line of this same part */
  sectionScopeLines: string[];
}

export interface ExtractedOcrNotation {
  id: string;
  kind: 'underscore' | 'quote';
  term: string;
  fullLine: string;
  lineIndex: number;
  parentPath: string[];
  parentContext: string;
}

const LOT_MARKER_REGEX =
  /^(?:---\s*)?(?:\[?LOT\b[^\n]*|Page\s+\d+(?:\s*[/sur]+\s*\d+)?|Suite(?:\s+du\s+(?:cours|chapitre|lot))?(?:\s*[:\-–—].*)?)(?:\s*---)?\s*$/i;

const SECTION_LINE_REGEX =
  /^(?:[-•*]\s*)?(Section|Chapitre|Partie|Sous-section|Th[èe]me|Axe|Module|Unit[ée]|Le[çc]on)\s+(\d+|[IVXLCDM]+)\s*(?:([)./:\-–—])\s*(.*)|\s+(.*))?$/i;

const INTRO_LINE_REGEX =
  /^(?:[-•*]\s*)?(Introduction(?:\s+g[ée]n[ée]rale|\s+du\s+chapitre)?|Intro)\s*(?:([)./:\-–—])\s*(.*))?$/i;

const MIXED_ALPHANUM_REGEX =
  /^(?:[-•*]\s*)?\(?\s*((?:X{0,3}(?:IX|IV|V?I{1,3}))[-._/](?:[A-Za-z]{1,2}|\d{1,2})(?:[-._/](?:[A-Za-z]{1,2}|\d{1,2}))?|(?:[A-Za-z]{1,2}|\d{1,2})[-._/](?:IX|IV|V?I{1,3})(?:[-._/](?:[A-Za-z]{1,2}|\d{1,2}))?|[A-Za-z]{1,2}[-._/]\d{1,2}[A-Za-z]?(?:[-._/](?:[A-Za-z]{1,2}|\d{1,2}))?|\d{1,2}[-._/][A-Za-z]{1,2}(?:[-._/](?:[A-Za-z]{1,2}|\d{1,2}))?)\s*(?:([\-–—]\s*[)./:]|[)./]\s*[\-–—:]?|[)./:\-–—])\s*(.+)|(?:\s+([A-Za-zÀ-ÖØ-öø-ÿ«"'(_].+)))$/;

const ORDINAL_MIXED_REGEX =
  /^\d{1,2}[-._/](?:er|re|nd|nde|de|rd|st|th)$/i;

const STRICT_ROMAN_REGEX =
  /^(?:[-•*]\s*)?\(?\s*(X{0,3}(?:IX|IV|V?I{0,3}))\s*([\-–—]\s*[)./:]|[)./]\s*[\-–—:]?|[)./:\-–—])(?!\d)\s*(.*)$/;

const UPPER_ALPHA_REGEX =
  /^(?:[-•*]\s*)?\(?\s*([A-Z])\s*([\-–—]\s*[)./:]|[)./]\s*[\-–—:]?|[)./:\-–—])\s*(.*)$/;

const ARABIC_NUM_REGEX =
  /^(?:[-•*]\s*)?\(?\s*(\d{1,2}(?:[-._]\d{1,2}){0,2})°?\s*([\-–—]\s*[)./:]|[)./]\s*[\-–—:]?|[)./:\-–—])(?!\d)\s*(.*)$/;

const LOWER_ALPHA_REGEX =
  /^(?:[-•*]\s*)?\(?\s*([a-z])\s*([\-–—]\s*[)./:]|[)./]\s*[\-–—:]?|[)./:\-–—])\s*(.*)$/;

const UNDERSCORE_LINE_REGEX =
  /^(?:[-•*]\s*)?_{1,2}\s*([A-Za-zÀ-ÖØ-öø-ÿ0-9«"'’(].*)$/;

const QUOTED_LINE_REGEX =
  /^(?:[-•*]\s*)?(?:«\s*([^»\n]{2,})\s*»|"([^"\n]{2,})"|“([^”\n]{2,})”)\s*(?:([:–—=-])\s*(.*))?$/;

const DASH_LINE_REGEX =
  /^[-–—•▪◦‣]\s+([A-Za-zÀ-ÖØ-öø-ÿ0-9«"'(_].+)$/;

const INLINE_UNDERSCORE_WRAPPED_REGEX =
  /(?:^|[\s(,;:])_([^_\n]{2,65}?)_(?=$|[\s.,;:!?()\]])/g;

const INLINE_UNDERSCORE_PREFIX_REGEX =
  /(?:^|[\s(,;:])_+\s*([A-Za-zÀ-ÖØ-öø-ÿ'’][A-Za-zÀ-ÖØ-öø-ÿ0-9'’-]{1,38}(?:\s+(?!_)(?!(?:et|ou)\s+_)[A-Za-zÀ-ÖØ-öø-ÿ0-9'’-]{1,28}){0,3})(?=$|[\s.,;:!?()\]_])/g;

const INLINE_GUILLEMETS_REGEX = /«\s*([^»\n]{2,180}?)\s*»/g;
const INLINE_DOUBLE_QUOTE_REGEX = /"([^"\n]{2,180}?)"/g;
const INLINE_CURLY_QUOTE_REGEX = /“([^”\n]{2,180}?)”/g;

function formatMarker(token: string, sep?: string): string {
  const cleanSep = sep ? sep.replace(/[–—]/, '-') : '';
  return `${token}${cleanSep}`;
}

function capitalizeWord(word: string): string {
  if (!word) return word;
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * Strips Markdown decorations (###, **...**, > ) that Gemini OCR sometimes adds around
 * headings or markers, WITHOUT removing single leading underscores (_Concept).
 */
function cleanOcrFormattingForMarkers(line: string): string {
  let s = line.replace(/[\u200B\uFEFF]/g, '').trim();
  if (!s || LOT_MARKER_REGEX.test(s)) return s;

  // Strip Markdown blockquote or heading prefix (#, ##, ###, >)
  s = s.replace(/^(?:>\s*|#{1,6}\s+)/, '').trim();

  // Strip bullet + outer bold (**...**) e.g. "**2) Les cycles économiques**" or "- **Remarque :** ..."
  const bulletMatch = s.match(/^([-•*]\s+)(.+)$/);
  const bulletPrefix = bulletMatch ? bulletMatch[1] : '';
  let rest = bulletMatch ? bulletMatch[2].trim() : s;

  // Unwrap outer **...** or *...* if wrapping the whole line or just the marker prefix
  if (/^\*\*[^*].*\*\*$/.test(rest)) {
    rest = rest.slice(2, -2).trim();
  } else if (/^\*[^*\s].*[^*\s]\*$/.test(rest)) {
    rest = rest.slice(1, -1).trim();
  }
  // Unwrap inline bold just around a leading marker e.g. "**2)** Les cycles" or "**Remarque :** texte"
  rest = rest.replace(/^\*\*([^*]{1,45})\*\*\s*/, '$1 ').trim();

  return `${bulletPrefix}${rest}`.trim();
}

function splitStrictlyBeforeColon(str: string): { red: string; rest: string } {
  const colonIdx = str.indexOf(':');
  if (colonIdx === -1) {
    return { red: str, rest: '' };
  }
  const before = str.slice(0, colonIdx);
  const trailingWsMatch = before.match(/^(.*?\S)(\s*)$/);
  if (!trailingWsMatch) {
    return { red: '', rest: str };
  }
  return {
    red: trailingWsMatch[1],
    rest: `${trailingWsMatch[2]}${str.slice(colonIdx)}`,
  };
}

function splitHeadingOnTrailingColon(
  fullCleaned: string,
  prefixEndColonIdx: number
): { red: string; rest: string } {
  // Look for a ':' that terminates the heading+title (ignoring any ':' right after "Section 1 :" or "I) :")
  const searchFrom = prefixEndColonIdx >= 0 ? prefixEndColonIdx + 1 : 0;
  const colonIdx = fullCleaned.indexOf(':', searchFrom);
  if (colonIdx === -1) {
    return { red: fullCleaned, rest: '' };
  }
  const before = fullCleaned.slice(0, colonIdx);
  const trailingWsMatch = before.match(/^(.*?\S)(\s*)$/);
  if (!trailingWsMatch) {
    return { red: fullCleaned, rest: '' };
  }
  return {
    red: trailingWsMatch[1],
    rest: `${trailingWsMatch[2]}${fullCleaned.slice(colonIdx)}`,
  };
}

const INLINE_IRREGULAR_MARKER_REGEX =
  /((?:X{0,3}(?:IX|IV|V?I{1,3}))[-._/](?:[A-Za-z]{1,2}|\d{1,2})(?:[-._/](?:[A-Za-z]{1,2}|\d{1,2}))?(?:\s*(?:[-–—]\s*[)./:]|[)./]\s*[-–—:]?|[)./:\-–—]))?|(?:[A-Za-z]{1,2}|\d{1,2})[-._/](?:IX|IV|V?I{1,3})(?:[-._/](?:[A-Za-z]{1,2}|\d{1,2}))?(?:\s*(?:[-–—]\s*[)./:]|[)./]\s*[-–—:]?|[)./:\-–—]))?|[A-Za-z]{1,2}[-._/]\d{1,2}[A-Za-z]?(?:[-._/](?:[A-Za-z]{1,2}|\d{1,2}))?(?:\s*(?:[-–—]\s*[)./:]|[)./]\s*[-–—:]?|[)./:\-–—]))?|\d{1,2}[-._/][A-Za-z]{1,2}(?:[-._/](?:[A-Za-z]{1,2}|\d{1,2}))?(?:\s*(?:[-–—]\s*[)./:]|[)./]\s*[-–—:]?|[)./:\-–—]))?|\d{1,2}(?:[-._]\d{1,2}){1,2}\s*(?:[-–—]\s*[)./:]|[)./]\s*[-–—:]?|[)./:\-–—])|(?:X{0,3}(?:IX|IV|V?I{1,3}))\s*(?:[-–—]\s*[)./:]?|\/)|[A-Za-z0-9]{1,2}\s*[-–—]\s*[)./:]|[A-Z]\/|\d{1,2}\s*[)./]|[A-Za-z]\s*[)/]|\d{1,2}\s*[-–—](?=\s+[A-ZÀ-ÖØ-Ý«"'(_]))(?=\s+[A-Za-zÀ-ÖØ-öø-ÿ0-9«"'(_])/g;

const INLINE_REF_PREFIX_REGEX =
  /(?:\b(?:point|partie|cas|voir|cf|étape|etape|article|section|chapitre|alinéa|alinea|paragraphe|tableau|figure|fig|format|vitamine|autoroute|route|modèle|modele|type|code|annexe|tome|vol|ligne|n°|numéro|numero|loi\s+des|base\s+de|facteurs?\s+de|en|entre|de|sur|dans|avec|sans|pour|par|à|au|aux|et|ou|vers|jusqu'à|soit)\.?|[=+\-*/(«"“])\s*$/i;

const ECONOMICS_PERIOD_PREFIX_REGEX =
  /\b(?:en|de|du|des|à|au|pour|par|sur|entre|avec|sans|depuis|avant|après|apres|année|annee|exercice|période|periode|trimestre|semestre|mois|bilan|résultat|resultat|solde|fin|début|debut)\s+$/i;

const EMBEDDED_LOT_BANNER_REGEX =
  /(---\s*(?:\[?LOT\b[^-\n]*|Page\s+\d+(?:\s*[/sur]+\s*\d+)?|Suite(?:\s+du\s+(?:cours|chapitre|lot))?(?:\s*[:\-–—][^-\n]*)?)\s*---)/gi;

const EMBEDDED_CLAUSE_BREAK_REGEX =
  /(?:(?<=\s)|(?<=[.!?;:»)\]]))(?:((?:Section|Chapitre|Partie|Sous-section|Th[èe]me|Axe|Module|Unit[ée]|Le[çc]on)\s+(?:\d+|[IVXLCDM]+)\s*(?:[)./:\-–—]|\s))|((?:Exercices?\s+d['’]\s*Applications?|Exercices?(?:\s+pratiques?)?|Cas\s+pratique|Applications?|Exemples?|Remarques?|Rappelles?|Rappels?|N\.?B\.?|Attention|Conclusion|Synth[èe]se|R[ée]sum[ée]|Bilan|[ÀA]\s+retenir|Objectifs?|Probl[ée]matique|M[ée]thodologie|D[ée]finitions?)\s*(?:(?:n[°o]\s*)?(?:\d+|[IVX]+))?\s*:)|([-–—]\s+(?=[A-ZÀ-ÖØ-Ý'’«"][^.\n!?]{1,70}:))|([-–—]\s+(?=[A-ZÀ-ÖØ-Ý]))|([•▪◦]\s+(?=\S))|(_{1,2}\s*(?=[A-Za-zÀ-ÖØ-öø-ÿ][^:\n]{1,50}:)))/g;

const DETERMINER_BEFORE_KEYWORD_REGEX =
  /\b(?:un|une|des|les|le|la|l'|du|de|d'|ce|cet|cette|ces|mon|ton|son|notre|votre|leur|par|en|comme|avec|sans|pour|sur|dans|sous)\s+$/i;

const TITLE_DASH_BEFORE_CAPITAL_REGEX =
  /(?:Section|Chapitre|Partie|Exemple|Cas|Tableau|Figure|n°|\d)\s+$/i;

function hasUnclosedLocalParen(textBefore: string, windowSize = 40): boolean {
  const local = textBefore.slice(-windowSize);
  const openParens = (local.match(/\(/g) || []).length;
  const closeParens = (local.match(/\)/g) || []).length;
  return openParens > closeParens;
}

function preSplitEmbeddedStructuralClauses(line: string): string[] {
  const cleaned = line.replace(/[\u200B\uFEFF]/g, '');
  if (!cleaned.trim() || LOT_MARKER_REGEX.test(cleaned.trim())) {
    return [cleaned];
  }

  // 1. Isolate any inline "--- Page N ---" / "--- LOT ---" banners onto separate lines first
  const lotParts = cleaned
    .split(EMBEDDED_LOT_BANNER_REGEX)
    .map((p) => p.trim())
    .filter(Boolean);

  const stageLines: string[] = [];
  for (const part of lotParts) {
    if (LOT_MARKER_REGEX.test(part)) {
      stageLines.push(part);
      continue;
    }

    // 2. Split on sentence-level ". - Capital..." breaks and embedded section/callout/dash/bullet/underscore markers
    const withSentenceDashes = part.replace(/([.!?])\s+(?=[-–—]\s+[A-ZÀ-ÖØ-Ý])/g, '$1\n');
    for (const sub of withSentenceDashes.split('\n')) {
      const indices: number[] = [];
      EMBEDDED_CLAUSE_BREAK_REGEX.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = EMBEDDED_CLAUSE_BREAK_REGEX.exec(sub)) !== null) {
        if (m.index === 0) continue;
        const before = sub.slice(0, m.index);
        if (m[2] && DETERMINER_BEFORE_KEYWORD_REGEX.test(before)) continue;
        if (m[4] && (!/\s$/.test(before) || TITLE_DASH_BEFORE_CAPITAL_REGEX.test(before))) continue;
        if (m[6] && /_\s*$/.test(before)) continue;
        // Skip paren check for hard section/callout/bullet breaks; use local 40-char paren window for dash breaks
        if ((m[3] || m[4]) && hasUnclosedLocalParen(before)) continue;
        indices.push(m.index);
      }
      if (indices.length === 0) {
        stageLines.push(sub);
      } else {
        let start = 0;
        for (const pt of indices) {
          const chunk = sub.slice(start, pt).trimEnd();
          if (chunk.trim()) stageLines.push(chunk);
          start = pt;
        }
        const tail = sub.slice(start).trimStart();
        if (tail.trim()) stageLines.push(tail);
      }
    }
  }
  return stageLines.length > 0 ? stageLines : [cleaned];
}

/**
 * Splits any embedded irregular alphanumeric/roman/compound markers (e.g. 1-a, a-1, A-), A-1, B/, 1-a/, 1-a), I-a, IV-1, IV-, 4-1/, 4-2/, 3-, b/)
 * onto their own dedicated line so each marker always gets its own line and bold-red formatting.
 */
function splitInlineIrregularMarkers(line: string): string[] {
  const preLines = preSplitEmbeddedStructuralClauses(line);
  const finalLines: string[] = [];

  for (const cleaned of preLines) {
    if (!cleaned.trim() || LOT_MARKER_REGEX.test(cleaned.trim())) {
      finalLines.push(cleaned);
      continue;
    }

    const splitPoints: number[] = [];
    INLINE_IRREGULAR_MARKER_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = INLINE_IRREGULAR_MARKER_REGEX.exec(cleaned)) !== null) {
      const idx = match.index;
      const token = match[0];
      if (idx === 0) continue;

      const bareToken = token.replace(/[\s)./:\-–—]+$/, '').trim();
      if (ORDINAL_MIXED_REGEX.test(bareToken)) continue;

      const before = cleaned.slice(0, idx);
      // Must follow whitespace or sentence/clause punctuation
      if (!/[\s.!?:;»)\]]$/.test(before)) continue;
      // Skip reference phrases ("voir 1-a)", "point IV-", "cas A-1", "(1-a)", "loi des 3 ...")
      if (INLINE_REF_PREFIX_REGEX.test(before)) continue;

      // Avoid splitting inside an unclosed opening quote/paren
      const openParens = (before.match(/\(/g) || []).length;
      const closeParens = (before.match(/\)/g) || []).length;
      if (openParens > closeParens) continue;

      const afterToken = cleaned.slice(idx + token.length);
      const sameSentenceAhead = afterToken.split(/[.!?]/)[0] || '';
      const hasColonAhead = /^\s+[^:\n]{2,90}:/.test(sameSentenceAhead);

      const trimmedToken = token.trim();
      const hasClosingSymbol = /[)./:]/.test(trimmedToken);
      const isMixedAlphaNum =
        /(?:[A-Za-z].*\d|\d.*[A-Za-z])/.test(bareToken) || /\d+[-._]\d+/.test(bareToken);
      const isBareRomanDash = /^(?:X{0,3}(?:IX|IV|V?I{1,3}))\s*[-–—]$/.test(trimmedToken);
      const isSimpleArabicParenOrSlash = /^\d{1,2}\s*[)./]$/.test(trimmedToken);
      const isSimpleArabicDash = /^\d{1,2}\s*[-–—]$/.test(trimmedToken);
      const isSimpleAlphaParenOrSlash = /^[A-Za-z]\s*[)/]$/.test(trimmedToken);
      const afterSentencePunct = /[.!?:;»)\]]\s+$/.test(before);

      // Protect French economics/finance references like "l'année N-1", "en N-1", "période t-1"
      const isEconomicsPeriodToken = /^(?:[NnTtKk]-\d)$/.test(trimmedToken);
      if (isEconomicsPeriodToken && !afterSentencePunct && ECONOMICS_PERIOD_PREFIX_REGEX.test(before)) {
        continue;
      }

      if (
        isBareRomanDash &&
        /^[IVX]\s*[-–—]$/.test(trimmedToken) &&
        !afterSentencePunct &&
        !hasColonAhead
      ) {
        continue;
      }

      // Simple `a)` / `b/` / `1)` / `3-` mid-line must either follow sentence/paren boundary or introduce a `: title`
      if (
        (isSimpleArabicParenOrSlash || isSimpleArabicDash || isSimpleAlphaParenOrSlash) &&
        !isMixedAlphaNum &&
        !afterSentencePunct &&
        !hasColonAhead
      ) {
        continue;
      }

      if (!hasClosingSymbol && !isBareRomanDash && !isSimpleArabicDash && !afterSentencePunct && !hasColonAhead) {
        continue;
      }

      splitPoints.push(idx);
    }

    if (splitPoints.length === 0) {
      finalLines.push(cleaned);
      continue;
    }

    let start = 0;
    for (const pt of splitPoints) {
      const chunk = cleaned.slice(start, pt).trimEnd();
      if (chunk.trim()) {
        finalLines.push(chunk);
      }
      start = pt;
    }
    const tail = cleaned.slice(start).trimStart();
    if (tail.trim()) {
      finalLines.push(tail);
    }
  }

  return finalLines.length > 0 ? finalLines : [line];
}

/**
 * Keeps exact notebook line breaks verbatim while assigning embedded irregular marker combinations
 * (1-a, a-1, A-), A-1, B/, 1-a/, 1-a), I-a, IV-1, IV-, etc.) their own dedicated lines.
 */
export function normalizeOcrLinesForStructure(text: string | undefined | null): string[] {
  if (!text) return [];
  const rawLines = text.split(/\r?\n/).map((line) => line.replace(/[\u200B\uFEFF]/g, ''));
  const normalized: string[] = [];
  for (const line of rawLines) {
    normalized.push(...splitInlineIrregularMarkers(line));
  }
  return normalized;
}

export function classifyStructuredLine(
  line: string,
  prevUpperAlpha?: string | null,
  override?: OcrLineRedMode
): {
  kind: StructuredPartKind | 'lot' | 'body';
  marker?: string;
  title?: string;
  redSegment?: string;
  restSegment?: string;
  raw: string;
} {
  const base = classifyStructuredLineBase(line, prevUpperAlpha);
  if (base.kind === 'lot' || !base.raw.trim()) {
    return base;
  }
  if (!override || override === 'auto') {
    return base;
  }
  if (override === 'normal') {
    return { kind: 'body', raw: base.raw };
  }
  if (override === 'full_line') {
    if (base.kind !== 'body') {
      return {
        ...base,
        redSegment: base.raw,
        restSegment: '',
      };
    }
    return {
      kind: 'custom_red',
      marker: base.raw.length <= 42 ? base.raw : 'Ligne',
      title: '',
      redSegment: base.raw,
      restSegment: '',
      raw: base.raw,
    };
  }
  // override === 'marker_before_colon'
  if (base.kind !== 'body') {
    if (base.raw.includes(':')) {
      const { red, rest } = splitStrictlyBeforeColon(base.raw);
      return {
        ...base,
        redSegment: red || base.redSegment || base.raw,
        restSegment: red ? rest : base.restSegment || '',
      };
    }
    return {
      ...base,
      redSegment: base.redSegment || base.raw,
      restSegment: base.restSegment || '',
    };
  }
  if (base.raw.includes(':')) {
    const { red, rest } = splitStrictlyBeforeColon(base.raw);
    const chosenRed = red || base.raw;
    return {
      kind: 'custom_red',
      marker: chosenRed.length <= 42 ? chosenRed : 'Marqueur',
      title: chosenRed.length <= 42 ? '' : chosenRed,
      redSegment: chosenRed,
      restSegment: red ? rest : '',
      raw: base.raw,
    };
  }
  return {
    kind: 'custom_red',
    marker: base.raw.length <= 42 ? base.raw : 'Ligne',
    title: '',
    redSegment: base.raw,
    restSegment: '',
    raw: base.raw,
  };
}

function classifyStructuredLineBase(
  line: string,
  prevUpperAlpha?: string | null
): {
  kind: StructuredPartKind | 'lot' | 'body';
  marker?: string;
  title?: string;
  redSegment?: string;
  restSegment?: string;
  raw: string;
} {
  const rawTrimmed = line.replace(/[\u200B\uFEFF]/g, '').trim();
  if (!rawTrimmed) {
    return { kind: 'body', raw: line };
  }

  if (LOT_MARKER_REGEX.test(rawTrimmed)) {
    return {
      kind: 'lot',
      title: rawTrimmed.replace(/^-+\s*/, '').replace(/\s*-+$/, '').trim(),
      raw: rawTrimmed,
    };
  }

  const trimmed = cleanOcrFormattingForMarkers(rawTrimmed);

  // Skip decorative underscore rules like "_____"
  if (/^_{3,}$/.test(trimmed)) {
    return { kind: 'body', raw: rawTrimmed };
  }

  // 1. Section + number/Roman + title ON THE SAME LINE
  const secMatch = trimmed.match(SECTION_LINE_REGEX);
  if (secMatch) {
    const keyword = secMatch[1];
    const num = secMatch[2];
    const sep = secMatch[3];
    const rawTitle = (secMatch[4] ?? secMatch[5] ?? '').trim();
    // Must have title on the same line; otherwise leave untouched as body text
    if (!rawTitle) {
      return { kind: 'body', raw: rawTrimmed };
    }
    const labelKeyword = capitalizeWord(keyword.toLowerCase());
    const prefixEnd = sep === ':' ? trimmed.indexOf(':') : -1;
    const { red, rest } = splitHeadingOnTrailingColon(trimmed, prefixEnd);
    const titleBeforeColon = rawTitle.includes(':') ? splitStrictlyBeforeColon(rawTitle).red : rawTitle;
    if (!titleBeforeColon) {
      return { kind: 'body', raw: rawTrimmed };
    }
    return {
      kind: 'section',
      marker: formatMarker(`${labelKeyword} ${num}`, sep),
      title: titleBeforeColon,
      redSegment: red,
      restSegment: rest,
      raw: trimmed,
    };
  }

  // 2. Introduction (standalone "Introduction" or "Introduction : ...")
  const introMatch = trimmed.match(INTRO_LINE_REGEX);
  if (introMatch) {
    const label = introMatch[1];
    const sep = introMatch[2];
    const title = (introMatch[3] ?? '').trim();
    if (sep && sep !== ':' && !title) {
      return { kind: 'body', raw: rawTrimmed };
    }
    const { red, rest } = trimmed.includes(':')
      ? splitStrictlyBeforeColon(trimmed)
      : { red: trimmed, rest: '' };
    return {
      kind: 'intro',
      marker: capitalizeWord(label),
      title,
      redSegment: red,
      restSegment: rest,
      raw: trimmed,
    };
  }

  // 3. Applications / Exercices d'Applications : (with optional title/number before ':')
  const appColonMatch = trimmed.match(
    /^(?:[-•*]\s*)?((?:Exercices?\s+d['’]\s*)?Applications?|Exercices?(?:\s+pratiques?)?|Cas\s+pratique|App\.?)\s*(?:(?:n[°o]\s*)?(\d+|[IVX]+))?(?:\s+([^:.!?]{1,70}))?\s*:\s*(.*)$/i
  );
  if (appColonMatch) {
    const label = appColonMatch[1];
    const num = appColonMatch[2] ? ` ${appColonMatch[2]}` : '';
    const subTitle = (appColonMatch[3] || '').trim();
    const afterColon = (appColonMatch[4] || '').trim();
    const { red, rest } = splitStrictlyBeforeColon(trimmed);
    return {
      kind: 'application',
      marker: `${capitalizeWord(label)}${num}`,
      title: [subTitle, afterColon].filter(Boolean).join(' : '),
      redSegment: red,
      restSegment: rest,
      raw: trimmed,
    };
  }

  // 4. Exemple : / Exemples <titre> :
  const exColonMatch = trimmed.match(
    /^(?:[-•*]\s*)?(Exemples?|Ex\.?|Illustrations?)\s*(?:(?:n[°o]\s*)?(\d+|[IVX]+))?(?:\s+([^:.!?]{1,70}))?\s*:\s*(.*)$/i
  );
  if (exColonMatch) {
    const label = exColonMatch[1];
    const num = exColonMatch[2] ? ` ${exColonMatch[2]}` : '';
    const subTitle = (exColonMatch[3] || '').trim();
    const afterColon = (exColonMatch[4] || '').trim();
    const { red, rest } = splitStrictlyBeforeColon(trimmed);
    return {
      kind: 'example',
      marker: `${capitalizeWord(label)}${num}`,
      title: [subTitle, afterColon].filter(Boolean).join(' : '),
      redSegment: red,
      restSegment: rest,
      raw: trimmed,
    };
  }

  // 5. Remarque : / N.B. : / Attention : / Conclusion : / Synthèse : / Définition : / Objectifs : / Méthode :
  const remColonMatch = trimmed.match(
    /^(?:[-•*]\s*)?(Remarques?|Rq\.?|N\.?B\.?|Notes?|Observations?|Pr[ée]cisions?|Attention|Conclusions?|Synth[èe]ses?|R[ée]sum[ée]s?|Bilans?|[ÀA]\s+retenir|Objectifs?|Probl[ée]matiques?|M[ée]thodologies?|M[ée]thodes?|Hypoth[èe]ses?|Th[èe]ses?|Antith[èe]ses?|Transitions?|D[ée]finitions?|Propri[ée]t[ée]s?|Th[ée]or[èe]mes?|Corollaires?|Formules?|Principes?|L[ée]gendes?)\s*(?:(?:n[°o]\s*)?(\d+|[IVX]+))?(?:\s+([^:.!?]{1,70}))?\s*:\s*(.*)$/i
  );
  if (remColonMatch) {
    const label = remColonMatch[1];
    const num = remColonMatch[2] ? ` ${remColonMatch[2]}` : '';
    const subTitle = (remColonMatch[3] || '').trim();
    const afterColon = (remColonMatch[4] || '').trim();
    const { red, rest } = splitStrictlyBeforeColon(trimmed);
    return {
      kind: 'remark',
      marker: `${capitalizeWord(label)}${num}`,
      title: [subTitle, afterColon].filter(Boolean).join(' : '),
      redSegment: red,
      restSegment: rest,
      raw: trimmed,
    };
  }

  // 6. Rappelle : / Rappel <titre> : / Rappels Croissance et développement :
  const rappColonMatch = trimmed.match(
    /^(?:[-•*]\s*)?(Rappelles?|Rappels?)\s*(?:(?:n[°o]\s*)?(\d+|[IVX]+))?(?:\s+([^:.!?]{1,75}))?\s*:\s*(.*)$/i
  );
  if (rappColonMatch) {
    const label = rappColonMatch[1];
    const num = rappColonMatch[2] ? ` ${rappColonMatch[2]}` : '';
    const subTitle = (rappColonMatch[3] || '').trim();
    const afterColon = (rappColonMatch[4] || '').trim();
    const { red, rest } = splitStrictlyBeforeColon(trimmed);
    return {
      kind: 'reminder',
      marker: `${capitalizeWord(label)}${num}`,
      title: [subTitle, afterColon].filter(Boolean).join(' : '),
      redSegment: red,
      restSegment: rest,
      raw: trimmed,
    };
  }

  // 7. Leading underscore term: _Concept or _Concept : définition
  const underMatch = trimmed.match(UNDERSCORE_LINE_REGEX);
  if (underMatch && underMatch[1]) {
    const content = underMatch[1].trim();
    const splitMatch = content.match(/^([^:–—=]{2,80}?)\s*:\s*(.*)$/);
    if (splitMatch) {
      const term = splitMatch[1].replace(/_+$/, '').trim();
      const restText = (splitMatch[2] || '').trim();
      const { red, rest } = splitStrictlyBeforeColon(trimmed);
      return {
        kind: 'underscore_term',
        marker: term.length <= 42 ? `_${term}` : '_ Notion',
        title: term.length <= 42 ? restText : `${term}${restText ? ` : ${restText}` : ''}`,
        redSegment: red,
        restSegment: rest,
        raw: trimmed,
      };
    }
    const cleanTerm = content.replace(/_+$/, '').trim();
    return {
      kind: 'underscore_term',
      marker: cleanTerm.length <= 42 ? `_${cleanTerm}` : '_ Notion',
      title: cleanTerm.length <= 42 ? '' : cleanTerm,
      redSegment: trimmed,
      restSegment: '',
      raw: trimmed,
    };
  }

  // 8. Line starting with guillemets « ... » or quotes "..."
  const quoteMatch = trimmed.match(QUOTED_LINE_REGEX);
  if (quoteMatch) {
    const quoted = (quoteMatch[1] || quoteMatch[2] || quoteMatch[3] || '').trim();
    const restText = (quoteMatch[5] || '').trim();
    const openMark = trimmed.replace(/^[-•*]\s*/, '').startsWith('«') ? '« »' : '" "';
    if (quoted) {
      const { red, rest } = trimmed.includes(':')
        ? splitStrictlyBeforeColon(trimmed)
        : { red: trimmed, rest: '' };
      return {
        kind: 'quoted_term',
        marker: openMark,
        title: restText ? `« ${quoted} » — ${restText}` : `« ${quoted} »`,
        redSegment: red,
        restSegment: rest,
        raw: trimmed,
      };
    }
  }

  // 8b. Mixed alphanumeric/roman markers (commutative, with or without trailing symbol):
  //     1-a, a-1, A-1, 1-A, b-1), 1-a/, 1-a), I-a, a-I, IV-1, 1-IV, A-1), etc.
  const mixedMatch = trimmed.match(MIXED_ALPHANUM_REGEX);
  if (mixedMatch && mixedMatch[1]) {
    const token = mixedMatch[1];
    const sep = (mixedMatch[2] || '').replace(/\s+/g, '');
    const rawTitle = (mixedMatch[3] ?? mixedMatch[4] ?? '').trim();
    const isOrdinal = ORDINAL_MIXED_REGEX.test(token);
    const looksLikeMath =
      (!sep || sep === '-' || sep === '/' || sep === '.') && /^[0-9=+\s×*/()-]+$/.test(rawTitle);
    const startsWithMathOp = /^[=+×*]/.test(rawTitle);
    if (!isOrdinal && !looksLikeMath && !startsWithMathOp && rawTitle.length >= 2) {
      const prefixEnd = sep.includes(':') ? trimmed.indexOf(':') : -1;
      const { red, rest } = splitHeadingOnTrailingColon(trimmed, prefixEnd);
      const cleanTitle =
        rawTitle.includes(':') && !sep.includes(':') ? splitStrictlyBeforeColon(rawTitle).red : rawTitle;
      return {
        kind: 'mixed_sub',
        marker: formatMarker(token, sep),
        title: cleanTitle || rawTitle,
        redSegment: red,
        restSegment: rest,
        raw: trimmed,
      };
    }
  }

  // 9. Grand Romain (I, II, III, IV-, IV-), IV/...) + title ON THE SAME LINE
  const romanMatch = trimmed.match(STRICT_ROMAN_REGEX);
  if (romanMatch && romanMatch[1]) {
    const numeral = romanMatch[1];
    const sep = romanMatch[2].replace(/\s+/g, '');
    const rawTitle = (romanMatch[3] || '').trim();
    const isAlphabetI = numeral === 'I' && prevUpperAlpha === 'H';
    const isCompoundLowercaseWord =
      numeral.length === 1 &&
      sep === '-' &&
      !/^[-•*]?\s*\(?[IVX]\s*[-–—]\s+/.test(trimmed) &&
      /^[a-zà-öø-ÿ]/.test(rawTitle);
    if (!isAlphabetI && !isCompoundLowercaseWord && rawTitle.length >= 2) {
      const prefixEnd = sep.includes(':') ? trimmed.indexOf(':') : -1;
      const { red, rest } = splitHeadingOnTrailingColon(trimmed, prefixEnd);
      const cleanTitle =
        rawTitle.includes(':') && !sep.includes(':') ? splitStrictlyBeforeColon(rawTitle).red : rawTitle;
      return {
        kind: 'roman',
        marker: formatMarker(numeral, sep),
        title: cleanTitle || rawTitle,
        redSegment: red,
        restSegment: rest,
        raw: trimmed,
      };
    }
  }

  // 10. Grandes lettres (A, A-), B/, C)...) + title ON THE SAME LINE
  const upperMatch = trimmed.match(UPPER_ALPHA_REGEX);
  if (upperMatch) {
    const letter = upperMatch[1];
    const sep = upperMatch[2].replace(/\s+/g, '');
    const rawTitle = (upperMatch[3] || '').trim();
    const isHyphenPronoun = sep === '-' && /^(?:t-il|t-elle|t-on|t-en|y)\b/i.test(rawTitle);
    const isCompoundLowercaseWord =
      sep === '-' &&
      !/^[-•*]?\s*\(?[A-Z]\s*[-–—]\s+/.test(trimmed) &&
      /^[a-zà-öø-ÿ]/.test(rawTitle);
    const isShortSlash =
      sep === '/' &&
      (/^[A-Z0-9]{1,2}(?:\s|$)/.test(rawTitle) ||
        (!/^[-•*]?\s*\(?[A-Z]\s*\/\s+/.test(trimmed) &&
          (rawTitle.length <= 3 || /^(?:Mme|Mlle|Mr|Dr|Prof)\b/i.test(rawTitle))));
    if (!isHyphenPronoun && !isCompoundLowercaseWord && !isShortSlash && rawTitle.length >= 2) {
      const prefixEnd = sep.includes(':') ? trimmed.indexOf(':') : -1;
      const { red, rest } = splitHeadingOnTrailingColon(trimmed, prefixEnd);
      const cleanTitle =
        rawTitle.includes(':') && !sep.includes(':') ? splitStrictlyBeforeColon(rawTitle).red : rawTitle;
      return {
        kind: 'upper_alpha',
        marker: formatMarker(letter, sep),
        title: cleanTitle || rawTitle,
        redSegment: red,
        restSegment: rest,
        raw: trimmed,
      };
    }
  }

  // 11. Petits chiffres (1, 1-), 2)...) + title ON THE SAME LINE (e.g. "2) Les cycles économiques")
  const arabicMatch = trimmed.match(ARABIC_NUM_REGEX);
  if (arabicMatch) {
    const numPart = arabicMatch[1];
    const sep = arabicMatch[2].replace(/\s+/g, '');
    const rawTitle = (arabicMatch[3] || '').trim();
    const isFrenchOrdinal =
      sep === '-' &&
      !/^[-•*]?\s*\(?\d+\s*[-–—]\s+/.test(trimmed) &&
      /^(?:er|re|ère|eme|ème|nd|nde|de|rd|st|th)\b/i.test(rawTitle);
    const looksLikeMath = (sep === '-' || sep === '/' || sep === '.') && /^[0-9=+\s]+$/.test(rawTitle);
    if (!isFrenchOrdinal && !looksLikeMath && rawTitle.length >= 2) {
      const prefixEnd = sep.includes(':') ? trimmed.indexOf(':') : -1;
      const { red, rest } = splitHeadingOnTrailingColon(trimmed, prefixEnd);
      const cleanTitle =
        rawTitle.includes(':') && !sep.includes(':') ? splitStrictlyBeforeColon(rawTitle).red : rawTitle;
      return {
        kind: 'arabic',
        marker: formatMarker(numPart, sep),
        title: cleanTitle || rawTitle,
        redSegment: red,
        restSegment: rest,
        raw: trimmed,
      };
    }
  }

  // 12. Petites lettres (a, a-), b/, c)...) + title ON THE SAME LINE
  const lowerMatch = trimmed.match(LOWER_ALPHA_REGEX);
  if (lowerMatch) {
    const letter = lowerMatch[1];
    const sep = lowerMatch[2].replace(/\s+/g, '');
    const rawTitle = (lowerMatch[3] || '').trim();
    const trimmedNoBullet = trimmed.replace(/^[-•*]\s*/, '');
    const isInlineHyphenWord = sep === '-' && /^[a-z]-\S/i.test(trimmedNoBullet);
    const hasProseTitle = !isInlineHyphenWord && /^[A-Za-zÀ-ÖØ-öø-ÿ"«'(_].+/.test(rawTitle) && rawTitle.length >= 2;
    if (hasProseTitle) {
      const prefixEnd = sep.includes(':') ? trimmed.indexOf(':') : -1;
      const { red, rest } = splitHeadingOnTrailingColon(trimmed, prefixEnd);
      const cleanTitle =
        rawTitle.includes(':') && !sep.includes(':') ? splitStrictlyBeforeColon(rawTitle).red : rawTitle;
      return {
        kind: 'lower_alpha',
        marker: formatMarker(letter, sep),
        title: cleanTitle || rawTitle,
        redSegment: red,
        restSegment: rest,
        raw: trimmed,
      };
    }
  }

  // 13. Leading dash or bullet ("- Titre", "- Notion : ...", "- Développement humain ;")
  const dashMatch = rawTrimmed.match(DASH_LINE_REGEX);
  if (dashMatch && dashMatch[1]) {
    const content = dashMatch[1].trim();
    const leadSym = rawTrimmed.charAt(0);
    const isMathInequalityBullet = /^[0-9≤≥=<>]/.test(content) && /[≤≥=<>]/.test(content);
    if (!isMathInequalityBullet) {
      if (content.includes(':')) {
        const { red, rest } = splitStrictlyBeforeColon(rawTrimmed);
        const cleanTitle = red.replace(/^[-–—•▪◦‣]\s*/, '').trim();
        if (cleanTitle.length >= 2 && cleanTitle.length <= 85) {
          return {
            kind: 'dash_item',
            marker: leadSym,
            title: cleanTitle,
            redSegment: red,
            restSegment: rest,
            raw: rawTrimmed,
          };
        }
      } else if (/^[^;]{2,85};\s*$/.test(content)) {
        const semiIdx = rawTrimmed.lastIndexOf(';');
        const beforeSemi = rawTrimmed.slice(0, semiIdx).replace(/\s+$/, '');
        const trailingWs = rawTrimmed.slice(beforeSemi.length, semiIdx);
        const cleanTitle = beforeSemi.replace(/^[-–—•▪◦‣]\s*/, '').trim();
        if (cleanTitle.length >= 2) {
          return {
            kind: 'dash_item',
            marker: leadSym,
            title: cleanTitle,
            redSegment: beforeSemi,
            restSegment: `${trailingWs}${rawTrimmed.slice(semiIdx)}`,
            raw: rawTrimmed,
          };
        }
      } else if (
        content.length >= 2 &&
        content.length <= 130 &&
        !/\.\s+/.test(content) &&
        (!/[.,]$/.test(content) || content.length <= 75)
      ) {
        return {
          kind: 'dash_item',
          marker: leadSym,
          title: content,
          redSegment: rawTrimmed,
          restSegment: '',
          raw: rawTrimmed,
        };
      }
    }
  }

  return { kind: 'body', raw: rawTrimmed };
}

/**
 * Backward-compatible line classifier used by PDF export and helpers.
 */
export function classifyNotebookLine(line: string): ParsedNotebookLine {
  const res = classifyStructuredLine(line);
  if (res.kind === 'section' || res.kind === 'intro' || res.kind === 'roman') {
    return { kind: 'roman', marker: res.marker, title: res.title, raw: res.raw };
  }
  if (res.kind === 'lot') {
    return { kind: 'lot', title: res.title, raw: res.raw };
  }
  if (res.kind === 'body') {
    return { kind: 'body', raw: res.raw };
  }
  return { kind: 'arabic', marker: res.marker, title: res.title, raw: res.raw };
}

export function parseNotebookLines(text: string | undefined | null): ParsedNotebookLine[] {
  if (!text) return [];
  return normalizeOcrLinesForStructure(text).map(classifyNotebookLine);
}

const LEAF_ANNOTATION_KINDS = new Set<StructuredPartKind>([
  'application',
  'example',
  'remark',
  'reminder',
  'dash_item',
  'underscore_term',
  'quoted_term',
  'custom_red',
]);

function getHierarchyLevel(kind: StructuredPartKind): number {
  switch (kind) {
    case 'section':
      return 1;
    case 'intro':
    case 'roman':
      return 2;
    case 'upper_alpha':
      return 3;
    case 'arabic':
      return 4;
    case 'lower_alpha':
      return 5;
    case 'mixed_sub':
      return 6;
    default:
      return 7;
  }
}

export function extractInlineNotationsFromLine(line: string): Array<{ kind: 'underscore' | 'quote'; term: string }> {
  const found: Array<{ kind: 'underscore' | 'quote'; term: string }> = [];
  const seen = new Set<string>();
  const trimmed = line.trim();
  if (!trimmed || LOT_MARKER_REGEX.test(trimmed) || /^_{3,}$/.test(trimmed)) {
    return found;
  }

  const pushUnique = (kind: 'underscore' | 'quote', rawTerm: string) => {
    const clean = rawTerm.replace(/^_+|_+$/g, '').trim();
    if (clean.length < 2) return;
    const key = `${kind}:${clean.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      found.push({ kind, term: clean });
    }
  };

  for (const m of trimmed.matchAll(INLINE_UNDERSCORE_WRAPPED_REGEX)) {
    if (m[1]) pushUnique('underscore', m[1]);
  }

  for (const m of trimmed.matchAll(INLINE_UNDERSCORE_PREFIX_REGEX)) {
    if (m[1]) pushUnique('underscore', m[1]);
  }

  for (const m of trimmed.matchAll(INLINE_GUILLEMETS_REGEX)) {
    if (m[1]) pushUnique('quote', m[1]);
  }

  for (const m of trimmed.matchAll(INLINE_DOUBLE_QUOTE_REGEX)) {
    if (m[1]) pushUnique('quote', m[1]);
  }

  for (const m of trimmed.matchAll(INLINE_CURLY_QUOTE_REGEX)) {
    if (m[1]) pushUnique('quote', m[1]);
  }

  return found;
}

/**
 * Extracts structured course parts AND inline OCR notations (_concepts, "..." and « ... »),
 * tracking the exact enclosing course hierarchy (parentPath / parentContext) and full sectionScopeLines at every marker.
 */
export function extractOcrStructureAndNotations(
  text: string | undefined | null,
  overrides?: Record<number, OcrLineRedMode>
): {
  parts: StructuredCoursePart[];
  notations: ExtractedOcrNotation[];
} {
  if (!text) return { parts: [], notations: [] };
  const rawLines = normalizeOcrLinesForStructure(text);

  const parts: StructuredCoursePart[] = [];
  const notations: ExtractedOcrNotation[] = [];
  const seenNotations = new Set<string>();
  let prevUpperAlpha: string | null = null;

  const stack: Array<{ kind: StructuredPartKind; label: string }> = [];

  const formatLabel = (marker: string, title: string) =>
    title ? `${marker} ${title}` : marker;

  const popFromKind = (targetKind: StructuredPartKind) => {
    const targetLevel = getHierarchyLevel(targetKind);
    const idx = stack.findIndex((item) => getHierarchyLevel(item.kind) >= targetLevel);
    if (idx !== -1) {
      stack.splice(idx);
    }
  };

  for (let idx = 0; idx < rawLines.length; idx++) {
    const line = rawLines[idx];
    const trimmed = line.trim();
    const lineOverride = overrides?.[idx];
    const classified = classifyStructuredLine(line, prevUpperAlpha, lineOverride);

    if (classified.kind === 'upper_alpha' && classified.marker) {
      prevUpperAlpha = classified.marker.charAt(0);
    } else if (classified.kind === 'section' || classified.kind === 'roman') {
      prevUpperAlpha = null;
    }

    if (classified.kind === 'body' || classified.kind === 'lot') {
      if (trimmed && parts.length > 0 && classified.kind === 'body') {
        const lastPart = parts[parts.length - 1];
        if (lastPart.bodyLines.length < 6) {
          lastPart.bodyLines.push(trimmed);
        }
      }

      if (classified.kind === 'body' && trimmed && lineOverride !== 'normal') {
        const currentParentPath = stack.map((s) => s.label);
        const currentParentContext = currentParentPath.join(' › ');
        const inlineItems = extractInlineNotationsFromLine(trimmed);
        inlineItems.forEach((item, nIdx) => {
          const dedup = `${item.kind}:${item.term.toLowerCase()}:${idx}`;
          if (!seenNotations.has(dedup)) {
            seenNotations.add(dedup);
            notations.push({
              id: `notation-${idx}-${nIdx}`,
              kind: item.kind,
              term: item.term,
              fullLine: trimmed,
              lineIndex: idx,
              parentPath: currentParentPath,
              parentContext: currentParentContext,
            });
          }
        });
      }
      continue;
    }

    const marker = classified.marker || '';
    const title = classified.title || '';
    const redSegment = classified.redSegment ?? formatLabel(marker, title);
    const restSegment = classified.restSegment ?? '';
    const label = !LEAF_ANNOTATION_KINDS.has(classified.kind)
      ? redSegment
      : formatLabel(marker, title);
    const isLeaf = LEAF_ANNOTATION_KINDS.has(classified.kind);

    if (!isLeaf) {
      popFromKind(classified.kind);
    }

    const parentPath = stack.map((item) => item.label);
    const parentContext = parentPath.join(' › ');

    if (!isLeaf) {
      stack.push({ kind: classified.kind, label });
    }

    parts.push({
      id: `part-${idx}`,
      kind: classified.kind,
      marker,
      title,
      redSegment,
      restSegment,
      raw: classified.raw,
      lineIndex: idx,
      endLineIndex: idx,
      parentPath,
      parentContext,
      bodyLines: [],
      sectionScopeLines: [],
    });

    // Also record inline _concepts and quotes appearing inside structured/annotation lines
    const effectivePath = isLeaf ? parentPath : stack.map((item) => item.label);
    const effectiveContext = effectivePath.join(' › ');
    const inlineItems = extractInlineNotationsFromLine(trimmed);
    inlineItems.forEach((item, nIdx) => {
      const dedup = `${item.kind}:${item.term.toLowerCase()}:${idx}`;
      if (!seenNotations.has(dedup)) {
        seenNotations.add(dedup);
        notations.push({
          id: `notation-${idx}-${nIdx}`,
          kind: item.kind,
          term: item.term,
          fullLine: trimmed,
          lineIndex: idx,
          parentPath: effectivePath,
          parentContext: effectiveContext,
        });
      }
    });
  }

  // Compute exact scope from each marker down to the last line before the next peer/higher marker
  for (let i = 0; i < parts.length; i++) {
    const current = parts[i];
    const currentLevel = getHierarchyLevel(current.kind);
    let endLine = rawLines.length - 1;

    for (let j = i + 1; j < parts.length; j++) {
      const candidate = parts[j];
      if (getHierarchyLevel(candidate.kind) <= currentLevel) {
        endLine = candidate.lineIndex - 1;
        break;
      }
    }

    current.endLineIndex = Math.max(current.lineIndex, endLine);
    current.sectionScopeLines = rawLines
      .slice(current.lineIndex, current.endLineIndex + 1)
      .map((l) => l.trim())
      .filter((l) => Boolean(l) && !LOT_MARKER_REGEX.test(l));
  }

  return { parts, notations };
}

export function extractStructuredCourseParts(
  text: string | undefined | null,
  overrides?: Record<number, OcrLineRedMode>
): StructuredCoursePart[] {
  return extractOcrStructureAndNotations(text, overrides).parts;
}

/**
 * Remaps line-level red/normal/full_line overrides cleanly when OCR text is edited.
 */
export function remapOcrOverridesAfterEdit(
  oldText: string,
  newText: string,
  oldOverrides?: Record<number, OcrLineRedMode>
): Record<number, OcrLineRedMode> | undefined {
  if (!oldOverrides || Object.keys(oldOverrides).length === 0) return undefined;
  const oldLines = normalizeOcrLinesForStructure(oldText.trim());
  const newLines = normalizeOcrLinesForStructure(newText.trim());

  if (oldLines.length === newLines.length) {
    const kept: Record<number, OcrLineRedMode> = {};
    for (const [k, v] of Object.entries(oldOverrides)) {
      const idx = Number(k);
      if (Number.isInteger(idx) && idx >= 0 && idx < newLines.length && v && v !== 'auto') {
        kept[idx] = v;
      }
    }
    return Object.keys(kept).length > 0 ? kept : undefined;
  }

  // Remap by line content queue when line counts changed
  const queues = new Map<string, OcrLineRedMode[]>();
  for (const [k, v] of Object.entries(oldOverrides)) {
    const idx = Number(k);
    if (!Number.isInteger(idx) || idx < 0 || idx >= oldLines.length || !v || v === 'auto') continue;
    const key = oldLines[idx].trim();
    if (!key) continue;
    const list = queues.get(key) || [];
    list.push(v);
    queues.set(key, list);
  }

  const next: Record<number, OcrLineRedMode> = {};
  for (let i = 0; i < newLines.length; i++) {
    const key = newLines[i].trim();
    if (!key) continue;
    const list = queues.get(key);
    if (list && list.length > 0) {
      const mode = list.shift();
      if (mode && mode !== 'auto') {
        next[i] = mode;
      }
    }
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

/**
 * Remaps per-line custom red phrase highlights cleanly when OCR text is edited.
 */
export function remapOcrRedPhrasesAfterEdit(
  oldText: string,
  newText: string,
  oldPhrases?: Record<number, string[]>
): Record<number, string[]> | undefined {
  if (!oldPhrases || Object.keys(oldPhrases).length === 0) return undefined;
  const oldLines = normalizeOcrLinesForStructure(oldText.trim());
  const newLines = normalizeOcrLinesForStructure(newText.trim());

  const next: Record<number, string[]> = {};

  if (oldLines.length === newLines.length) {
    for (const [k, phrases] of Object.entries(oldPhrases)) {
      const idx = Number(k);
      if (!Number.isInteger(idx) || idx < 0 || idx >= newLines.length || !Array.isArray(phrases)) continue;
      const lineText = newLines[idx];
      const valid = phrases.filter((p) => p && lineText.includes(p));
      if (valid.length > 0) next[idx] = valid;
    }
    return Object.keys(next).length > 0 ? next : undefined;
  }

  const queues = new Map<string, string[][]>();
  for (const [k, phrases] of Object.entries(oldPhrases)) {
    const idx = Number(k);
    if (!Number.isInteger(idx) || idx < 0 || idx >= oldLines.length || !Array.isArray(phrases) || phrases.length === 0) continue;
    const key = oldLines[idx].trim();
    if (!key) continue;
    const list = queues.get(key) || [];
    list.push(phrases);
    queues.set(key, list);
  }

  for (let i = 0; i < newLines.length; i++) {
    const key = newLines[i].trim();
    if (!key) continue;
    const list = queues.get(key);
    if (list && list.length > 0) {
      const phrases = list.shift();
      if (phrases && phrases.length > 0) {
        const valid = phrases.filter((p) => p && newLines[i].includes(p));
        if (valid.length > 0) next[i] = valid;
      }
    }
  }

  return Object.keys(next).length > 0 ? next : undefined;
}


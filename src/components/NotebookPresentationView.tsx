import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileSearch,
  Highlighter,
  Layers,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Pencil,
  PhoneOff,
  Play,
  PlusCircle,
  Radio,
  RotateCcw,
  ScanText,
  Search,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  AddFlashcardResult,
  CourseDefinition,
  Flashcard,
  LiveStudyFocusContext,
  OcrLineRedMode,
  StudySheet,
  TutorConversationEntry,
} from '../types/sheet';
import {
  ExtractedOcrNotation,
  StructuredCoursePart,
  StructuredPartKind,
  classifyStructuredLine,
  extractOcrStructureAndNotations,
  normalizeOcrLinesForStructure,
} from '../utils/courseSectionFormatter';
import { downloadCleanPrintableHtml, exportSheetToPdf } from '../utils/pdfExport';
import { playPartVerbatimAudio, stopWelcomeGreeting } from '../utils/welcomeAudio';
import {
  GeminiLiveTutorController,
  LIVE_VOICES,
  buildSheetContextPayload,
} from '../hooks/useGeminiLiveTutor';
import { getSubjectTheme } from '../data/subjectThemes';
import { LionHeadIcon } from './LionHeadIcon';
import { LiquidWaveCard } from './LiquidWaveCard';

interface NotebookPresentationViewProps {
  sheet: StudySheet;
  language: 'fr' | 'en';
  liveTutor: GeminiLiveTutorController;
  onBackToSheet: () => void;
  onUpdateConversation: (entries: TutorConversationEntry[]) => void;
  onUpdateOcrTranscript?: (ocrTranscript: string) => void;
  onUpdateOcrLineOverrides?: (overrides: Record<number, OcrLineRedMode>) => void;
  onUpdateOcrRedPhrases?: (phrasesByLine: Record<number, string[]>) => void;
  onUpdateAiCourseExplanation?: (aiCourseExplanation: string) => void;
  onAddFlashcard?: (card: Flashcard) => AddFlashcardResult;
  focusSearchNonce?: number;
  welcomePhase?: 'idle' | 'speaking' | 'spotlight';
  welcomeText?: string;
  onReplayOralCourse?: () => void;
  onDismissWelcome?: () => void;
}

type SectionFilterMode = 'all' | 'structure' | 'apps_examples' | 'annotations' | 'ocr';
type RightPanelMode = 'chat' | 'oral' | 'deep' | 'live';
type MobilePane = 'sections' | 'tutor';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}

type CandidateOriginType =
  | 'definition'
  | 'underscore'
  | 'quote'
  | 'remark'
  | 'reminder'
  | 'application'
  | 'example'
  | 'part'
  | 'ocr';

interface SearchMatchCandidate {
  key: string;
  sourceType: CandidateOriginType;
  displayTitle: string;
  displayBody: string;
  remarque?: string;
  parentContext?: string;
  suggestedFront: string;
  suggestedBack: string;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeForCompare(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function renderSearchMarks(text: string, query: string): React.ReactNode {
  const cleanQuery = query.trim();
  if (!cleanQuery) return text;

  const regex = new RegExp(`(${escapeRegExp(cleanQuery)})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    part.toLowerCase() === cleanQuery.toLowerCase() ? (
      <mark
        key={idx}
        className="bg-yellow-300 dark:bg-yellow-500/45 text-[#1E1E1C] dark:text-yellow-50 font-bold px-0.5 rounded-xs"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

function renderInlineNotebookTokens(
  text: string,
  query: string,
  disableAutoHighlight = false
): React.ReactNode {
  if (disableAutoHighlight) {
    return renderSearchMarks(text, query);
  }
  const tokenRegex =
    /(«\s*[^»\n]{2,180}?\s*»|"[^"\n]{2,180}?"|“[^”\n]{2,180}?”|(?:^|(?<=[\s(,;:]))_[^_\n]{2,65}?_(?=$|[\s.,;:!?()\]])|(?:^|(?<=[\s(,;:]))_+\s*[A-Za-zÀ-ÖØ-öø-ÿ'’][A-Za-zÀ-ÖØ-öø-ÿ0-9'’-]{1,38}(?:\s+[A-Za-zÀ-ÖØ-öø-ÿ0-9'’-]{1,28}){0,3}(?=$|[\s.,;:!?()\]]))/g;

  const nodes: React.ReactNode[] = [];
  let lastIdx = 0;

  for (const match of text.matchAll(tokenRegex)) {
    const idx = match.index ?? 0;
    const token = match[0];
    if (idx > lastIdx) {
      nodes.push(
        <React.Fragment key={`t-${lastIdx}`}>
          {renderSearchMarks(text.slice(lastIdx, idx), query)}
        </React.Fragment>
      );
    }

    const isQuote = token.startsWith('«') || token.startsWith('"') || token.startsWith('“');
    if (isQuote) {
      nodes.push(
        <span
          key={`q-${idx}`}
          className="font-bold text-red-600 dark:text-red-400 break-words"
        >
          {renderSearchMarks(token, query)}
        </span>
      );
    } else {
      nodes.push(
        <span
          key={`u-${idx}`}
          className="font-bold text-red-600 dark:text-red-400 underline decoration-red-500/75 underline-offset-2 break-words"
        >
          {renderSearchMarks(token, query)}
        </span>
      );
    }
    lastIdx = idx + token.length;
  }

  if (lastIdx < text.length) {
    nodes.push(
      <React.Fragment key={`t-end`}>
        {renderSearchMarks(text.slice(lastIdx), query)}
      </React.Fragment>
    );
  }

  return nodes.length > 0 ? nodes : renderSearchMarks(text, query);
}

/**
 * Highlights custom user-selected red phrases, inline notebook markers (_concepts and "..." / « ... » quotes),
 * AND active search matches (<mark>).
 */
function renderOcrLineContent(
  text: string,
  query: string,
  disableAutoHighlight = false,
  customRedPhrases: string[] = []
): React.ReactNode {
  const validPhrases = Array.from(
    new Set(customRedPhrases.map((p) => p.trim()).filter(Boolean))
  ).sort((a, b) => b.length - a.length);

  if (validPhrases.length === 0) {
    return renderInlineNotebookTokens(text, query, disableAutoHighlight);
  }

  const phraseRegex = new RegExp(
    `(${validPhrases.map((p) => escapeRegExp(p)).join('|')})`,
    'g'
  );
  const segments = text.split(phraseRegex);

  return segments.map((segment, idx) => {
    if (!segment) return null;
    if (validPhrases.includes(segment)) {
      return (
        <span
          key={`cr-${idx}`}
          className="font-bold text-red-600 dark:text-red-400 break-words"
        >
          {renderSearchMarks(segment, query)}
        </span>
      );
    }
    return (
      <React.Fragment key={`seg-${idx}`}>
        {renderInlineNotebookTokens(segment, query, disableAutoHighlight)}
      </React.Fragment>
    );
  });
}

function extractFrontBackFromLine(line: string, query: string): { front: string; back: string } {
  const cleaned = line.replace(/^[-•*]\s*/, '').trim();
  const withoutLeadingUnderscore = cleaned.startsWith('_')
    ? cleaned.replace(/^_+\s*/, '').replace(/_+(?=\s*[:–—=]|$)/, '').trim()
    : cleaned;

  const colonIdx = withoutLeadingUnderscore.indexOf(':');
  if (colonIdx > 2 && colonIdx <= 80) {
    const left = withoutLeadingUnderscore.slice(0, colonIdx).trim();
    const right = withoutLeadingUnderscore.slice(colonIdx + 1).trim();
    if (left && right) {
      return { front: left, back: right };
    }
  }

  const dashMatch = withoutLeadingUnderscore.match(/^([^—–]{3,75}?)\s+[—–-]\s+(.+)$/);
  if (dashMatch && dashMatch[1] && dashMatch[2]) {
    return { front: dashMatch[1].trim(), back: dashMatch[2].trim() };
  }

  const qClean = query.trim();
  if (qClean.length >= 2) {
    return {
      front: qClean.charAt(0).toUpperCase() + qClean.slice(1),
      back: withoutLeadingUnderscore,
    };
  }

  const shortTitle =
    withoutLeadingUnderscore.length > 65
      ? `${withoutLeadingUnderscore.slice(0, 62).trim()}...`
      : withoutLeadingUnderscore;
  return {
    front: shortTitle,
    back: withoutLeadingUnderscore,
  };
}

function buildPassageFlashcard(
  part: StructuredCoursePart,
  fallbackLine: string
): { front: string; back: string } {
  const rawHeading =
    part.redSegment ||
    (part.title ? `${part.marker} ${part.title}` : part.marker) ||
    fallbackLine;
  let front = rawHeading.trim();
  if (part.kind === 'underscore_term') {
    front = front.replace(/^_+\s*/, '').replace(/_+\s*[:;]?\s*$/, '').trim();
  } else if (part.kind === 'dash_item') {
    front = front.replace(/^[-–—•▪◦‣]\s*/, '').trim();
  }
  front = front.replace(/\s*[:;]+$/, '').trim() || rawHeading.trim();

  const scope = part.sectionScopeLines.length > 0 ? part.sectionScopeLines : [fallbackLine];
  const inlineRest = part.restSegment ? part.restSegment.replace(/^[:;\s]+/, '').trim() : '';
  let back = '';
  if (scope.length > 1) {
    back = [inlineRest, ...scope.slice(1)].filter(Boolean).join('\n').trim();
  } else {
    back = inlineRest || scope[0] || fallbackLine;
  }
  if (!back) back = fallbackLine;

  return { front, back };
}

function getIndentClass(kind: StructuredPartKind): string {
  switch (kind) {
    case 'section':
    case 'intro':
      return 'ml-0';
    case 'roman':
      return 'ml-2 sm:ml-3';
    case 'upper_alpha':
      return 'ml-4 sm:ml-6';
    case 'arabic':
      return 'ml-6 sm:ml-8';
    case 'lower_alpha':
      return 'ml-8 sm:ml-10';
    case 'mixed_sub':
      return 'ml-9 sm:ml-12';
    case 'application':
    case 'example':
    case 'remark':
    case 'reminder':
    case 'dash_item':
    case 'underscore_term':
    case 'quoted_term':
    case 'custom_red':
      return 'ml-4 sm:ml-7';
  }
}

const OUTLINE_HEADING_KINDS = new Set<StructuredPartKind>([
  'section',
  'intro',
  'roman',
  'upper_alpha',
  'arabic',
  'lower_alpha',
  'mixed_sub',
]);

const ANNOTATION_PART_KINDS = new Set<StructuredPartKind>([
  'remark',
  'reminder',
  'dash_item',
  'underscore_term',
  'quoted_term',
  'custom_red',
]);

export const NotebookPresentationView: React.FC<NotebookPresentationViewProps> = ({
  sheet,
  language,
  liveTutor,
  onBackToSheet,
  onUpdateConversation,
  onUpdateOcrTranscript,
  onUpdateOcrLineOverrides,
  onUpdateOcrRedPhrases,
  onUpdateAiCourseExplanation,
  onAddFlashcard,
  focusSearchNonce = 0,
  welcomePhase = 'idle',
  welcomeText = '',
  onReplayOralCourse,
  onDismissWelcome,
}) => {
  const isFr = language === 'fr';
  const subjectTheme = getSubjectTheme(sheet.subjectId);

  // Mobile 2-pane state (Sections & Recherche OCR vs Tuteur IA — no "Affichage")
  const [mobilePane, setMobilePane] = useState<MobilePane>('sections');
  const [filterMode, setFilterMode] = useState<SectionFilterMode>('ocr');
  const [rightMode, setRightMode] = useState<RightPanelMode>('chat');

  // Word Search + Flashcard Pop-up state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [highlightedLineIndex, setHighlightedLineIndex] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | number | null>(null);
  const [dismissedQuery, setDismissedQuery] = useState<string | null>(null);
  const [manualCandidate, setManualCandidate] = useState<SearchMatchCandidate | null>(null);
  const [matchIndex, setMatchIndex] = useState(0);
  const [draftFront, setDraftFront] = useState('');
  const [draftBack, setDraftBack] = useState('');
  const [popupFeedback, setPopupFeedback] = useState<{
    type: 'added' | 'duplicate' | 'limit';
    message: string;
  } | null>(null);

  // PDF Export & Photo Verbatim OCR recovery state
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isExtractingOcr, setIsExtractingOcr] = useState(false);
  const [ocrExtractProgress, setOcrExtractProgress] = useState('');
  const [ocrExtractError, setOcrExtractError] = useState<string | null>(null);

  // Persistent Chat Q&A, Targeted Part Explanation & Deep Breakdown state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    (sheet.tutor_conversation || [])
      .filter((e) => e.source === 'chat')
      .map((e) => ({ id: e.id, role: e.role, text: e.text, timestamp: e.timestamp }))
  );
  const [questionInput, setQuestionInput] = useState('');
  const [isStreamingChat, setIsStreamingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [liveTextPrompt, setLiveTextPrompt] = useState('');
  const [readingPartId, setReadingPartId] = useState<string | null>(null);
  const [readingPartTranscript, setReadingPartTranscript] = useState('');
  const [partWrittenExplanation, setPartWrittenExplanation] = useState('');
  const [isExplainingPart, setIsExplainingPart] = useState(false);
  const [partExplainError, setPartExplainError] = useState<string | null>(null);
  const [localDeepBreakdown, setLocalDeepBreakdown] = useState(sheet.ai_course_explanation || '');
  const [isDeepBreakingDown, setIsDeepBreakingDown] = useState(false);
  const [deepBreakdownError, setDeepBreakdownError] = useState<string | null>(null);

  // Verbatim OCR Editing & Red/Selection state
  const [showOcrFormattingTools, setShowOcrFormattingTools] = useState(false);
  const [activeToolLineIndex, setActiveToolLineIndex] = useState<number | null>(null);
  const [selectedOcrRange, setSelectedOcrRange] = useState<{
    preview: string;
    fullText: string;
    perLineTexts: Array<{ lineIndex: number; text: string }>;
  } | null>(null);
  const [isEditingFullOcr, setIsEditingFullOcr] = useState(false);
  const [draftFullOcr, setDraftFullOcr] = useState('');
  const [editingLineIndex, setEditingLineIndex] = useState<number | null>(null);
  const [draftLineText, setDraftLineText] = useState('');

  const searchInputRef = useRef<HTMLInputElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const liveScrollRef = useRef<HTMLDivElement>(null);
  const ocrLinesContainerRef = useRef<HTMLDivElement>(null);
  const selectionToolbarRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const autoExtractedIdsRef = useRef<Set<string>>(new Set());
  const partExplainRequestIdRef = useRef(0);
  const sheetRef = useRef(sheet);
  sheetRef.current = sheet;
  const onUpdateConversationRef = useRef(onUpdateConversation);
  onUpdateConversationRef.current = onUpdateConversation;
  const onUpdateOcrTranscriptRef = useRef(onUpdateOcrTranscript);
  onUpdateOcrTranscriptRef.current = onUpdateOcrTranscript;
  const onUpdateAiCourseExplanationRef = useRef(onUpdateAiCourseExplanation);
  onUpdateAiCourseExplanationRef.current = onUpdateAiCourseExplanation;

  const {
    liveStatus,
    liveError,
    selectedVoice,
    setSelectedVoice,
    isMuted,
    toggleMute,
    liveTranscripts,
    activeFocus,
    recentToolActions,
    startLiveWithFocus,
    sendContextUpdate,
    stopLiveSession,
    sendTextToLive,
    clearLiveTranscripts,
    isLiveRunning,
  } = liveTutor;

  // Focus OCR Search input when arriving from SheetViewer "Chercher dans l'OCR"
  useEffect(() => {
    if (focusSearchNonce > 0) {
      setMobilePane('sections');
      setTimeout(() => {
        searchInputRef.current?.focus();
        searchInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
    }
  }, [focusSearchNonce]);

  // Automatically surface the MaXi-Ai Audio panel when Gemini Live is speaking post-OCR
  useEffect(() => {
    if (welcomePhase === 'speaking') {
      setRightMode('oral');
      setMobilePane('tutor');
    }
  }, [welcomePhase]);

  // Reset per-sheet states when changing sheets
  useEffect(() => {
    setChatMessages(
      (sheet.tutor_conversation || [])
        .filter((e) => e.source === 'chat')
        .map((e) => ({ id: e.id, role: e.role, text: e.text, timestamp: e.timestamp }))
    );
    setChatError(null);
    setSelectedPartId(null);
    setHighlightedLineIndex(null);
    setSearchQuery('');
    setManualCandidate(null);
    setDismissedQuery(null);
    setIsEditingFullOcr(false);
    setEditingLineIndex(null);
    setActiveToolLineIndex(null);
    setSelectedOcrRange(null);
    setPartWrittenExplanation('');
    setPartExplainError(null);
    setIsExplainingPart(false);
    setLocalDeepBreakdown(sheet.ai_course_explanation || '');
    setDeepBreakdownError(null);
    setIsDeepBreakingDown(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet.id]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages]);

  useEffect(() => {
    if (liveScrollRef.current) {
      liveScrollRef.current.scrollTop = liveScrollRef.current.scrollHeight;
    }
  }, [liveTranscripts]);

  // STRICT OCR RULE: Markers, outline & passages come ONLY from the notebook's verbatim OCR (ocr_transcript),
  // NEVER from AI-generated explanations ("Explication intégrale & approfondie du cours" / cours_detaille).
  const hasExactOcr = Boolean(sheet.ocr_transcript && sheet.ocr_transcript.trim());
  const sourceText = useMemo(() => (sheet.ocr_transcript || '').trim(), [sheet.ocr_transcript]);

  const extractVerbatimOcrFromPhotos = useCallback(async () => {
    const imgs = sheetRef.current.savedImages || [];
    if (imgs.length === 0 || isExtractingOcr) return;

    setIsExtractingOcr(true);
    setOcrExtractError(null);
    setOcrExtractProgress(
      isFr
        ? `Préparation de l'OCR mot pour mot (${imgs.length} photo(s))...`
        : `Preparing verbatim OCR (${imgs.length} photo(s))...`
    );

    try {
      const CHUNK_SIZE = 2;
      const orderedTranscripts: string[] = [];

      for (let i = 0; i < imgs.length; i += CHUNK_SIZE) {
        const chunk = imgs.slice(i, i + CHUNK_SIZE);
        const startIdx = i + 1;
        const batchNumber = Math.floor(i / CHUNK_SIZE) + 1;

        setOcrExtractProgress(
          isFr
            ? `Extraction OCR mot pour mot (${Math.min(imgs.length, i + CHUNK_SIZE)} / ${imgs.length} photos)...`
            : `Extracting verbatim OCR (${Math.min(imgs.length, i + CHUNK_SIZE)} / ${imgs.length} photos)...`
        );

        const resp = await fetch('/api/ocr-batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            images: chunk.map((img) => ({
              mimeType: img.mimeType || 'image/jpeg',
              data: img.data.includes(',') ? img.data.split(',')[1] : img.data,
            })),
            textContent: '',
            subjectName: sheetRef.current.subjectName,
            batchNumber,
            isContinuation: i > 0,
            pageOffset: startIdx,
            language,
          }),
        });

        const result = await resp.json().catch(() => null);
        if (!resp.ok || !result?.success) {
          throw new Error(
            result?.error ||
              (isFr
                ? `Échec de l'OCR sur les photos du cours.`
                : `OCR failed on course photos.`)
          );
        }

        const chunkText = String(result.verbatimText || '').trim();
        if (chunkText) {
          orderedTranscripts.push(chunkText);
        }
      }

      const combinedVerbatim = orderedTranscripts.join('\n\n').trim();
      if (!combinedVerbatim) {
        throw new Error(
          isFr
            ? 'Aucun texte lisible extrait des photos du cours.'
            : 'No readable text extracted from the course photos.'
        );
      }

      onUpdateOcrTranscriptRef.current?.(combinedVerbatim);
    } catch (err: any) {
      setOcrExtractError(
        err?.message ||
          (isFr ? "Erreur lors de l'extraction OCR des photos." : 'Error extracting photo OCR.')
      );
    } finally {
      setIsExtractingOcr(false);
      setOcrExtractProgress('');
    }
  }, [isExtractingOcr, isFr, language]);

  // Automatically recover verbatim OCR from stored course photos when opening an existing sheet without ocr_transcript
  useEffect(() => {
    if (
      !hasExactOcr &&
      (sheet.savedImages?.length || 0) > 0 &&
      onUpdateOcrTranscriptRef.current &&
      !autoExtractedIdsRef.current.has(sheet.id)
    ) {
      autoExtractedIdsRef.current.add(sheet.id);
      extractVerbatimOcrFromPhotos();
    }
  }, [sheet.id, hasExactOcr, sheet.savedImages, extractVerbatimOcrFromPhotos]);

  const rawLines = useMemo(() => {
    if (!sourceText) return [];
    let prevUpper: string | null = null;
    const overrides = sheet.ocr_line_overrides;
    return normalizeOcrLinesForStructure(sourceText).map((line, idx) => {
      const overrideMode: OcrLineRedMode = overrides?.[idx] || 'auto';
      const naturalClassified = classifyStructuredLine(line, prevUpper, 'auto');
      const classified =
        overrideMode === 'auto'
          ? naturalClassified
          : classifyStructuredLine(line, prevUpper, overrideMode);
      if (classified.kind === 'upper_alpha' && classified.marker) {
        prevUpper = classified.marker.charAt(0);
      } else if (classified.kind === 'section' || classified.kind === 'roman') {
        prevUpper = null;
      }
      return {
        index: idx,
        overrideMode,
        naturalKind: naturalClassified.kind,
        ...classified,
        raw: line.trim(),
      };
    });
  }, [sourceText, sheet.ocr_line_overrides]);

  const { parts: structuredParts, notations: inlineNotations } = useMemo(
    () => extractOcrStructureAndNotations(sourceText, sheet.ocr_line_overrides),
    [sourceText, sheet.ocr_line_overrides]
  );

  const definitions = useMemo<CourseDefinition[]>(
    () => (sheet.definitions_cahier || []).filter((d) => d && (d.terme?.trim() || d.definition?.trim())),
    [sheet.definitions_cahier]
  );

  const existingFlashcards = sheet.flashcards || [];

  const partCounts = useMemo(() => {
    const headings = structuredParts.filter((p) => OUTLINE_HEADING_KINDS.has(p.kind)).length;
    const apps = structuredParts.filter((p) => p.kind === 'application').length;
    const examples = structuredParts.filter((p) => p.kind === 'example').length;
    const remarksAndReminders = structuredParts.filter(
      (p) => p.kind === 'remark' || p.kind === 'reminder' || p.kind === 'dash_item' || p.kind === 'custom_red'
    ).length;
    const underscoreAndQuotes =
      structuredParts.filter((p) => p.kind === 'underscore_term' || p.kind === 'quoted_term').length +
      inlineNotations.length;
    return {
      headings,
      apps,
      examples,
      appsAndExamples: apps + examples,
      annotations: remarksAndReminders + underscoreAndQuotes,
      total: structuredParts.length,
    };
  }, [structuredParts, inlineNotations]);

  const partByLineIndex = useMemo(() => {
    const map = new Map<number, StructuredCoursePart>();
    structuredParts.forEach((p) => map.set(p.lineIndex, p));
    return map;
  }, [structuredParts]);

  const normalizedSearch = normalizeForCompare(searchQuery);

  const filteredParts = useMemo(() => {
    return structuredParts.filter((part) => {
      if (filterMode === 'structure' && !OUTLINE_HEADING_KINDS.has(part.kind)) {
        return false;
      }
      if (filterMode === 'apps_examples' && part.kind !== 'application' && part.kind !== 'example') {
        return false;
      }
      if (filterMode === 'annotations' && !ANNOTATION_PART_KINDS.has(part.kind)) {
        return false;
      }
      if (!normalizedSearch) return true;
      const haystack = normalizeForCompare(
        `${part.marker} ${part.title} ${part.parentContext} ${part.sectionScopeLines.join(' ')}`
      );
      return haystack.includes(normalizedSearch);
    });
  }, [structuredParts, filterMode, normalizedSearch]);

  const filteredInlineNotations = useMemo<ExtractedOcrNotation[]>(() => {
    if (!normalizedSearch) return inlineNotations;
    return inlineNotations.filter((n) =>
      normalizeForCompare(`${n.term} ${n.fullLine} ${n.parentContext}`).includes(normalizedSearch)
    );
  }, [inlineNotations, normalizedSearch]);

  const filteredCourseLines = useMemo(() => {
    return rawLines.filter((line) => {
      // Never show "Page 1", "Page 2", "--- LOT ---" or "Suite" banners
      if (!line.raw || line.kind === 'lot') return false;
      if (!normalizedSearch) return true;
      return normalizeForCompare(line.raw).includes(normalizedSearch);
    });
  }, [rawLines, normalizedSearch]);

  const selectedPart = useMemo(
    () => structuredParts.find((p) => p.id === selectedPartId) || null,
    [structuredParts, selectedPartId]
  );

  // Unified Live Pop-up Candidates: Definitions -> Inline _Notions & « » -> Structured Markers/Remarques/Rappels -> OCR Lines
  const popupCandidates = useMemo<SearchMatchCandidate[]>(() => {
    if (normalizedSearch.length < 2) return [];
    const results: SearchMatchCandidate[] = [];
    const seen = new Set<string>();

    // 1. Exact notebook definitions
    for (let i = 0; i < definitions.length; i++) {
      const def = definitions[i];
      const hay = normalizeForCompare(`${def.terme || ''} ${def.definition || ''} ${def.remarque_prof || ''}`);
      if (hay.includes(normalizedSearch)) {
        const front = (def.terme || '').trim() || `Notion #${i + 1}`;
        const back = [def.definition?.trim(), def.remarque_prof?.trim()].filter(Boolean).join(' — ');
        const key = normalizeForCompare(front);
        if (back && !seen.has(key)) {
          seen.add(key);
          results.push({
            key: `def-${i}`,
            sourceType: 'definition',
            displayTitle: front,
            displayBody: def.definition?.trim() || '',
            remarque: def.remarque_prof?.trim(),
            suggestedFront: front,
            suggestedBack: back,
          });
        }
      }
    }

    // 2. Inline _Concepts & « Quotes » from the OCR
    for (const n of inlineNotations) {
      const hay = normalizeForCompare(`${n.term} ${n.fullLine} ${n.parentContext}`);
      if (hay.includes(normalizedSearch)) {
        const key = normalizeForCompare(n.term);
        if (!seen.has(key)) {
          seen.add(key);
          const extracted = extractFrontBackFromLine(n.fullLine, n.term);
          results.push({
            key: n.id,
            sourceType: n.kind === 'underscore' ? 'underscore' : 'quote',
            displayTitle: n.kind === 'underscore' ? `_${n.term}` : `« ${n.term} »`,
            displayBody: n.fullLine,
            parentContext: n.parentContext || undefined,
            suggestedFront: n.term,
            suggestedBack:
              extracted.back && normalizeForCompare(extracted.back) !== key
                ? extracted.back
                : n.fullLine,
          });
        }
      }
    }

    // 3. Structured Parts (Sections, Remarques, Rappels, Applications, Exemples, _Terms, Quotes)
    for (const part of structuredParts) {
      const hay = normalizeForCompare(`${part.marker} ${part.title} ${part.bodyLines.join(' ')}`);
      if (hay.includes(normalizedSearch)) {
        const front = part.title ? `${part.marker} ${part.title}` : part.marker;
        const back = part.bodyLines.join(' ') || part.raw;
        const key = normalizeForCompare(front);
        if (!seen.has(key)) {
          seen.add(key);
          const origin: CandidateOriginType =
            part.kind === 'remark'
              ? 'remark'
              : part.kind === 'reminder'
              ? 'reminder'
              : part.kind === 'application'
              ? 'application'
              : part.kind === 'example'
              ? 'example'
              : part.kind === 'underscore_term'
              ? 'underscore'
              : part.kind === 'quoted_term'
              ? 'quote'
              : 'part';
          results.push({
            key: part.id,
            sourceType: origin,
            displayTitle: front,
            displayBody: back,
            parentContext: part.parentContext || undefined,
            suggestedFront: part.kind === 'underscore_term' ? part.marker.replace(/^_+/, '') : front,
            suggestedBack: back,
          });
        }
      }
    }

    // 4. Raw OCR lines
    for (const line of rawLines) {
      if (!line.raw || line.kind === 'lot') continue;
      if (normalizeForCompare(line.raw).includes(normalizedSearch)) {
        const { front, back } = extractFrontBackFromLine(line.raw, searchQuery);
        const key = normalizeForCompare(`${front}::${back.slice(0, 40)}`);
        if (!seen.has(key)) {
          seen.add(key);
          results.push({
            key: `line-${line.index}`,
            sourceType: 'ocr',
            displayTitle: line.marker && line.title ? `${line.marker} ${line.title}` : front,
            displayBody: line.raw,
            suggestedFront: front,
            suggestedBack: back,
          });
        }
      }
    }

    return results.slice(0, 15);
  }, [normalizedSearch, definitions, inlineNotations, structuredParts, rawLines, searchQuery]);

  const isAutoPopupActive =
    Boolean(onAddFlashcard) &&
    normalizedSearch.length >= 2 &&
    popupCandidates.length > 0 &&
    dismissedQuery !== normalizedSearch;

  const isPopupOpen = Boolean(onAddFlashcard) && (manualCandidate !== null || isAutoPopupActive);

  const activeCandidate: SearchMatchCandidate | null = useMemo(() => {
    if (manualCandidate) return manualCandidate;
    if (!isAutoPopupActive || popupCandidates.length === 0) return null;
    const safeIdx = Math.min(matchIndex, popupCandidates.length - 1);
    return popupCandidates[safeIdx] || popupCandidates[0];
  }, [manualCandidate, isAutoPopupActive, popupCandidates, matchIndex]);

  useEffect(() => {
    setMatchIndex(0);
    setManualCandidate(null);
    setPopupFeedback(null);
    if (normalizedSearch.length < 2) {
      setDismissedQuery(null);
    }
  }, [normalizedSearch]);

  useEffect(() => {
    if (activeCandidate) {
      setDraftFront(activeCandidate.suggestedFront);
      setDraftBack(activeCandidate.suggestedBack);
      setPopupFeedback(null);
    }
  }, [activeCandidate?.key]);

  const handleDismissPopup = useCallback(() => {
    setManualCandidate(null);
    if (normalizedSearch.length >= 2) {
      setDismissedQuery(normalizedSearch);
    }
    setPopupFeedback(null);
  }, [normalizedSearch]);

  useEffect(() => {
    if (!isPopupOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleDismissPopup();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPopupOpen, handleDismissPopup]);

  const isCandidateAlreadySaved = useMemo(() => {
    const f = normalizeForCompare(draftFront);
    if (!f) return false;
    return existingFlashcards.some((c) => normalizeForCompare(c.front) === f);
  }, [draftFront, existingFlashcards]);

  const deckCount = existingFlashcards.length;
  const isDeckFull = deckCount >= 30;

  const handleConfirmAddFlashcard = () => {
    if (!onAddFlashcard || !draftFront.trim() || !draftBack.trim()) return;
    const res = onAddFlashcard({
      front: draftFront.trim(),
      back: draftBack.trim(),
    });
    if (res.added) {
      setPopupFeedback({
        type: 'added',
        message: isFr
          ? `Ajoutée aux flashcards (${res.total} / 30) !`
          : `Added to flashcards (${res.total} / 30)!`,
      });
    } else if (res.duplicate) {
      setPopupFeedback({
        type: 'duplicate',
        message: isFr ? 'Cette flashcard existe déjà dans votre paquet.' : 'Already in your flashcards.',
      });
    } else if (res.limitReached) {
      setPopupFeedback({
        type: 'limit',
        message: isFr
          ? 'Limite de 30 flashcards atteinte. Supprimez-en une dans l’onglet Flashcards.'
          : 'Limit of 30 flashcards reached.',
      });
    }
  };

  const handleCopyText = async (text: string, id: string | number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopiedId(id);
        setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  const handleStopPartReading = useCallback(() => {
    stopWelcomeGreeting();
    setReadingPartId(null);
    setReadingPartTranscript('');
  }, []);

  const handleReadPartWithAi = useCallback(
    async (part: StructuredCoursePart) => {
      if (readingPartId === part.id) {
        handleStopPartReading();
        return;
      }
      onDismissWelcome?.();
      setSelectedPartId(part.id);
      setHighlightedLineIndex(part.lineIndex);
      setRightMode('oral');
      setMobilePane('tutor');

      const exactPartText =
        part.sectionScopeLines.length > 0 ? part.sectionScopeLines.join('\n') : part.raw;
      const partLabel = part.redSegment || (part.title ? `${part.marker} ${part.title}` : part.marker);

      setReadingPartId(part.id);
      setReadingPartTranscript('');
      setPartWrittenExplanation('');
      setPartExplainError(null);
      setIsExplainingPart(true);
      const reqId = ++partExplainRequestIdRef.current;

      playPartVerbatimAudio(sheetRef.current, partLabel, exactPartText, language, {
        onTranscriptUpdate: (t) => setReadingPartTranscript(t),
        onEnd: () => {
          setReadingPartId((curr) => (curr === part.id ? null : curr));
        },
      });

      try {
        const resp = await fetch('/api/explain-part', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            language,
            partTitle: partLabel,
            exactPartText,
            subjectName: sheetRef.current.subjectName,
            parentContext: part.parentContext,
          }),
        });
        const json = await resp.json().catch(() => null);
        if (partExplainRequestIdRef.current !== reqId) return;
        if (resp.ok && json?.success && json?.explanation) {
          setPartWrittenExplanation(json.explanation);
        } else {
          setPartExplainError(
            json?.error ||
              (isFr
                ? 'Impossible de générer l’explication écrite ciblée.'
                : 'Unable to generate targeted written explanation.')
          );
        }
      } catch (err: any) {
        if (partExplainRequestIdRef.current !== reqId) return;
        setPartExplainError(
          err?.message || (isFr ? 'Erreur réseau lors de l’explication.' : 'Network error.')
        );
      } finally {
        if (partExplainRequestIdRef.current === reqId) {
          setIsExplainingPart(false);
        }
      }
    },
    [readingPartId, handleStopPartReading, onDismissWelcome, language, isFr]
  );

  const handleDeepBreakdown = useCallback(
    async (forceRegenerate = false) => {
      setRightMode('deep');
      setMobilePane('tutor');

      const existing = (localDeepBreakdown || sheetRef.current.ai_course_explanation || '').trim();
      if (!forceRegenerate && existing) {
        return;
      }
      if (isDeepBreakingDown) return;

      setIsDeepBreakingDown(true);
      setDeepBreakdownError(null);

      try {
        const current = sheetRef.current;
        const resp = await fetch('/api/deep-course-breakdown', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            language,
            sheetContext: {
              ...buildSheetContextPayload(current),
              ocr_transcript: current.ocr_transcript,
            },
          }),
        });
        const json = await resp.json().catch(() => null);
        if (!resp.ok || !json?.success || !json?.deepBreakdown) {
          throw new Error(
            json?.error ||
              (isFr
                ? 'Erreur lors du décorticage en profondeur.'
                : 'Failed to analyze lesson in depth.')
          );
        }
        setLocalDeepBreakdown(json.deepBreakdown);
        onUpdateAiCourseExplanationRef.current?.(json.deepBreakdown);
      } catch (err: any) {
        setDeepBreakdownError(
          err?.message ||
            (isFr ? 'Impossible de décortiquer le cours en profondeur.' : 'Deep breakdown failed.')
        );
      } finally {
        setIsDeepBreakingDown(false);
      }
    },
    [isDeepBreakingDown, language, isFr, localDeepBreakdown]
  );

  const handleSelectPart = (part: StructuredCoursePart) => {
    setSelectedPartId(part.id);
    setHighlightedLineIndex(part.lineIndex);
    setTimeout(() => {
      lineRefs.current[part.lineIndex]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);

    if (isLiveRunning) {
      const label = part.redSegment || (part.title ? `${part.marker} ${part.title}` : part.marker);
      const exactPartText =
        part.sectionScopeLines.length > 0 ? part.sectionScopeLines.join('\n') : part.raw;
      sendContextUpdate({
        area: 'sheet',
        label,
        promptSeed: isFr
          ? `L'élève vient de cliquer sur « ${label} »${
              part.parentContext ? ` (situé dans : ${part.parentContext})` : ''
            }. Voici le texte exact de cette partie jusqu'à sa dernière ligne :\n${exactPartText}`
          : `The student selected "${label}". Exact section text:\n${exactPartText}`,
      });
    }
  };

  const handleJumpToLine = (lineIndex: number) => {
    setHighlightedLineIndex(lineIndex);
    setTimeout(() => {
      lineRefs.current[lineIndex]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const handleOpenFlashcardFromPart = (part: StructuredCoursePart) => {
    const rawFront =
      part.redSegment || (part.title ? `${part.marker} ${part.title}` : part.marker);
    const { front, back } = buildPassageFlashcard(part, part.raw);
    const origin: CandidateOriginType =
      part.kind === 'remark'
        ? 'remark'
        : part.kind === 'reminder'
        ? 'reminder'
        : part.kind === 'application'
        ? 'application'
        : part.kind === 'example'
        ? 'example'
        : part.kind === 'underscore_term'
        ? 'underscore'
        : part.kind === 'quoted_term'
        ? 'quote'
        : 'part';

    setManualCandidate({
      key: `manual-${part.id}-${Date.now()}`,
      sourceType: origin,
      displayTitle: front || rawFront,
      displayBody: back,
      parentContext: part.parentContext || undefined,
      suggestedFront: front,
      suggestedBack: back,
    });
  };

  const handleOpenFlashcardFromNotation = (n: ExtractedOcrNotation) => {
    const extracted = extractFrontBackFromLine(n.fullLine, n.term);
    setManualCandidate({
      key: `manual-not-${n.id}-${Date.now()}`,
      sourceType: n.kind === 'underscore' ? 'underscore' : 'quote',
      displayTitle: n.kind === 'underscore' ? `_${n.term}` : `« ${n.term} »`,
      displayBody: n.fullLine,
      parentContext: n.parentContext || undefined,
      suggestedFront: n.term,
      suggestedBack:
        extracted.back && normalizeForCompare(extracted.back) !== normalizeForCompare(n.term)
          ? extracted.back
          : n.fullLine,
    });
  };

  const handleDownloadPdf = async () => {
    setIsDownloadingPdf(true);
    try {
      const ok = await exportSheetToPdf(sheet, language);
      if (!ok) {
        downloadCleanPrintableHtml(sheet, language);
      }
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const persistChatMessages = useCallback((nextChat: ChatMessage[]) => {
    if (!onUpdateConversationRef.current) return;
    const existingLive = (sheetRef.current.tutor_conversation || []).filter(
      (e) => e.source === 'live'
    );
    const chatEntries: TutorConversationEntry[] = nextChat
      .filter((m) => m.text.trim().length > 0)
      .map((m) => ({
        id: m.id,
        role: m.role,
        source: 'chat' as const,
        text: m.text.trim(),
        timestamp: m.timestamp,
      }));
    const combined = [...chatEntries, ...existingLive].sort((a, b) => a.timestamp - b.timestamp);
    onUpdateConversationRef.current(combined);
  }, []);

  const handleAskQuestion = async (customQuestion?: string) => {
    const q = (customQuestion ?? questionInput).trim();
    if (!q || isStreamingChat) return;

    setChatError(null);
    setQuestionInput('');
    setRightMode('chat');
    setMobilePane('tutor');

    const now = Date.now();
    const userMsg: ChatMessage = {
      id: `user-${now}`,
      role: 'user',
      text: q,
      timestamp: now,
    };
    const modelMsgId = `model-${now + 1}`;
    const placeholderModelMsg: ChatMessage = {
      id: modelMsgId,
      role: 'model',
      text: '',
      timestamp: now + 1,
    };

    const historyPayload = chatMessages.map((m) => ({
      role: m.role,
      text: m.text,
    }));

    const baseMessages = [...chatMessages];
    setChatMessages([...baseMessages, userMsg, placeholderModelMsg]);
    setIsStreamingChat(true);

    try {
      const response = await fetch('/api/ask-fiche', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          history: historyPayload,
          sheetContext: buildSheetContextPayload(sheet),
          language,
        }),
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.error || (isFr ? 'Erreur serveur.' : 'Server error.'));
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error(isFr ? 'Flux de réponse indisponible.' : 'Response stream unavailable.');
      }

      const decoder = new TextDecoder();
      let buffer = '';
      let accumulatedAnswer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const evt of events) {
          const line = evt.trim();
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          try {
            const parsed = JSON.parse(jsonStr);
            if (parsed.error) throw new Error(parsed.error);
            if (parsed.text) {
              accumulatedAnswer += parsed.text;
              setChatMessages((prev) =>
                prev.map((m) => (m.id === modelMsgId ? { ...m, text: m.text + parsed.text } : m))
              );
            }
          } catch (innerErr: any) {
            if (innerErr?.message && !jsonStr.startsWith('{')) continue;
            if (innerErr?.message) throw innerErr;
          }
        }
      }

      const finalMessages: ChatMessage[] = [
        ...baseMessages,
        userMsg,
        { ...placeholderModelMsg, text: accumulatedAnswer },
      ];
      setChatMessages(finalMessages);
      persistChatMessages(finalMessages);
    } catch (err: any) {
      setChatError(
        err?.message || (isFr ? 'Erreur de communication avec l’IA.' : 'AI communication error.')
      );
      setChatMessages((prev) => prev.filter((m) => m.id !== modelMsgId || m.text.length > 0));
    } finally {
      setIsStreamingChat(false);
    }
  };

  const handleClearChat = () => {
    setChatMessages([]);
    setChatError(null);
    persistChatMessages([]);
  };

  const handleLaunchLiveForPart = (label: string, seedText: string) => {
    setRightMode('live');
    setMobilePane('tutor');
    const focus: LiveStudyFocusContext = {
      area: 'sheet',
      label,
      promptSeed: seedText,
    };
    startLiveWithFocus(focus, false);
  };

  const handleSendLiveText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveTextPrompt.trim()) return;
    if (sendTextToLive(liveTextPrompt)) {
      setLiveTextPrompt('');
    }
  };

  // --- Verbatim OCR Selection Capture & Editing / Red / Full-Line Handlers ---
  const captureOcrSelection = useCallback(() => {
    const container = ocrLinesContainerRef.current;
    if (!container || typeof window === 'undefined') return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;

    const range = sel.getRangeAt(0);
    if (!container.contains(range.commonAncestorContainer)) return;

    const lineElements = container.querySelectorAll<HTMLElement>('[data-ocr-line-index]');
    const perLineTexts: Array<{ lineIndex: number; text: string }> = [];

    lineElements.forEach((el) => {
      if (!range.intersectsNode(el)) return;
      const idxAttr = el.getAttribute('data-ocr-line-index');
      if (idxAttr === null) return;
      const lineIndex = Number(idxAttr);
      if (!Number.isInteger(lineIndex)) return;

      const sub = document.createRange();
      sub.selectNodeContents(el);
      if (range.compareBoundaryPoints(Range.START_TO_START, sub) > 0) {
        sub.setStart(range.startContainer, range.startOffset);
      }
      if (range.compareBoundaryPoints(Range.END_TO_END, sub) < 0) {
        sub.setEnd(range.endContainer, range.endOffset);
      }
      const snippet = sub.toString().trim();
      if (snippet) {
        perLineTexts.push({ lineIndex, text: snippet });
      }
    });

    if (perLineTexts.length === 0) return;
    const fullText = perLineTexts.map((item) => item.text).join('\n');
    const previewOneLine = perLineTexts.map((item) => item.text).join(' ');
    const preview =
      previewOneLine.length > 52 ? `${previewOneLine.slice(0, 49).trim()}...` : previewOneLine;
    setSelectedOcrRange({ preview, fullText, perLineTexts });
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined' || isEditingFullOcr) return;
    const handleSelectionChange = () => {
      const sel = window.getSelection();
      const container = ocrLinesContainerRef.current;
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
        return;
      }
      if (container && container.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        captureOcrSelection();
      }
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => document.removeEventListener('selectionchange', handleSelectionChange);
  }, [captureOcrSelection, isEditingFullOcr]);

  const clearSelectionRange = () => {
    setSelectedOcrRange(null);
    if (typeof window !== 'undefined') {
      window.getSelection()?.removeAllRanges();
    }
  };

  const handleAddFlashcardFromSelection = () => {
    if (!selectedOcrRange || !onAddFlashcard) return;
    const selectedText = selectedOcrRange.fullText.trim();
    if (!selectedText) return;

    const firstLineIdx = selectedOcrRange.perLineTexts[0]?.lineIndex;
    let enclosingPart: StructuredCoursePart | undefined;
    if (typeof firstLineIdx === 'number') {
      for (const p of structuredParts) {
        if (p.lineIndex <= firstLineIdx && p.endLineIndex >= firstLineIdx) {
          enclosingPart = p;
        }
      }
    }

    let front = '';
    let back = selectedText;
    const colonIdx = selectedText.indexOf(':');
    if (colonIdx > 2 && colonIdx <= 85 && !selectedText.slice(0, colonIdx).includes('\n')) {
      const left = selectedText.slice(0, colonIdx).trim().replace(/^[-•*_]+\s*/, '');
      const right = selectedText.slice(colonIdx + 1).trim();
      if (left && right) {
        front = left;
        back = right;
      }
    }

    if (!front) {
      if (enclosingPart) {
        front = buildPassageFlashcard(enclosingPart, selectedText).front;
      } else {
        front = isFr ? 'Extrait du cours' : 'Course excerpt';
      }
    }

    setManualCandidate({
      key: `selection-fc-${Date.now()}`,
      sourceType: 'ocr',
      displayTitle: front,
      displayBody: back,
      parentContext: enclosingPart?.parentContext || undefined,
      suggestedFront: front,
      suggestedBack: back,
    });
    clearSelectionRange();
  };

  const handleOpenFullOcrEdit = () => {
    setDraftFullOcr(sheet.ocr_transcript || '');
    setEditingLineIndex(null);
    setSelectedOcrRange(null);
    setIsEditingFullOcr(true);
  };

  const handleSaveFullOcrEdit = () => {
    onUpdateOcrTranscript?.(draftFullOcr);
    setIsEditingFullOcr(false);
  };

  const handleStartLineEdit = (lineIndex: number, currentRaw: string) => {
    setIsEditingFullOcr(false);
    setSelectedOcrRange(null);
    setEditingLineIndex(lineIndex);
    setDraftLineText(currentRaw);
    setActiveToolLineIndex(lineIndex);
  };

  const handleSaveLineEdit = (lineIndex: number) => {
    if (!onUpdateOcrTranscript) return;
    const allLines = normalizeOcrLinesForStructure(sourceText);
    if (lineIndex < 0 || lineIndex >= allLines.length) {
      setEditingLineIndex(null);
      return;
    }
    const replacementLines = draftLineText.split(/\r?\n/);
    allLines.splice(lineIndex, 1, ...replacementLines);
    onUpdateOcrTranscript(allLines.join('\n'));
    setEditingLineIndex(null);
  };

  const handleSetLineOverride = (lineIndex: number, mode: OcrLineRedMode) => {
    if (!onUpdateOcrLineOverrides) return;
    const next: Record<number, OcrLineRedMode> = { ...(sheet.ocr_line_overrides || {}) };
    if (mode === 'auto') {
      delete next[lineIndex];
    } else {
      next[lineIndex] = mode;
    }
    onUpdateOcrLineOverrides(next);
  };

  const handleApplyRedToSelection = () => {
    if (!selectedOcrRange || !onUpdateOcrRedPhrases) return;
    const next: Record<number, string[]> = { ...(sheet.ocr_red_phrases || {}) };
    const allAlreadyRed = selectedOcrRange.perLineTexts.every(({ lineIndex, text }) =>
      (next[lineIndex] || []).includes(text)
    );

    selectedOcrRange.perLineTexts.forEach(({ lineIndex, text }) => {
      const current = [...(next[lineIndex] || [])];
      if (allAlreadyRed) {
        const filtered = current.filter((p) => p !== text);
        if (filtered.length > 0) {
          next[lineIndex] = filtered;
        } else {
          delete next[lineIndex];
        }
      } else if (!current.includes(text)) {
        next[lineIndex] = [...current, text];
      }
    });

    onUpdateOcrRedPhrases(next);
    clearSelectionRange();
  };

  const handleToggleRedLine = (
    lineIndex: number,
    naturalKind: StructuredPartKind | 'lot' | 'body',
    currentOverride: OcrLineRedMode,
    isCurrentlyHeading: boolean
  ) => {
    if (selectedOcrRange && selectedOcrRange.perLineTexts.some((p) => p.lineIndex === lineIndex)) {
      handleApplyRedToSelection();
      return;
    }
    const existingPhrases = sheet.ocr_red_phrases?.[lineIndex] || [];
    if (existingPhrases.length > 0 && onUpdateOcrRedPhrases && currentOverride !== 'marker_before_colon') {
      const next = { ...(sheet.ocr_red_phrases || {}) };
      delete next[lineIndex];
      onUpdateOcrRedPhrases(next);
      return;
    }
    if (currentOverride === 'marker_before_colon') {
      handleSetLineOverride(lineIndex, 'auto');
      return;
    }
    if (currentOverride === 'normal') {
      handleSetLineOverride(lineIndex, 'auto');
      return;
    }
    if (isCurrentlyHeading && naturalKind !== 'body' && naturalKind !== 'lot') {
      handleSetLineOverride(lineIndex, 'normal');
      return;
    }
    handleSetLineOverride(lineIndex, 'marker_before_colon');
  };

  const contextualQuickPrompts = useMemo(() => {
    if (selectedPart) {
      const partName = selectedPart.title
        ? `${selectedPart.marker} ${selectedPart.title}`
        : selectedPart.marker;
      return isFr
        ? [
            `Explique simplement : ${partName}`,
            `Pose-moi une question SQ3R curieuse sur « ${partName} »`,
            `Défie-moi façon Pyramide de Bloom sur « ${partName} »`,
            `Quels pièges sur cette partie ?`,
          ]
        : [
            `Explain simply: ${partName}`,
            `Ask me a curious SQ3R question on "${partName}"`,
            `Challenge me with Bloom's Pyramid on "${partName}"`,
            `What exam traps apply to this part?`,
          ];
    }
    if (searchQuery.trim().length >= 2) {
      return isFr
        ? [
            `Explique « ${searchQuery.trim()} » dans le cours`,
            `Pose-moi une question SQ3R sur « ${searchQuery.trim()} »`,
            `Défi Bloom sur « ${searchQuery.trim()} »`,
          ]
        : [
            `Explain "${searchQuery.trim()}" from the course`,
            `Ask me an SQ3R question on "${searchQuery.trim()}"`,
            `Bloom challenge on "${searchQuery.trim()}"`,
          ];
    }
    return isFr
      ? [
          `Pose-moi une question SQ3R curieuse sur ce cours (sans me donner la réponse)`,
          `Interroge-moi façon Pyramide de Bloom (Appliquer → Créer)`,
          `Résume le plan complet du cours`,
        ]
      : [
          `Ask me a curious SQ3R question on this lesson (without giving the answer)`,
          `Challenge me using Bloom's Pyramid (Apply → Create)`,
          `Summarize the complete course outline`,
        ];
  }, [selectedPart, searchQuery, isFr]);

  const getPartClassLabel = (kind: StructuredPartKind) => {
    switch (kind) {
      case 'section':
        return 'Section';
      case 'intro':
        return 'Intro';
      case 'roman':
        return isFr ? 'Grand Romain' : 'Roman';
      case 'upper_alpha':
        return isFr ? 'Grand (A–Z)' : 'Upper (A–Z)';
      case 'arabic':
        return isFr ? 'Petit (1–9)' : 'Num (1–9)';
      case 'lower_alpha':
        return isFr ? 'Petit (a–z)' : 'Lower (a–z)';
      case 'mixed_sub':
        return isFr ? 'Sous-partie' : 'Sub-item';
      case 'application':
        return 'Application';
      case 'example':
        return isFr ? 'Exemple' : 'Example';
      case 'remark':
        return isFr ? 'Remarque' : 'Remark';
      case 'reminder':
        return isFr ? 'Rappel' : 'Reminder';
      case 'dash_item':
        return isFr ? 'Tiret (-)' : 'Dash (-)';
      case 'underscore_term':
        return '_Notion';
      case 'quoted_term':
        return '« Citation »';
      case 'custom_red':
        return isFr ? 'Marqueur perso' : 'Custom red';
    }
  };

  const getOriginLabel = (origin: CandidateOriginType) => {
    switch (origin) {
      case 'definition':
        return isFr ? 'Définition du cahier' : 'Notebook definition';
      case 'underscore':
        return isFr ? 'Notion soulignée (_)' : 'Underlined concept (_)';
      case 'quote':
        return isFr ? 'Terme entre guillemets (« » / ")' : 'Quoted term (« » / ")';
      case 'remark':
        return isFr ? 'Remarque du cahier' : 'Notebook remark';
      case 'reminder':
        return isFr ? 'Rappel du cahier' : 'Notebook reminder';
      case 'application':
        return isFr ? 'Application du cours' : 'Course application';
      case 'example':
        return isFr ? 'Exemple du cours' : 'Course example';
      case 'part':
        return isFr ? 'Partie du plan OCR' : 'OCR outline section';
      case 'ocr':
        return isFr ? 'Passage OCR du cahier' : 'Notebook OCR passage';
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-5 space-y-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/55 dark:border-white/10 no-print">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToSheet}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl liquid-glass-btn text-xs font-semibold text-[#181A1F] dark:text-[#F1F3F5] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{isFr ? 'Retour à la fiche' : 'Back to sheet'}</span>
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              <span className="font-semibold" style={{ color: subjectTheme.accentColor }}>
                {sheet.subjectName}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {isFr ? `Chapitre ${sheet.chapterNumber || 1}` : `Chapter ${sheet.chapterNumber || 1}`}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {partCounts.headings} {isFr ? 'parties' : 'parts'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {partCounts.appsAndExamples} {isFr ? 'app/ex' : 'app/ex'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {partCounts.annotations} {isFr ? 'remarques / _notions / «»' : 'notes / _terms / «»'}
              </span>
            </div>
            <h1 className="font-serif text-lg sm:text-xl font-bold text-[#181A1F] dark:text-[#F1F3F5] truncate">
              MaXi-Ai — {sheet.title}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleDeepBreakdown(false)}
            disabled={isDeepBreakingDown}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl liquid-glass-btn text-[#14532D] dark:text-[#DCFCE7] text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            {isDeepBreakingDown ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-[#EAB308]" />
            )}
            <span>{isFr ? 'Décortiquer en profondeur' : 'Deep Breakdown'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isDownloadingPdf}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#166534]/92 hover:bg-[#14532D] text-white text-xs font-semibold shadow-sm transition-all whitespace-nowrap cursor-pointer disabled:opacity-60 ring-1 ring-white/25 backdrop-blur-md"
          >
            {isDownloadingPdf ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 text-[#FACC15]" />
            )}
            <span>{isFr ? 'Télécharger PDF' : 'Download PDF'}</span>
          </button>
        </div>
      </div>

      {/* Mobile 2-Pane Switcher: Sections & Recherche OCR vs Tuteur IA */}
      <div className="flex lg:hidden items-center gap-1 p-1 rounded-2xl liquid-glass-surface no-print">
        <button
          type="button"
          onClick={() => setMobilePane('sections')}
          className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            mobilePane === 'sections'
              ? 'bg-white/85 dark:bg-white/15 text-[#166534] dark:text-[#86EFAC] shadow-xs'
              : 'text-[#6B7280] dark:text-[#9CA3AF]'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>{isFr ? 'Sections & Recherche OCR' : 'Sections & OCR Search'}</span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('tutor')}
          className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            mobilePane === 'tutor'
              ? 'bg-white/85 dark:bg-white/15 text-[#166534] dark:text-[#86EFAC] shadow-xs'
              : 'text-[#6B7280] dark:text-[#9CA3AF]'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>{isFr ? 'Tuteur IA' : 'AI Tutor'}</span>
        </button>
      </div>

      {/* TWO-PANEL WORKSPACE: LEFT = SECTIONS + UNIFIED OCR SEARCH | RIGHT = PERSISTENT TUTEUR IA */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_390px] xl:grid-cols-[minmax(0,1fr)_430px] gap-5 items-start">
        {/* ================================================================ */}
        {/* PANEL 1 (LEFT / MAIN): STRUCTURED OCR SECTIONS & UNIFIED SEARCH  */}
        {/* ================================================================ */}
        <section
          className={`${
            mobilePane === 'sections' ? 'block' : 'hidden'
          } lg:block space-y-4 min-w-0`}
        >
          {/* Search & Filter Toolbar */}
          <div className="liquid-glass-card rounded-[26px] p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="font-serif text-base sm:text-lg font-bold text-[#1E1E1C] dark:text-[#ECEBE6] flex items-center gap-2">
                  <FileSearch className="w-4 h-4 text-[#166534] dark:text-[#86EFAC] shrink-0" />
                  <span>
                    {isFr
                      ? 'Sections du cahier & Recherche dans l’OCR'
                      : 'Notebook Sections & OCR Word Search'}
                  </span>
                </h2>
                <p className="text-[11px] text-[#66665F] dark:text-[#A3A29B]">
                  {hasExactOcr
                    ? isFr
                      ? `Texte mot pour mot du cahier (${rawLines.filter((l) => l.raw).length} lignes OCR) · ${definitions.length} définition(s) · Tape 2+ lettres pour le pop-up Flashcard`
                      : `Verbatim notebook OCR (${rawLines.filter((l) => l.raw).length} lines) · Type 2+ chars for Flashcard pop-up`
                    : (sheet.savedImages?.length || 0) > 0
                    ? isFr
                      ? `Aucune transcription OCR enregistrée — extraction mot pour mot depuis vos ${sheet.savedImages?.length} photo(s) en ordre strict.`
                      : `No OCR transcript saved yet — extracting word-for-word from your ${sheet.savedImages?.length} photo(s).`
                    : isFr
                    ? 'Aucun texte OCR mot pour mot disponible sur cette fiche (les explications générées par l’IA ne sont pas affichées ici).'
                    : 'No verbatim notebook OCR on this sheet (AI explanations are excluded here).'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onAddFlashcard && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-bold tabular-nums bg-[#FAF9F5] dark:bg-[#1B1B19] border border-[#E7E5DC] dark:border-[#2D2D29] text-[#166534] dark:text-[#86EFAC]">
                    <Layers className="w-3.5 h-3.5" />
                    <span>{deckCount} / 30</span>
                  </span>
                )}
                {(sheet.savedImages?.length || 0) > 0 && onUpdateOcrTranscript && (
                  <button
                    type="button"
                    onClick={extractVerbatimOcrFromPhotos}
                    disabled={isExtractingOcr}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#166534]/35 dark:border-[#86EFAC]/35 bg-[#166534]/10 dark:bg-[#166534]/25 hover:bg-[#166534] hover:text-white text-xs font-semibold text-[#166534] dark:text-[#86EFAC] transition-colors cursor-pointer disabled:opacity-50"
                    title={
                      isFr
                        ? 'Prélever et combiner mot pour mot chaque photo dans l’ordre'
                        : 'Extract and combine verbatim OCR from each photo in order'
                    }
                  >
                    {isExtractingOcr ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ScanText className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {hasExactOcr
                        ? isFr
                          ? `Re-scanner l’OCR (${sheet.savedImages?.length} photos)`
                          : `Re-scan OCR (${sheet.savedImages?.length})`
                        : isFr
                        ? `Extraire l’OCR (${sheet.savedImages?.length} photos)`
                        : `Extract OCR (${sheet.savedImages?.length})`}
                    </span>
                  </button>
                )}
                {sourceText && (
                  <button
                    type="button"
                    onClick={() => handleCopyText(sourceText, 'copy-entire-ocr')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D5D3CA] dark:border-[#383733] bg-[#FAF9F5] dark:bg-[#1B1B19] hover:bg-[#EFECE4] dark:hover:bg-[#2A2825] text-xs font-semibold text-[#1E1E1C] dark:text-[#ECEBE6] transition-colors cursor-pointer"
                  >
                    {copiedId === 'copy-entire-ocr' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700 dark:text-emerald-300">
                          {isFr ? 'OCR copié !' : 'OCR copied!'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{isFr ? 'Tout copier' : 'Copy all'}</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {isExtractingOcr && (
              <div className="p-3 rounded-xl bg-[#166534]/10 dark:bg-[#166534]/25 border border-[#166534]/30 text-xs font-semibold text-[#14532D] dark:text-[#DCFCE7] flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>{ocrExtractProgress}</span>
              </div>
            )}

            {ocrExtractError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-2">
                <span>{ocrExtractError}</span>
                <button
                  type="button"
                  onClick={extractVerbatimOcrFromPhotos}
                  className="px-2.5 py-1 rounded-lg bg-rose-700 text-white font-semibold shrink-0 cursor-pointer"
                >
                  {isFr ? 'Réessayer' : 'Retry'}
                </button>
              </div>
            )}

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-[#8C8B82] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setManualCandidate(null);
                  setDismissedQuery(null);
                }}
                placeholder={
                  isFr
                    ? 'Tape un mot, _terme, « citation », Remarque, Rappelle, Section, IV, Application... → pop-up Flashcard auto'
                    : 'Search a word, _term, « quote », Remark, Reminder, Section, Application... → Flashcard pop-up'
                }
                aria-label={isFr ? 'Rechercher un mot ou une définition dans l’OCR du cahier' : 'Search notebook OCR'}
                className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-[#D5D3CA] dark:border-[#383733] bg-[#FAF9F5] dark:bg-[#1B1B19] text-xs sm:text-sm text-[#1E1E1C] dark:text-[#ECEBE6] placeholder-[#8C8B82] focus:outline-none focus:ring-2 focus:ring-[#166534]/40"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setManualCandidate(null);
                    setDismissedQuery(null);
                  }}
                  aria-label={isFr ? 'Effacer la recherche' : 'Clear search'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#8C8B82] hover:text-[#1E1E1C] dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Filter Buttons */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {
                    id: 'ocr',
                    label: isFr
                      ? `Texte OCR complet (${filteredCourseLines.length})`
                      : `Full OCR Text (${filteredCourseLines.length})`,
                  },
                  {
                    id: 'all',
                    label: isFr ? `Tout (${structuredParts.length})` : `All (${structuredParts.length})`,
                  },
                  {
                    id: 'structure',
                    label: isFr
                      ? `Plan : Section, Intro, I..IV, A..D, 1..3, a..d (${partCounts.headings})`
                      : `Outline (${partCounts.headings})`,
                  },
                  {
                    id: 'apps_examples',
                    label: isFr
                      ? `Applications & Exemples (${partCounts.appsAndExamples})`
                      : `Applications & Examples (${partCounts.appsAndExamples})`,
                  },
                  {
                    id: 'annotations',
                    label: isFr
                      ? `Remarques, Rappels, _Notions & « » (${partCounts.annotations})`
                      : `Remarks, Reminders, _Terms & « » (${partCounts.annotations})`,
                  },
                ] as Array<{ id: SectionFilterMode; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    filterMode === tab.id
                      ? 'bg-[#166534] text-white'
                      : 'bg-[#F5F4EE] dark:bg-[#2A2926] text-[#55554F] dark:text-[#C5C4BC] hover:bg-[#ECE9DF] dark:hover:bg-[#33322E]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* LIVE KEYSTROKE POP-UP (Upgraded from OcrSearchPanel) */}
            {isPopupOpen && activeCandidate && (
              <div
                role="dialog"
                aria-label={isFr ? 'Ajouter cette correspondance aux flashcards' : 'Add match to flashcards'}
                className="liquid-glass-dynamic rounded-[24px] p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#166534]/20 dark:border-[#86EFAC]/20">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-[#166534] text-white flex items-center justify-center shrink-0">
                      <Sparkles className="w-4 h-4 text-[#FACC15]" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-[#14532D] dark:text-[#DCFCE7]">
                        {isFr
                          ? 'Correspondance trouvée — Ajouter aux flashcards ?'
                          : 'Match found — Add to flashcards?'}
                      </p>
                      <p className="text-[11px] font-mono text-[#166534] dark:text-[#86EFAC] flex flex-wrap items-center gap-1.5">
                        <span>{getOriginLabel(activeCandidate.sourceType)}</span>
                        {activeCandidate.parentContext && (
                          <>
                            <span>·</span>
                            <span className="font-semibold">
                              {isFr ? 'Dans :' : 'In:'} {activeCandidate.parentContext}
                            </span>
                          </>
                        )}
                        <span>·</span>
                        <span className="tabular-nums font-bold">{deckCount} / 30</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!manualCandidate && popupCandidates.length > 1 && (
                      <div className="flex items-center gap-1 mr-1">
                        <button
                          type="button"
                          onClick={() =>
                            setMatchIndex((i) => (i - 1 + popupCandidates.length) % popupCandidates.length)
                          }
                          className="p-1 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] bg-white dark:bg-[#22221F] hover:bg-[#EFECE4] cursor-pointer"
                          title={isFr ? 'Correspondance précédente' : 'Previous match'}
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-[11px] font-mono tabular-nums px-1 text-[#5A5952] dark:text-[#A3A29B]">
                          {Math.min(matchIndex + 1, popupCandidates.length)} / {popupCandidates.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => setMatchIndex((i) => (i + 1) % popupCandidates.length)}
                          className="p-1 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] bg-white dark:bg-[#22221F] hover:bg-[#EFECE4] cursor-pointer"
                          title={isFr ? 'Correspondance suivante' : 'Next match'}
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={handleDismissPopup}
                      className="p-1.5 rounded-lg text-[#5A5952] dark:text-[#A3A29B] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      aria-label={isFr ? 'Fermer' : 'Dismiss'}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Highlighted Source Preview */}
                <div className="p-3 rounded-xl bg-white dark:bg-[#1E1E1C] border border-[#E7E5DC] dark:border-[#2D2D29] text-xs leading-relaxed space-y-1">
                  <p className="font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                    {renderSearchMarks(activeCandidate.displayTitle, searchQuery)}
                  </p>
                  {activeCandidate.displayBody !== activeCandidate.displayTitle && (
                    <p className="text-[#33332E] dark:text-[#D5D3CA]">
                      {renderOcrLineContent(activeCandidate.displayBody, searchQuery)}
                    </p>
                  )}
                  {activeCandidate.remarque && (
                    <p className="text-[11px] italic text-[#66665F] dark:text-[#A3A29B]">
                      {renderSearchMarks(activeCandidate.remarque, searchQuery)}
                    </p>
                  )}
                </div>

                {/* Editable Recto / Verso */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-mono uppercase tracking-wider font-bold text-[#5A5952] dark:text-[#A3A29B] mb-1">
                      {isFr ? 'Recto (Notion / Mot clé)' : 'Front (Term / Prompt)'}
                    </label>
                    <input
                      type="text"
                      value={draftFront}
                      onChange={(e) => setDraftFront(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] bg-white dark:bg-[#22221F] text-xs font-semibold text-[#1E1E1C] dark:text-[#ECEBE6] focus:outline-none focus:ring-1 focus:ring-[#166534]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase tracking-wider font-bold text-[#5A5952] dark:text-[#A3A29B] mb-1">
                      {isFr ? 'Verso (Définition du cahier)' : 'Back (Notebook definition)'}
                    </label>
                    <textarea
                      rows={2}
                      value={draftBack}
                      onChange={(e) => setDraftBack(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] bg-white dark:bg-[#22221F] text-xs text-[#1E1E1C] dark:text-[#ECEBE6] focus:outline-none focus:ring-1 focus:ring-[#166534] resize-y"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="text-xs font-medium">
                    {popupFeedback ? (
                      <span
                        className={
                          popupFeedback.type === 'added'
                            ? 'text-emerald-700 dark:text-emerald-300 font-bold'
                            : 'text-amber-700 dark:text-amber-300 font-semibold'
                        }
                      >
                        {popupFeedback.message}
                      </span>
                    ) : isCandidateAlreadySaved ? (
                      <span className="text-amber-700 dark:text-amber-300 font-semibold">
                        {isFr ? 'Déjà présente dans vos flashcards.' : 'Already in your flashcards.'}
                      </span>
                    ) : isDeckFull ? (
                      <span className="text-amber-700 dark:text-amber-300 font-semibold">
                        {isFr ? 'Paquet plein (30 / 30).' : 'Deck full (30 / 30).'}
                      </span>
                    ) : (
                      <span className="text-[#5A5952] dark:text-[#A3A29B]">
                        {isFr
                          ? 'Veux-tu enregistrer cette carte dans tes flashcards ?'
                          : 'Save this card to your flashcards?'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleDismissPopup}
                      className="px-3 py-2 rounded-xl text-xs font-semibold border border-[#D5D3CA] dark:border-[#3E3E38] bg-white dark:bg-[#22221F] text-[#55554F] dark:text-[#D5D3CA] hover:bg-[#F5F3EC] dark:hover:bg-[#2A2825] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {isFr ? 'Non, pas maintenant' : 'No, not now'}
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmAddFlashcard}
                      disabled={
                        !draftFront.trim() ||
                        !draftBack.trim() ||
                        isCandidateAlreadySaved ||
                        isDeckFull ||
                        popupFeedback?.type === 'added'
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#166534] hover:bg-[#14532D] text-white transition-colors shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      <PlusCircle className="w-3.5 h-3.5 text-[#FACC15]" />
                      <span>
                        {popupFeedback?.type === 'added'
                          ? isFr
                            ? 'Ajoutée !'
                            : 'Added!'
                          : isFr
                          ? 'Oui, ajouter aux flashcards'
                          : 'Yes, add to flashcards'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* STRUCTURED OCR OUTLINE & MARKERS (hidden when viewing raw OCR text only) */}
          {filterMode !== 'ocr' && (
            <div className="liquid-glass-card rounded-[26px] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#ECEAE0] dark:border-[#2E2D29]">
                <h3 className="font-serif text-base font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                  {filterMode === 'apps_examples'
                    ? isFr
                      ? 'Applications & Exemples repérés dans l’OCR (avec leur partie)'
                      : 'OCR Applications & Examples (with Parent Section)'
                    : filterMode === 'annotations'
                    ? isFr
                      ? 'Remarques, Rappels, _Notions & Guillemets « » repérés dans l’OCR'
                      : 'Remarks, Reminders, _Terms & Quoted Concepts from OCR'
                    : isFr
                    ? 'Plan & Marqueurs repérés dans l’OCR du cahier'
                    : 'Notebook OCR Structure & Markers'}
                </h3>
                {structuredParts.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        structuredParts
                          .map((p) => {
                            const hasParentBadge =
                              p.parentContext &&
                              (p.kind === 'application' ||
                                p.kind === 'example' ||
                                ANNOTATION_PART_KINDS.has(p.kind));
                            const loc = hasParentBadge ? ` [Dans : ${p.parentContext}]` : '';
                            return `${p.marker}${p.title ? ` ${p.title}` : ''}${loc}`;
                          })
                          .join('\n'),
                        'copy-outline'
                      )
                    }
                    className="px-2.5 py-1 rounded-lg border border-[#D5D3CA] dark:border-[#383733] text-xs font-semibold text-[#44443F] dark:text-[#C5C4BC] hover:bg-[#F5F4EE] dark:hover:bg-[#2A2926] flex items-center gap-1 cursor-pointer"
                  >
                    {copiedId === 'copy-outline' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {copiedId === 'copy-outline'
                        ? isFr
                          ? 'Copié'
                          : 'Copied'
                        : isFr
                        ? 'Copier le plan'
                        : 'Copy outline'}
                    </span>
                  </button>
                )}
              </div>

              {filteredParts.length === 0 && !(filterMode === 'annotations' && filteredInlineNotations.length > 0) ? (
                <div className="p-6 text-center text-xs text-[#66665F] dark:text-[#A3A29B] rounded-xl bg-[#FAF9F5] dark:bg-[#1B1B19] border border-dashed border-[#DFDCD2] dark:border-[#34332E]">
                  {searchQuery
                    ? isFr
                      ? `Aucun marqueur OCR ne correspond à « ${searchQuery} ». Consultez « Texte OCR complet » ci-dessous pour chercher dans chaque ligne.`
                      : `No OCR marker matches "${searchQuery}". Check "Full OCR Text" below.`
                    : filterMode === 'apps_examples'
                    ? isFr
                      ? 'Aucune ligne « Applications : » ou « Exemple : » n’a été détectée dans l’OCR.'
                      : 'No "Applications :" or "Exemple :" lines found in OCR.'
                    : filterMode === 'annotations'
                    ? isFr
                      ? 'Aucun marqueur « Remarque : », « Rappelle: », « _concept » ou guillemets (« » / ") détecté dans l’OCR.'
                      : 'No "Remarque :", "Rappelle:", "_concept", or quotes (« » / ") detected in OCR.'
                    : isFr
                    ? 'Aucun marqueur de section (Section, Intro, I), IV/, A), 1), a), Remarque :, Rappelle:, _concept, « ») détecté dans l’OCR.'
                    : 'No structured OCR markers detected in this sheet.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredParts.map((part) => {
                    const isSelected = selectedPartId === part.id;
                    const needsParentBadge =
                      part.kind === 'application' ||
                      part.kind === 'example' ||
                      ANNOTATION_PART_KINDS.has(part.kind);

                    const fullCopyPayload =
                      part.sectionScopeLines.length > 0
                        ? part.sectionScopeLines.join('\n')
                        : part.title
                        ? `${part.marker} ${part.title}`
                        : part.marker;

                    const cardColorClass = isSelected
                      ? 'bg-[#166534]/8 dark:bg-[#166534]/20 border-[#166534]'
                      : part.kind === 'application'
                      ? 'bg-amber-50/75 dark:bg-amber-950/25 border-amber-200 dark:border-amber-900/60'
                      : part.kind === 'example'
                      ? 'bg-sky-50/75 dark:bg-sky-950/25 border-sky-200 dark:border-sky-900/60'
                      : part.kind === 'remark'
                      ? 'bg-purple-50/75 dark:bg-purple-950/25 border-purple-200 dark:border-purple-900/60'
                      : part.kind === 'reminder'
                      ? 'bg-rose-50/75 dark:bg-rose-950/25 border-rose-200 dark:border-rose-900/60'
                      : part.kind === 'underscore_term'
                      ? 'bg-emerald-50/75 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900/60'
                      : part.kind === 'quoted_term'
                      ? 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-200/80 dark:border-amber-900/50'
                      : part.kind === 'custom_red'
                      ? 'bg-red-50/60 dark:bg-red-950/20 border-red-200/80 dark:border-red-900/50'
                      : 'bg-[#FAF9F5] dark:bg-[#1B1B19] border-[#E7E5DC] dark:border-[#2E2D28] hover:border-[#C7C4B8] dark:hover:border-[#46453E]';

                    return (
                      <div
                        key={part.id}
                        className={`${
                          filterMode === 'apps_examples' || filterMode === 'annotations'
                            ? 'ml-0'
                            : getIndentClass(part.kind)
                        } rounded-xl border p-3 transition-colors overflow-hidden min-w-0 ${cardColorClass}`}
                      >
                        <div className="flex items-start justify-between gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleSelectPart(part)}
                            className="flex-1 min-w-0 text-left space-y-1 cursor-pointer"
                          >
                            <div className="text-xs sm:text-sm leading-snug break-words">
                              <span className="font-bold text-red-600 dark:text-red-400">
                                {renderSearchMarks(
                                  part.redSegment || (part.title ? `${part.marker} ${part.title}` : part.marker),
                                  searchQuery
                                )}
                              </span>
                              {part.restSegment && (
                                <span className="font-normal text-[#353531] dark:text-[#D5D4CC]">
                                  {renderOcrLineContent(part.restSegment, searchQuery)}
                                </span>
                              )}
                              <span className="ml-2 inline-block align-baseline text-[10px] font-mono uppercase tracking-wide text-[#66665F] dark:text-[#A3A29B]">
                                [{getPartClassLabel(part.kind)}]
                              </span>
                            </div>

                            {needsParentBadge && (
                              <div className="text-[11px] font-semibold text-[#166534] dark:text-[#86EFAC]">
                                {part.parentContext
                                  ? `${isFr ? 'Dans la partie :' : 'Located in:'} ${renderSearchMarks(
                                      part.parentContext,
                                      searchQuery
                                    )}`
                                  : isFr
                                  ? 'Dans la partie : Début du cours / Tronc commun'
                                  : 'Located in: Beginning of course'}
                              </div>
                            )}

                            {part.bodyLines.length > 0 && (
                              <p className="text-xs text-[#55554F] dark:text-[#A3A29B] line-clamp-2 leading-relaxed">
                                {renderOcrLineContent(part.bodyLines.join(' · '), searchQuery)}
                              </p>
                            )}
                          </button>

                          {/* Per-Part Quick Actions: "IA" reads ONLY this exact part down to its last line */}
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleReadPartWithAi(part)}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                                readingPartId === part.id
                                  ? 'bg-red-600 text-white'
                                  : 'bg-[#166534] hover:bg-[#14532D] text-white'
                              }`}
                              title={
                                isFr
                                  ? 'Lire uniquement cette partie avec l’IA (jusqu’à sa dernière ligne)'
                                  : 'Have AI read only this part down to its last line'
                              }
                            >
                              {readingPartId === part.id ? (
                                <Square className="w-3 h-3" />
                              ) : (
                                <Volume2 className="w-3 h-3 text-[#FACC15]" />
                              )}
                              <span>{readingPartId === part.id ? 'Stop' : 'IA'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleAskQuestion(
                                  isFr
                                    ? `Explique-moi uniquement cette partie de mon cahier :\n${
                                        part.sectionScopeLines.join('\n') || part.raw
                                      }`
                                    : `Explain only this exact part of my notebook:\n${
                                        part.sectionScopeLines.join('\n') || part.raw
                                      }`
                                )
                              }
                              className="px-2 py-1 rounded-md bg-white dark:bg-[#262522] border border-[#D5D3CA] dark:border-[#383733] text-[11px] font-semibold text-[#166534] dark:text-[#86EFAC] hover:bg-[#166534] hover:text-white transition-colors cursor-pointer"
                              title={isFr ? 'Expliquer par écrit dans Chat IA' : 'Ask AI Tutor'}
                            >
                              {isFr ? 'Chat' : 'Chat'}
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleLaunchLiveForPart(
                                  part.redSegment || (part.title ? `${part.marker} ${part.title}` : part.marker),
                                  isFr
                                    ? `L'élève étudie uniquement cette partie du cahier :\n${
                                        part.sectionScopeLines.join('\n') || part.raw
                                      }`
                                    : `Focus on this exact section:\n${
                                        part.sectionScopeLines.join('\n') || part.raw
                                      }`
                                )
                              }
                              className="p-1.5 rounded-md bg-white dark:bg-[#262522] border border-[#D5D3CA] dark:border-[#383733] text-[#166534] dark:text-[#FACC15] hover:bg-[#166534] hover:text-white transition-colors cursor-pointer"
                              title={isFr ? 'Discuter en Gemini Live' : 'Discuss in Gemini Live'}
                            >
                              <Radio className="w-3.5 h-3.5" />
                            </button>

                            {onAddFlashcard && (
                              <button
                                type="button"
                                onClick={() => handleOpenFlashcardFromPart(part)}
                                className="p-1.5 rounded-md bg-white dark:bg-[#262522] border border-[#D5D3CA] dark:border-[#383733] text-[#55554F] dark:text-[#C5C4BC] hover:text-[#166534] transition-colors cursor-pointer"
                                title={isFr ? 'Créer une flashcard' : 'Add flashcard'}
                              >
                                <PlusCircle className="w-3.5 h-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleCopyText(fullCopyPayload, part.id)}
                              className="p-1.5 rounded-md bg-white dark:bg-[#262522] border border-[#D5D3CA] dark:border-[#383733] text-[#55554F] dark:text-[#C5C4BC] hover:text-[#166534] transition-colors cursor-pointer"
                              title={isFr ? 'Copier ce passage' : 'Copy passage'}
                            >
                              {copiedId === part.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* Inline _Notions & « Citations » extracted across OCR paragraphs */}
                  {(filterMode === 'all' || filterMode === 'annotations') &&
                    filteredInlineNotations.length > 0 && (
                      <div className="pt-3 mt-2 border-t border-[#ECEAE0] dark:border-[#2E2D29] space-y-2">
                        <div className="text-xs font-bold text-[#1E1E1C] dark:text-[#ECEBE6] flex items-center justify-between">
                          <span>
                            {isFr
                              ? `Notions soulignées (_) & Guillemets (« » / ") repérés (${filteredInlineNotations.length})`
                              : `Inline _Concepts & Quoted Terms (${filteredInlineNotations.length})`}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {filteredInlineNotations.map((n) => (
                            <div
                              key={n.id}
                              className={`p-2.5 rounded-xl border text-xs flex items-start justify-between gap-2 ${
                                n.kind === 'underscore'
                                  ? 'bg-emerald-50/75 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900/60'
                                  : 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/60'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => handleJumpToLine(n.lineIndex)}
                                className="flex-1 min-w-0 text-left space-y-1 cursor-pointer"
                              >
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 border border-red-300 dark:border-red-700">
                                    {n.kind === 'underscore' ? '_ Notion' : '« »'}
                                  </span>
                                  <span className="font-bold text-red-600 dark:text-red-400 break-words">
                                    {renderSearchMarks(n.term, searchQuery)}
                                  </span>
                                </div>
                                {n.parentContext && (
                                  <div className="text-[11px] font-semibold text-[#166534] dark:text-[#86EFAC] truncate">
                                    {isFr ? 'Dans :' : 'In:'} {renderSearchMarks(n.parentContext, searchQuery)}
                                  </div>
                                )}
                                <p className="text-[11px] text-[#55554F] dark:text-[#A3A29B] line-clamp-2">
                                  {renderOcrLineContent(n.fullLine, searchQuery)}
                                </p>
                              </button>

                              <div className="flex flex-col gap-1 shrink-0">
                                {onAddFlashcard && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenFlashcardFromNotation(n)}
                                    className="p-1 rounded bg-white dark:bg-[#262522] border border-[#D5D3CA] dark:border-[#383733] text-[#166534] dark:text-[#86EFAC] hover:bg-[#166534] hover:text-white cursor-pointer"
                                    title={isFr ? 'Ajouter en flashcard' : 'Add to flashcards'}
                                  >
                                    <PlusCircle className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(n.fullLine, n.id)}
                                  className="p-1 rounded bg-white dark:bg-[#262522] border border-[#D5D3CA] dark:border-[#383733] text-[#55554F] dark:text-[#C5C4BC] hover:text-[#166534] cursor-pointer"
                                  title={isFr ? 'Copier la ligne' : 'Copy line'}
                                >
                                  {copiedId === n.id ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
              )}
            </div>
          )}

          {/* FULL SEARCHABLE & EDITABLE OCR PASSAGES VIEW */}
          <div className="liquid-glass-card rounded-[26px] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#ECEAE0] dark:border-[#2E2D29]">
              <h3 className="font-serif text-base font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                {isFr
                  ? `Texte OCR exact du cahier — mot pour mot (${filteredCourseLines.length} lignes)`
                  : `Exact Verbatim Notebook OCR (${filteredCourseLines.length} lines)`}
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                {(onUpdateOcrLineOverrides || onUpdateOcrRedPhrases) &&
                  filteredCourseLines.length > 0 &&
                  !isEditingFullOcr && (
                    <button
                      type="button"
                      onClick={() => setShowOcrFormattingTools((v) => !v)}
                      className={`px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                        showOcrFormattingTools
                          ? 'bg-red-600 border-red-600 text-white'
                          : 'border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30'
                      }`}
                      title={
                        isFr
                          ? 'Afficher les boutons Modifier et Mettre en rouge sous les lignes'
                          : 'Show Edit and Make red controls'
                      }
                    >
                      <Highlighter className="w-3.5 h-3.5" />
                      <span>{isFr ? 'Outils rouge' : 'Red tools'}</span>
                    </button>
                  )}

                {onUpdateOcrTranscript && (
                  <button
                    type="button"
                    onClick={() =>
                      isEditingFullOcr ? setIsEditingFullOcr(false) : handleOpenFullOcrEdit()
                    }
                    className={`px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                      isEditingFullOcr
                        ? 'bg-[#166534] border-[#166534] text-white'
                        : 'border-[#D5D3CA] dark:border-[#383733] text-[#44443F] dark:text-[#C5C4BC] hover:bg-[#F5F4EE] dark:hover:bg-[#2A2926]'
                    }`}
                    title={isFr ? 'Modifier le texte OCR complet' : 'Edit full verbatim OCR'}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>
                      {isEditingFullOcr
                        ? isFr
                          ? 'Fermer l’éditeur'
                          : 'Close editor'
                        : isFr
                        ? 'Modifier l’OCR'
                        : 'Edit OCR'}
                    </span>
                  </button>
                )}

                {filteredCourseLines.length > 0 && !isEditingFullOcr && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        filteredCourseLines.map((l) => l.raw).join('\n'),
                        'copy-all-lines'
                      )
                    }
                    className="px-2.5 py-1 rounded-lg border border-[#D5D3CA] dark:border-[#383733] text-xs font-semibold text-[#44443F] dark:text-[#C5C4BC] hover:bg-[#F5F4EE] dark:hover:bg-[#2A2926] flex items-center gap-1 cursor-pointer"
                  >
                    {copiedId === 'copy-all-lines' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {copiedId === 'copy-all-lines'
                        ? isFr
                          ? 'Tout copié'
                          : 'Copied all'
                        : isFr
                        ? 'Copier les passages'
                        : 'Copy passages'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {selectedOcrRange && !isEditingFullOcr && filteredCourseLines.length > 0 && (
              <div
                ref={selectionToolbarRef}
                className="px-3 py-2 rounded-xl bg-red-50/80 dark:bg-red-950/30 border border-red-200 dark:border-red-800/60 flex flex-wrap items-center justify-between gap-2"
              >
                <span className="text-[11px] font-medium text-[#353531] dark:text-[#ECEBE6] truncate max-w-[240px] sm:max-w-[360px]">
                  {isFr ? 'Sélection :' : 'Selected:'}{' '}
                  <span className="font-bold">« {selectedOcrRange.preview} »</span>
                </span>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {onUpdateOcrRedPhrases && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleApplyRedToSelection}
                      className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold cursor-pointer transition-colors"
                    >
                      {isFr ? 'Mettre en rouge' : 'Make red'}
                    </button>
                  )}
                  {onAddFlashcard && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleAddFlashcardFromSelection}
                      className="px-2.5 py-1 rounded-lg bg-[#166534] hover:bg-[#14532D] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <PlusCircle className="w-3 h-3 text-[#FACC15]" />
                      <span>{isFr ? 'Ajouter sur flashcard' : 'Add to flashcard'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={clearSelectionRange}
                    className="p-1 rounded-md text-[#66665F] hover:text-[#1E1E1C] dark:hover:text-white cursor-pointer"
                    aria-label={isFr ? 'Fermer' : 'Close'}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {showOcrFormattingTools && !isEditingFullOcr && filteredCourseLines.length > 0 && (
              <div className="px-3 py-2 rounded-xl bg-[#FAF9F5] dark:bg-[#1B1B19] border border-[#E7E5DC] dark:border-[#2E2D29] text-[11px] text-[#55554F] dark:text-[#A3A29B] flex flex-wrap items-center justify-between gap-2">
                <span>
                  {isFr
                    ? 'Sélectionne du texte puis appuie sur « Mettre en rouge », ou utilise les boutons sous une ligne.'
                    : 'Select any text then click "Make red", or use the controls under any line.'}
                </span>
                {((sheet.ocr_line_overrides && Object.keys(sheet.ocr_line_overrides).length > 0) ||
                  (sheet.ocr_red_phrases && Object.keys(sheet.ocr_red_phrases).length > 0)) && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateOcrLineOverrides?.({});
                      onUpdateOcrRedPhrases?.({});
                    }}
                    className="px-2 py-0.5 rounded border border-[#D5D3CA] dark:border-[#383733] text-[10px] font-semibold hover:bg-white dark:hover:bg-[#262522] flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{isFr ? 'Tout réinitialiser' : 'Reset all'}</span>
                  </button>
                )}
              </div>
            )}

            {isEditingFullOcr ? (
              <div className="space-y-2.5">
                <p className="text-[11px] text-[#66665F] dark:text-[#A3A29B]">
                  {isFr
                    ? 'Modifiez directement le texte OCR de votre cahier (un marqueur par ligne, exactement comme dans votre cahier) :'
                    : 'Edit your notebook OCR text directly (keep one line per notebook line):'}
                </p>
                <textarea
                  value={draftFullOcr}
                  onChange={(e) => setDraftFullOcr(e.target.value)}
                  rows={14}
                  className="w-full p-3 rounded-xl border border-[#D5D3CA] dark:border-[#3E3E38] bg-[#FAF9F5] dark:bg-[#1A1816] text-xs sm:text-[13px] leading-relaxed text-[#1E1E1C] dark:text-[#ECEBE6] focus:outline-none focus:ring-2 focus:ring-[#166534] font-sans resize-y"
                  placeholder={
                    isFr
                      ? 'Saisissez ou corrigez votre texte OCR ligne par ligne...'
                      : 'Enter or edit verbatim OCR line by line...'
                  }
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingFullOcr(false)}
                    className="px-3 py-1.5 rounded-xl border border-[#D5D3CA] dark:border-[#3E3E38] text-xs font-semibold text-[#55554F] dark:text-[#C5C4BC] hover:bg-[#FAF9F5] dark:hover:bg-[#1B1B19] cursor-pointer"
                  >
                    {isFr ? 'Annuler' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveFullOcrEdit}
                    className="px-4 py-1.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{isFr ? 'Enregistrer l’OCR' : 'Save OCR'}</span>
                  </button>
                </div>
              </div>
            ) : filteredCourseLines.length === 0 ? (
              <div className="text-xs text-center text-[#8C8B82] py-6 space-y-3">
                {isExtractingOcr ? (
                  <div className="flex flex-col items-center gap-2 text-[#166534] dark:text-[#86EFAC] font-semibold">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>{ocrExtractProgress}</span>
                  </div>
                ) : searchQuery ? (
                  <p>
                    {isFr
                      ? `Aucun passage OCR trouvé pour « ${searchQuery} ».`
                      : `No OCR passage matched "${searchQuery}".`}
                  </p>
                ) : (sheet.savedImages?.length || 0) > 0 && onUpdateOcrTranscript ? (
                  <div className="space-y-2.5">
                    <p>
                      {isFr
                        ? `Cette fiche contient ${sheet.savedImages?.length} photo(s) de cahier sans texte OCR extrait. Lance l’extraction mot pour mot dans l’ordre.`
                        : `This sheet has ${sheet.savedImages?.length} course photo(s) without extracted OCR yet.`}
                    </p>
                    <button
                      type="button"
                      onClick={extractVerbatimOcrFromPhotos}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white font-semibold cursor-pointer"
                    >
                      <ScanText className="w-4 h-4 text-[#FACC15]" />
                      <span>
                        {isFr
                          ? `Extraire le cahier mot pour mot (${sheet.savedImages?.length} photos)`
                          : `Extract verbatim notebook (${sheet.savedImages?.length} photos)`}
                      </span>
                    </button>
                  </div>
                ) : (
                  <p>
                    {isFr
                      ? 'Aucun texte OCR brut disponible sur cette fiche. Importez vos photos de cahier ou cliquez sur « Modifier l’OCR » pour saisir votre texte mot pour mot.'
                      : 'No verbatim notebook OCR on this sheet. Upload course photos or click "Edit OCR" to enter text.'}
                  </p>
                )}
              </div>
            ) : (
              <div
                ref={ocrLinesContainerRef}
                onMouseDown={() => {
                  if (selectedOcrRange) setSelectedOcrRange(null);
                }}
                onTouchStart={() => {
                  if (selectedOcrRange) setSelectedOcrRange(null);
                }}
                onMouseUp={captureOcrSelection}
                onTouchEnd={captureOcrSelection}
                onKeyUp={captureOcrSelection}
                className="space-y-1 max-h-[560px] overflow-y-auto overflow-x-hidden pr-1"
              >
                {filteredCourseLines.map((line) => {
                  const isTarget = highlightedLineIndex === line.index;
                  const isHeading = line.kind !== 'body' && line.kind !== 'lot';
                  const isStructuralMarker = isHeading && line.kind !== 'custom_red';
                  const matchedPart = isStructuralMarker ? partByLineIndex.get(line.index) : undefined;
                  const isReadingThis = Boolean(matchedPart && readingPartId === matchedPart.id);
                  const isEditingThisLine = editingLineIndex === line.index;
                  const isToolActive =
                    showOcrFormattingTools || activeToolLineIndex === line.index;
                  const isNormalOverride = line.overrideMode === 'normal';
                  const lineRedPhrases = sheet.ocr_red_phrases?.[line.index] || [];
                  const isLineRedActive =
                    line.overrideMode === 'marker_before_colon' || lineRedPhrases.length > 0;
                  const canEditOrColor = Boolean(
                    onUpdateOcrTranscript || onUpdateOcrLineOverrides || onUpdateOcrRedPhrases
                  );

                  return (
                    <div
                      key={line.index}
                      ref={(el) => {
                        lineRefs.current[line.index] = el;
                      }}
                      className={`group flex items-start justify-between gap-2 min-w-0 transition-colors ${
                        isTarget
                          ? 'rounded-lg px-2 py-1 bg-yellow-100 dark:bg-yellow-900/40 ring-1 ring-yellow-400'
                          : isStructuralMarker
                          ? 'pt-2 first:pt-0 px-1 py-0.5'
                          : 'px-1 py-0.5 rounded hover:bg-[#FAF9F5] dark:hover:bg-[#1B1B19]'
                      }`}
                    >
                      <div className="flex-1 min-w-0 text-xs sm:text-[13px] leading-relaxed break-words">
                        {isEditingThisLine ? (
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 py-0.5">
                            <input
                              type="text"
                              value={draftLineText}
                              onChange={(e) => setDraftLineText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSaveLineEdit(line.index);
                                } else if (e.key === 'Escape') {
                                  setEditingLineIndex(null);
                                }
                              }}
                              autoFocus
                              className="flex-1 min-w-0 px-2.5 py-1 rounded-lg border border-[#166534] bg-white dark:bg-[#1A1816] text-xs sm:text-[13px] text-[#1E1E1C] dark:text-[#ECEBE6] focus:outline-none"
                            />
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleSaveLineEdit(line.index)}
                                className="px-2 py-1 rounded-md bg-[#166534] hover:bg-[#14532D] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                                <span>{isFr ? 'OK' : 'Save'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingLineIndex(null)}
                                className="px-2 py-1 rounded-md border border-[#D5D3CA] dark:border-[#383733] text-[11px] text-[#66665F] dark:text-[#A3A29B] hover:bg-[#F5F4EE] dark:hover:bg-[#2A2926] cursor-pointer"
                              >
                                {isFr ? 'Annuler' : 'Cancel'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div
                              onClick={() => {
                                if (!canEditOrColor || showOcrFormattingTools) return;
                                const selected = typeof window !== 'undefined' ? window.getSelection()?.toString() : '';
                                if (selected && selected.trim().length > 0) return;
                                setActiveToolLineIndex((curr) =>
                                  curr === line.index ? null : line.index
                                );
                              }}
                              className={canEditOrColor && !showOcrFormattingTools ? 'cursor-pointer' : undefined}
                            >
                              {isHeading ? (
                                <p
                                  data-ocr-line-index={line.index}
                                  className="break-words whitespace-pre-wrap"
                                >
                                  <span className="font-bold text-red-600 dark:text-red-400">
                                    {renderSearchMarks(line.redSegment || line.raw, searchQuery)}
                                  </span>
                                  {line.restSegment && (
                                    <span className="text-[#353531] dark:text-[#D5D4CC]">
                                      {renderOcrLineContent(
                                        line.restSegment,
                                        searchQuery,
                                        isNormalOverride,
                                        lineRedPhrases
                                      )}
                                    </span>
                                  )}
                                </p>
                              ) : (
                                <p
                                  data-ocr-line-index={line.index}
                                  className="text-[#353531] dark:text-[#D5D4CC] break-words whitespace-pre-wrap"
                                >
                                  {renderOcrLineContent(
                                    line.raw,
                                    searchQuery,
                                    isNormalOverride,
                                    lineRedPhrases
                                  )}
                                </p>
                              )}
                            </div>

                            {canEditOrColor && isToolActive && (
                              <div className="flex flex-wrap items-center gap-1 pt-1 pb-0.5">
                                {onUpdateOcrTranscript && (
                                  <button
                                    type="button"
                                    onClick={() => handleStartLineEdit(line.index, line.raw)}
                                    className="px-1.5 py-0.5 rounded border border-[#D5D3CA] dark:border-[#383733] bg-white dark:bg-[#262522] text-[10px] font-semibold text-[#55554F] dark:text-[#C5C4BC] hover:text-[#166534] flex items-center gap-1 cursor-pointer"
                                    title={isFr ? 'Modifier cette ligne OCR' : 'Edit this OCR line'}
                                  >
                                    <Pencil className="w-2.5 h-2.5" />
                                    <span>{isFr ? 'Modifier' : 'Edit'}</span>
                                  </button>
                                )}

                                {(onUpdateOcrLineOverrides || onUpdateOcrRedPhrases) && (
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() =>
                                      handleToggleRedLine(
                                        line.index,
                                        line.naturalKind,
                                        line.overrideMode,
                                        isHeading
                                      )
                                    }
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                                      isLineRedActive
                                        ? 'bg-red-50 dark:bg-red-950/40 border-red-400 dark:border-red-700 text-red-700 dark:text-red-300'
                                        : 'bg-white dark:bg-[#262522] border-red-300/80 dark:border-red-800/70 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30'
                                    }`}
                                    title={
                                      isFr
                                        ? 'Mettre en rouge le texte sélectionné (ou le marqueur de la ligne)'
                                        : 'Highlight selected text (or line marker) in red'
                                    }
                                  >
                                    {isFr ? 'Mettre en rouge' : 'Make red'}
                                  </button>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      {!isEditingThisLine && isStructuralMarker && matchedPart && (
                        <div className="flex items-center gap-1 shrink-0 pt-0.5">
                          <button
                            type="button"
                            onClick={() => handleReadPartWithAi(matchedPart)}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                              isReadingThis
                                ? 'bg-red-600 text-white'
                                : 'bg-[#166534] hover:bg-[#14532D] text-white'
                            }`}
                            title={
                              isFr
                                ? 'Lire uniquement cette partie avec l’IA (jusqu’à sa dernière ligne)'
                                : 'Read only this section down to its last line'
                            }
                          >
                            {isReadingThis ? (
                              <Square className="w-2.5 h-2.5" />
                            ) : (
                              <Volume2 className="w-2.5 h-2.5 text-[#FACC15]" />
                            )}
                            <span>{isReadingThis ? 'Stop' : 'IA'}</span>
                          </button>

                          {onAddFlashcard && (
                            <button
                              type="button"
                              onClick={() => handleOpenFlashcardFromPart(matchedPart)}
                              className="p-1 rounded text-[#66665F] hover:text-[#166534] dark:hover:text-[#86EFAC] cursor-pointer"
                              title={isFr ? 'Ajouter ce passage en flashcard' : 'Add passage to flashcards'}
                            >
                              <PlusCircle className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyText(
                                matchedPart.sectionScopeLines.length > 0
                                  ? matchedPart.sectionScopeLines.join('\n')
                                  : line.raw,
                                `line-${line.index}`
                              )
                            }
                            className="p-1 rounded text-[#66665F] hover:text-[#166534] dark:hover:text-[#86EFAC] cursor-pointer"
                            title={isFr ? 'Copier uniquement ce passage' : 'Copy only this passage'}
                          >
                            {copiedId === `line-${line.index}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* ================================================================ */}
        {/* PANEL 2 (RIGHT PERSISTENT PANEL): TUTEUR IA (CHAT, ORAL, LIVE)   */}
        {/* ================================================================ */}
        <aside
          className={`${
            mobilePane === 'tutor' ? 'block' : 'hidden'
          } lg:block lg:sticky lg:top-20 liquid-glass-card rounded-[26px] overflow-hidden flex flex-col lg:max-h-[calc(100vh-6rem)] no-print`}
        >
          <div className="px-4 py-3 border-b border-white/45 dark:border-white/10 bg-white/35 dark:bg-white/5 backdrop-blur-md space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <LionHeadIcon className="w-5 h-5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#181A1F] dark:text-[#F1F3F5] truncate">
                    {isFr ? 'Tuteur IA · MaXi-Ai' : 'AI Tutor · MaXi-Ai'}
                  </div>
                  <div className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF] truncate">
                    {selectedPart
                      ? `${isFr ? 'Section :' : 'Section:'} ${selectedPart.marker} ${selectedPart.title}`
                      : isFr
                      ? 'Synchronisé avec les sections et l’OCR'
                      : 'Synced with sections & OCR search'}
                  </div>
                </div>
              </div>
              {isLiveRunning && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#166534] dark:text-[#86EFAC] shrink-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>LIVE</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl liquid-glass-surface">
              <button
                type="button"
                onClick={() => setRightMode('chat')}
                className={`py-1.5 px-1.5 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                  rightMode === 'chat'
                    ? 'bg-white/85 dark:bg-white/15 text-[#166534] dark:text-[#86EFAC] shadow-xs'
                    : 'text-[#6B7280] dark:text-[#9CA3AF]'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                <span>Chat IA</span>
              </button>

              <button
                type="button"
                onClick={() => setRightMode('oral')}
                className={`py-1.5 px-1.5 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                  rightMode === 'oral'
                    ? 'bg-white/85 dark:bg-white/15 text-[#166534] dark:text-[#86EFAC] shadow-xs'
                    : 'text-[#6B7280] dark:text-[#9CA3AF]'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
                <span>{isFr ? 'Oral' : 'Audio'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleDeepBreakdown(false)}
                className={`py-1.5 px-1.5 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                  rightMode === 'deep'
                    ? 'bg-white/85 dark:bg-white/15 text-[#166534] dark:text-[#86EFAC] shadow-xs'
                    : 'text-[#6B7280] dark:text-[#9CA3AF]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#EAB308]" />
                <span>{isFr ? 'Profond' : 'Deep'}</span>
              </button>

              <button
                type="button"
                onClick={() => setRightMode('live')}
                className={`py-1.5 px-1.5 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                  rightMode === 'live'
                    ? 'bg-[#166534]/90 text-white shadow-xs'
                    : 'text-[#6B7280] dark:text-[#9CA3AF]'
                }`}
              >
                <Radio className="w-3.5 h-3.5 shrink-0" />
                <span>Live</span>
              </button>
            </div>
          </div>

          {/* MODE 1: CHAT IA */}
          {rightMode === 'chat' && (
            <div className="flex-1 flex flex-col min-h-[420px] lg:min-h-0 overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-[#ECEAE0] dark:border-[#2E2D29] flex flex-wrap gap-1.5 bg-[#FAF9F5]/60 dark:bg-[#1E1D1B]">
                {contextualQuickPrompts.map((prompt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleAskQuestion(prompt)}
                    disabled={isStreamingChat}
                    className="text-left text-[11px] px-2.5 py-1 rounded-lg bg-white dark:bg-[#252522] border border-[#E2DFD5] dark:border-[#34332E] text-[#1E1E1C] dark:text-[#ECEBE6] hover:border-[#166534] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              <div
                ref={chatScrollRef}
                className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#FAF9F5]/40 dark:bg-[#1A1A18]"
              >
                {chatMessages.length === 0 ? (
                  <div className="py-10 px-4 text-center space-y-2 text-xs text-[#66665F] dark:text-[#A3A29B]">
                    <p className="font-semibold text-[#1E1E1C] dark:text-[#ECEBE6]">
                      {isFr
                        ? 'Cliquez sur une section, une Remarque, un Rappel, une _Notion ou une Application à gauche pour interroger le Tuteur IA dessus.'
                        : 'Click any section, Remark, Reminder, _Term or Application on the left to ask the AI Tutor about it.'}
                    </p>
                    <p>
                      {isFr
                        ? 'Toutes vos conversations sont sauvegardées et intégrées à votre PDF.'
                        : 'All conversations are saved and automatically included in your PDF.'}
                    </p>
                  </div>
                ) : (
                  chatMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-line ${
                          msg.role === 'user'
                            ? 'bg-[#166534] text-white'
                            : 'bg-white dark:bg-[#252522] border border-[#E7E5DC] dark:border-[#34332E] text-[#1E1E1C] dark:text-[#ECEBE6]'
                        }`}
                      >
                        {msg.text || (
                          <span className="inline-flex items-center gap-1.5 text-[#66665F] dark:text-[#A3A29B]">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>{isFr ? 'Rédaction...' : 'Thinking...'}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {chatError && (
                <div className="mx-3.5 mb-2 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{chatError}</span>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAskQuestion();
                }}
                className="p-3 border-t border-[#ECEAE0] dark:border-[#2E2D29] bg-white dark:bg-[#222220] space-y-2"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={questionInput}
                    onChange={(e) => setQuestionInput(e.target.value)}
                    disabled={isStreamingChat}
                    placeholder={
                      isFr ? 'Poser une question sur une section...' : 'Ask about any course section...'
                    }
                    className="flex-1 px-3 py-2 rounded-xl border border-[#D5D3CA] dark:border-[#383733] bg-[#FAF9F5] dark:bg-[#1B1B19] text-xs text-[#1E1E1C] dark:text-[#ECEBE6] placeholder-[#8C8B82] focus:outline-none focus:ring-2 focus:ring-[#166534]/30"
                  />
                  <button
                    type="submit"
                    disabled={!questionInput.trim() || isStreamingChat}
                    className="p-2 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white disabled:opacity-40 cursor-pointer shrink-0"
                    aria-label={isFr ? 'Envoyer' : 'Send'}
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
                {chatMessages.length > 0 && (
                  <div className="flex items-center justify-between text-[11px] text-[#8C8B82]">
                    <span className="tabular-nums">
                      {chatMessages.length} {isFr ? 'messages sauvés' : 'saved'}
                    </span>
                    <button
                      type="button"
                      onClick={handleClearChat}
                      className="flex items-center gap-1 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{isFr ? 'Effacer' : 'Clear'}</span>
                    </button>
                  </div>
                )}
              </form>
            </div>
          )}

          {/* MODE 2: ORAL EXPLANATIONS & TARGETED PASSAGE IA */}
          {rightMode === 'oral' && (
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <LiquidWaveCard
                title={
                  selectedPart
                    ? isFr
                      ? `Lecture IA ciblée`
                      : `Targeted AI Reading`
                    : isFr
                    ? 'Audio MaXi-Ai'
                    : 'MaXi-Ai Audio'
                }
                subtitle={
                  selectedPart
                    ? selectedPart.redSegment || selectedPart.marker
                    : sheet.subjectName
                }
                transcript={
                  readingPartId && readingPartTranscript
                    ? readingPartTranscript
                    : welcomePhase === 'speaking' && welcomeText && !readingPartId
                    ? welcomeText
                    : undefined
                }
                isActive={Boolean(readingPartId) || welcomePhase === 'speaking'}
              >
                <div className="flex flex-wrap gap-2">
                  {readingPartId ? (
                    <button
                      type="button"
                      onClick={handleStopPartReading}
                      className="px-3 py-1.5 rounded-xl bg-red-600/90 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Square className="w-3 h-3" />
                      <span>{isFr ? 'Arrêter la lecture de ce passage' : 'Stop passage reading'}</span>
                    </button>
                  ) : welcomePhase === 'speaking' && onDismissWelcome ? (
                    <button
                      type="button"
                      onClick={onDismissWelcome}
                      className="px-3 py-1.5 rounded-xl bg-red-600/90 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Square className="w-3 h-3" />
                      <span>{isFr ? 'Arrêter la lecture' : 'Stop audio'}</span>
                    </button>
                  ) : (
                    onReplayOralCourse && (
                      <button
                        type="button"
                        onClick={onReplayOralCourse}
                        className="px-3 py-1.5 rounded-xl bg-[#166534]/90 hover:bg-[#14532D] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer ring-1 ring-white/20"
                      >
                        <Play className="w-3.5 h-3.5 text-[#FACC15]" />
                        <span>{isFr ? 'Écouter tout le cours' : 'Play full course breakdown'}</span>
                      </button>
                    )
                  )}

                  {selectedPart && (
                    <>
                      {!readingPartId && (
                        <button
                          type="button"
                          onClick={() => handleReadPartWithAi(selectedPart)}
                          className="px-3 py-1.5 rounded-xl bg-red-600/90 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{isFr ? 'Relire & expliquer ce passage' : 'Explain this passage'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          handleLaunchLiveForPart(
                            selectedPart.redSegment ||
                              (selectedPart.title
                                ? `${selectedPart.marker} ${selectedPart.title}`
                                : selectedPart.marker),
                            isFr
                              ? `Explique uniquement ce passage exact du cahier à l'élève :\n${
                                  selectedPart.sectionScopeLines.join('\n') || selectedPart.raw
                                }`
                              : `Explain only this passage:\n${
                                  selectedPart.sectionScopeLines.join('\n') || selectedPart.raw
                                }`
                          )
                        }
                        className="px-3 py-1.5 rounded-xl liquid-glass-btn text-[#166534] dark:text-[#86EFAC] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>{isFr ? 'Passage en Live' : 'Passage Live'}</span>
                      </button>
                    </>
                  )}
                </div>
              </LiquidWaveCard>

              {(isExplainingPart || partWrittenExplanation || partExplainError) && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#14532D] dark:text-[#DCFCE7]">
                      {isFr
                        ? 'Explication fidèle au texte du passage'
                        : 'Faithful passage explanation'}
                    </span>
                    {partWrittenExplanation && (
                      <button
                        type="button"
                        onClick={() => handleCopyText(partWrittenExplanation, 'copy-part-exp')}
                        className="px-2 py-0.5 rounded border border-[#D5D3CA] dark:border-[#383733] text-[10px] font-semibold text-[#55554F] dark:text-[#C5C4BC] hover:text-[#166534] flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === 'copy-part-exp' ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedId === 'copy-part-exp' ? (isFr ? 'Copié' : 'Copied') : isFr ? 'Copier' : 'Copy'}</span>
                      </button>
                    )}
                  </div>
                  {isExplainingPart ? (
                    <div className="p-3 rounded-2xl liquid-glass-surface text-xs text-[#66665F] dark:text-[#A3A29B] flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#166534]" />
                      <span>
                        {isFr
                          ? 'Analyse fidèle de ce passage uniquement...'
                          : 'Explaining this exact passage...'}
                      </span>
                    </div>
                  ) : partExplainError ? (
                    <div className="p-2.5 rounded-xl bg-red-500/12 border border-red-400/40 text-xs text-red-700 dark:text-red-300 backdrop-blur-sm">
                      {partExplainError}
                    </div>
                  ) : (
                    <div className="text-xs text-[#2C2C28] dark:text-[#ECEBE6] whitespace-pre-line leading-relaxed p-3.5 rounded-2xl liquid-glass-surface border-[#166534]/30 dark:border-[#86EFAC]/25">
                      {partWrittenExplanation}
                    </div>
                  )}
                </div>
              )}

              {selectedPart && (
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-red-600 dark:text-red-400">
                    {selectedPart.redSegment || `${selectedPart.marker} ${selectedPart.title}`}
                  </div>
                  {selectedPart.parentContext && (
                    <div className="text-[11px] font-semibold text-[#166534] dark:text-[#86EFAC]">
                      {isFr ? 'Dans :' : 'In:'} {selectedPart.parentContext}
                    </div>
                  )}
                  <div className="text-xs text-[#44443F] dark:text-[#C5C4BC] whitespace-pre-wrap break-words leading-relaxed p-3.5 rounded-2xl liquid-glass-surface">
                    {selectedPart.sectionScopeLines.join('\n') || selectedPart.raw}
                  </div>
                </div>
              )}

              <div className="space-y-1.5 pt-2 border-t border-white/35 dark:border-white/10">
                <div className="text-xs font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                  {isFr
                    ? 'Explication complète mémorisée'
                    : 'Saved Full Course Explanation'}
                </div>
                <div className="text-xs text-[#44443F] dark:text-[#C5C4BC] whitespace-pre-line leading-relaxed p-3.5 rounded-2xl liquid-glass-surface">
                  {localDeepBreakdown || sheet.ai_course_explanation || sheet.summary_audio || sheet.cours_detaille}
                </div>
              </div>
            </div>
          )}

          {/* MODE 3: DÉCORTIQUER EN PROFONDEUR */}
          {rightMode === 'deep' && (
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <div className="rounded-2xl liquid-glass-dynamic p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-[#14532D] dark:text-[#DCFCE7] flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#EAB308]" />
                      <span>{isFr ? 'Décortiquer en profondeur' : 'Deep Lesson Breakdown'}</span>
                    </div>
                    <p className="text-[11px] text-[#55554F] dark:text-[#A3A29B]">
                      {isFr
                        ? 'Architecture complète, distinctions subtiles, mécanismes et pièges d’examen sur toute la leçon.'
                        : 'Full lesson architecture, key distinctions, mechanisms, and exam traps.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDeepBreakdown(true)}
                    disabled={isDeepBreakingDown}
                    className="px-3 py-1.5 rounded-xl bg-[#166534]/95 hover:bg-[#14532D] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ring-1 ring-white/20"
                  >
                    {isDeepBreakingDown ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-[#FACC15]" />
                    )}
                    <span>
                      {isDeepBreakingDown
                        ? isFr
                          ? 'Décorticage en cours...'
                          : 'Analyzing...'
                        : localDeepBreakdown || sheet.ai_course_explanation
                        ? isFr
                          ? 'Relancer le décorticage en profondeur'
                          : 'Regenerate deep breakdown'
                        : isFr
                        ? 'Décortiquer en profondeur maintenant'
                        : 'Run deep breakdown now'}
                    </span>
                  </button>

                  {onReplayOralCourse && (
                    <button
                      type="button"
                      onClick={onReplayOralCourse}
                      className="px-3 py-1.5 rounded-xl liquid-glass-btn text-[#166534] dark:text-[#86EFAC] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{isFr ? 'Écouter' : 'Listen'}</span>
                    </button>
                  )}

                  {(localDeepBreakdown || sheet.ai_course_explanation) && (
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          localDeepBreakdown || sheet.ai_course_explanation || '',
                          'copy-deep-breakdown'
                        )
                      }
                      className="px-2.5 py-1.5 rounded-xl liquid-glass-btn text-xs font-semibold text-[#55554F] dark:text-[#C5C4BC] hover:text-[#166534] flex items-center gap-1 cursor-pointer"
                    >
                      {copiedId === 'copy-deep-breakdown' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedId === 'copy-deep-breakdown' ? (isFr ? 'Copié' : 'Copied') : isFr ? 'Copier' : 'Copy'}</span>
                    </button>
                  )}
                </div>
              </div>

              {deepBreakdownError && (
                <div className="p-3 rounded-xl bg-red-500/12 border border-red-400/40 text-xs text-red-700 dark:text-red-300 flex items-center gap-2 backdrop-blur-sm">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{deepBreakdownError}</span>
                </div>
              )}

              {isDeepBreakingDown ? (
                <div className="p-6 rounded-2xl liquid-glass-surface text-center space-y-2">
                  <Loader2 className="w-5 h-5 animate-spin text-[#166534] mx-auto" />
                  <p className="text-xs font-semibold text-[#1E1E1C] dark:text-[#ECEBE6]">
                    {isFr
                      ? 'MaXi-Ai décortique votre leçon en profondeur (structure, concepts, mécanismes & pièges)...'
                      : 'MaXi-Ai is analyzing the entire lesson in depth...'}
                  </p>
                </div>
              ) : localDeepBreakdown || sheet.ai_course_explanation ? (
                <div className="text-xs sm:text-[13px] text-[#2C2C28] dark:text-[#ECEBE6] whitespace-pre-line leading-relaxed p-4 rounded-2xl liquid-glass-surface">
                  {localDeepBreakdown || sheet.ai_course_explanation}
                </div>
              ) : (
                <div className="p-6 rounded-2xl liquid-glass-surface border-dashed text-center space-y-2 text-xs text-[#66665F] dark:text-[#A3A29B]">
                  <p>
                    {isFr
                      ? 'Cliquez sur « Décortiquer en profondeur maintenant » pour obtenir une analyse exhaustive de toute votre leçon.'
                      : 'Click "Run deep breakdown now" to analyze your entire lesson in depth.'}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* MODE 4: GEMINI LIVE */}
          {rightMode === 'live' && (
            <div className="flex-1 flex flex-col overflow-hidden p-3.5 space-y-3">
              <LiquidWaveCard
                compact
                title={
                  liveStatus === 'idle'
                    ? isFr
                      ? 'Tuteur vocal prêt'
                      : 'Voice tutor ready'
                    : liveStatus === 'connecting'
                    ? isFr
                      ? 'Connexion...'
                      : 'Connecting...'
                    : liveStatus === 'listening'
                    ? isMuted
                      ? isFr
                        ? 'Micro coupé'
                        : 'Muted'
                      : isFr
                      ? 'À l’écoute en direct'
                      : 'Listening live'
                    : liveStatus === 'speaking'
                    ? isFr
                      ? 'Gemini Live parle'
                      : 'Gemini Live speaking'
                    : isFr
                    ? 'Session interrompue'
                    : 'Session interrupted'
                }
                subtitle={activeFocus && isLiveRunning ? activeFocus.label : undefined}
                isActive={liveStatus === 'speaking' || liveStatus === 'listening'}
              >
                {!isLiveRunning ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={selectedVoice}
                        onChange={(e) => setSelectedVoice(e.target.value)}
                        aria-label={isFr ? 'Voix du tuteur' : 'Tutor voice'}
                        className="flex-1 min-w-[140px] rounded-xl liquid-glass-surface px-2.5 py-1.5 text-xs font-medium text-[#181A1F] dark:text-[#F1F3F5] cursor-pointer"
                      >
                        {LIVE_VOICES.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          handleLaunchLiveForPart(
                            selectedPart
                              ? `${selectedPart.marker} ${selectedPart.title}`
                              : sheet.title,
                            selectedPart
                              ? `${selectedPart.marker} ${selectedPart.title} (${selectedPart.parentContext})`
                              : sheet.title
                          )
                        }
                        className="px-3.5 py-1.5 rounded-xl bg-[#166534]/92 hover:bg-[#14532D] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer ring-1 ring-white/25"
                      >
                        <Mic className="w-3.5 h-3.5 text-[#FACC15]" />
                        <span>{isFr ? 'Démarrer' : 'Start Live'}</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          startLiveWithFocus(
                            {
                              area: 'sq3r_survey',
                              label: isFr ? 'SQ3R · Coach Live' : 'SQ3R · Live Coach',
                              promptSeed: isFr
                                ? `Interroge l'élève oralement selon la méthode SQ3R sur « ${selectedPart ? `${selectedPart.marker} ${selectedPart.title}` : sheet.title} » avec des questions curieuses et variées (ex: « Hé, savais-tu que... À ton avis, comment... ? », « Attends, pourquoi... ? »).`
                                : `Quiz the student conversationally in SQ3R style on "${selectedPart ? `${selectedPart.marker} ${selectedPart.title}` : sheet.title}" using varied curious hooks like "Hey, did you know that... In your opinion, how...?".`,
                            },
                            false
                          )
                        }
                        className="px-2.5 py-1 rounded-xl liquid-glass-btn text-[11px] font-semibold text-[#166534] dark:text-[#86EFAC] cursor-pointer"
                      >
                        {isFr ? 'Quiz vocal SQ3R' : 'SQ3R Voice Quiz'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          startLiveWithFocus(
                            {
                              area: 'bloom',
                              label: isFr ? 'Pyramide Bloom · Live' : "Bloom's Pyramid · Live",
                              promptSeed: isFr
                                ? `Interroge l'élève oralement sur la Pyramide de Bloom (Appliquer → Analyser → Évaluer → Créer) à propos de « ${selectedPart ? `${selectedPart.marker} ${selectedPart.title}` : sheet.title} » avec des questions conversationnelles variées.`
                                : `Quiz the student conversationally up Bloom's Pyramid (Apply → Analyze → Evaluate → Create) on "${selectedPart ? `${selectedPart.marker} ${selectedPart.title}` : sheet.title}" using varied engaging hooks.`,
                            },
                            false
                          )
                        }
                        className="px-2.5 py-1 rounded-xl liquid-glass-btn text-[11px] font-semibold text-amber-700 dark:text-amber-300 cursor-pointer"
                      >
                        {isFr ? 'Quiz Pyramide Bloom' : 'Bloom Pyramid Quiz'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={toggleMute}
                      className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                        isMuted
                          ? 'bg-amber-400/30 border border-amber-400/50 text-amber-950 dark:text-amber-100'
                          : 'liquid-glass-btn text-[#181A1F] dark:text-[#F1F3F5]'
                      }`}
                    >
                      {isMuted ? (
                        <MicOff className="w-3.5 h-3.5" />
                      ) : (
                        <Mic className="w-3.5 h-3.5 text-[#166534]" />
                      )}
                      <span>{isMuted ? (isFr ? 'Réactiver' : 'Unmute') : isFr ? 'Muet' : 'Mute'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={stopLiveSession}
                      className="py-1.5 px-3 rounded-xl bg-red-600/90 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <PhoneOff className="w-3.5 h-3.5" />
                      <span>{isFr ? 'Arrêter' : 'Stop'}</span>
                    </button>
                  </div>
                )}
              </LiquidWaveCard>

              {recentToolActions.length > 0 && (
                <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-1">
                  {recentToolActions.slice(0, 2).map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-900 dark:text-emerald-200"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>{t.summary}</span>
                    </div>
                  ))}
                </div>
              )}

              {liveError && (
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{liveError}</span>
                </div>
              )}

              {isLiveRunning && (
                <form onSubmit={handleSendLiveText} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={liveTextPrompt}
                    onChange={(e) => setLiveTextPrompt(e.target.value)}
                    placeholder={
                      isFr ? 'Envoyer un mot ou passage en direct...' : 'Send text to live session...'
                    }
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#D5D3CA] dark:border-[#383733] bg-[#FAF9F5] dark:bg-[#1B1B19] text-xs text-[#1E1E1C] dark:text-[#ECEBE6]"
                  />
                  <button
                    type="submit"
                    disabled={!liveTextPrompt.trim()}
                    className="p-1.5 rounded-lg bg-[#166534] text-white disabled:opacity-40 cursor-pointer"
                    aria-label={isFr ? 'Envoyer au Live' : 'Send to Live'}
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              )}

              <div
                ref={liveScrollRef}
                className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[200px]"
              >
                {liveTranscripts.length === 0 ? (
                  <p className="text-xs text-center text-[#8C8B82] py-6">
                    {isFr
                      ? 'Démarrez Gemini Live pour dialoguer à voix haute sur n’importe quelle partie, remarque ou application du cours.'
                      : 'Start Gemini Live to discuss any course section, remark, or application aloud.'}
                  </p>
                ) : (
                  liveTranscripts.map((item) => (
                    <div
                      key={item.id}
                      className={`p-2.5 rounded-xl text-xs leading-relaxed ${
                        item.role === 'user'
                          ? 'bg-[#166534]/10 dark:bg-[#166534]/25 text-[#14532D] dark:text-[#DCFCE7] ml-4'
                          : 'bg-[#FAF9F5] dark:bg-[#1B1B19] border border-[#E7E5DC] dark:border-[#2E2D28] text-[#1E1E1C] dark:text-[#ECEBE6] mr-4'
                      }`}
                    >
                      <div className="font-bold text-[10px] mb-0.5 opacity-75">
                        {item.role === 'user' ? (isFr ? 'Vous' : 'You') : 'Gemini Live'}
                      </div>
                      <div>{item.text}</div>
                    </div>
                  ))
                )}
              </div>

              {liveTranscripts.length > 0 && (
                <button
                  type="button"
                  onClick={clearLiveTranscripts}
                  className="text-[11px] text-[#8C8B82] hover:text-red-600 flex items-center gap-1 self-end cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{isFr ? 'Vider la transcription' : 'Clear transcript'}</span>
                </button>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};

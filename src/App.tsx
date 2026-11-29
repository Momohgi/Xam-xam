import { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { InputWorkspace, UploadedImage } from './components/InputWorkspace';
import { SheetViewer } from './components/SheetViewer';
import { ChaptersView } from './components/ChaptersView';
import { FlashcardsView } from './components/FlashcardsView';
import { QuizExamView } from './components/QuizExamView';
import { StudyMethodStudio } from './components/StudyMethodStudio';
import { NotebookPresentationView } from './components/NotebookPresentationView';
import { LibraryModal } from './components/LibraryModal';
import { LegalNoticeModal, LegalTab } from './components/LegalNoticeModal';
import {
  StudySheet,
  ActiveTab,
  TutorConversationEntry,
  Flashcard,
  StudyMasteryState,
  OcrLineRedMode,
} from './types/sheet';
import {
  remapOcrOverridesAfterEdit,
  remapOcrRedPhrasesAfterEdit,
} from './utils/courseSectionFormatter';
import {
  getSavedSheets,
  saveSingleSheet,
  deleteSavedSheet,
  clearAllSheets,
  findMatchingSheet,
  fuseStudySheets
} from './utils/storage';
import { OfflineIndicator } from './components/OfflineIndicator';
import { GeminiLiveDock } from './components/GeminiLiveDock';
import { LiquidWaveCard } from './components/LiquidWaveCard';
import { useGeminiLiveTutor } from './hooks/useGeminiLiveTutor';
import { consumeSharedTargetPayload } from './pwaRegister';
import { playCourseOralBreakdown, stopWelcomeGreeting, unlockWelcomeAudio } from './utils/welcomeAudio';
import { getSubjectTheme } from './data/subjectThemes';
import { Sparkles, Square } from 'lucide-react';

export default function App() {
  const [language, setLanguage] = useState<'fr' | 'en'>('fr');
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>(() => {
    if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
      return 'dark';
    }
    try {
      const saved = localStorage.getItem('fiche_theme');
      if (saved === 'dark' || saved === 'light') return saved;
      if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
    } catch {
      // ignore
    }
    return 'light';
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>('sheet');
  const [savedSheets, setSavedSheets] = useState<StudySheet[]>([]);
  const [currentSheet, setCurrentSheet] = useState<StudySheet | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState<boolean>(false);
  const [isLibraryOpen, setIsLibraryOpen] = useState<boolean>(false);
  const [legalModalTab, setLegalModalTab] = useState<LegalTab | null>(null);

  // Pre-configured context for adding next photos to a chapter
  const [presetSubjectId, setPresetSubjectId] = useState<number>(0);
  const [presetChapterTitle, setPresetChapterTitle] = useState<string>('');
  const [presetChapterNumber, setPresetChapterNumber] = useState<number>(1);
  const [presetTargetSheetId, setPresetTargetSheetId] = useState<string>('');
  const [presetImages, setPresetImages] = useState<UploadedImage[]>([]);
  const [presetTextContent, setPresetTextContent] = useState<string>('');
  const [workspaceResetKey, setWorkspaceResetKey] = useState<number>(0);
  const [maxiAiSearchNonce, setMaxiAiSearchNonce] = useState<number>(0);

  // Loading and error states for generation
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingStep, setLoadingStep] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [welcomeState, setWelcomeState] = useState<{
    sheetId: string | null;
    phase: 'idle' | 'speaking' | 'spotlight';
    text: string;
    progress: { partIndex: number; totalParts: number } | null;
  }>({ sheetId: null, phase: 'idle', text: '', progress: null });

  const isFr = language === 'fr';

  useEffect(() => {
    document.documentElement.classList.toggle('dark', themeMode === 'dark');
    try {
      localStorage.setItem('fiche_theme', themeMode);
    } catch {
      // ignore
    }
  }, [themeMode]);

  useEffect(() => {
    const loaded = getSavedSheets();
    setSavedSheets(loaded);
    if (loaded.length > 0) {
      setCurrentSheet(loaded[0]);
    } else {
      setIsCreatingNew(true);
    }

    // Handle PWA Shortcuts & Web Share Target navigation
    const params = new URLSearchParams(window.location.search);
    const actionParam = params.get('action');
    const tabParam = params.get('tab') as ActiveTab | null;
    const isShared = params.get('shared') === '1';

    if (actionParam === 'new') {
      setIsCreatingNew(true);
    } else if (tabParam && ['sheet', 'presentation', 'study', 'chapters', 'flashcards', 'quiz'].includes(tabParam)) {
      setIsCreatingNew(false);
      setActiveTab(tabParam);
    }

    if (isShared || params.has('text') || params.has('title')) {
      (async () => {
        const payload = await consumeSharedTargetPayload();
        const combinedText = [
          payload?.title || params.get('title'),
          payload?.text || params.get('text'),
          payload?.url || params.get('url'),
        ]
          .filter(Boolean)
          .join('\n');

        if (combinedText) {
          setPresetTextContent(combinedText);
        }

        if (payload?.images && payload.images.length > 0) {
          const uploaded: UploadedImage[] = payload.images.map((img, i) => {
            const byteStr = atob(img.base64);
            const arr = new Uint8Array(byteStr.length);
            for (let j = 0; j < byteStr.length; j++) arr[j] = byteStr.charCodeAt(j);
            const blob = new Blob([arr], { type: img.mimeType });
            const file = new File([blob], img.name || `shared-${i + 1}.jpg`, { type: img.mimeType });
            return {
              file,
              preview: `data:${img.mimeType};base64,${img.base64}`,
              base64: img.base64,
              mimeType: img.mimeType,
            };
          });
          setPresetImages(uploaded);
        }

        if (combinedText || (payload?.images && payload.images.length > 0)) {
          setIsCreatingNew(true);
        }

        // Clean URL without reloading
        window.history.replaceState({}, document.title, window.location.pathname);
      })();
    }
  }, []);

  const handleGenerateSheet = async (data: {
    subjectId: number;
    subjectName: string;
    textContent: string;
    ocrTranscript?: string;
    images: Array<{ mimeType: string; data: string }>;
    chapterTitle?: string;
    chapterNumber?: number;
    pageRange?: string;
    targetSheetId?: string;
    isFuseWithExisting?: boolean;
    isContinuation?: boolean;
  }) => {
    unlockWelcomeAudio();
    setIsLoading(true);
    setErrorMessage(null);
    setLoadingStep(
      isFr
        ? "1/3 : Lecture intégrale du cours (sans omission ni résumé)..."
        : "1/3: Reading the full lesson verbatim (zero omissions)..."
    );

    const stepTimer = setTimeout(() => {
      setLoadingStep(
        isFr
          ? "2/3 : Analyse exhaustive, explication complète & pièges du prof..."
          : "2/3: Full unabridged breakdown, chapter alignment & exam traps..."
      );
    }, 2800);

    const stepTimer2 = setTimeout(() => {
      setLoadingStep(
        isFr
          ? "3/3 : Décorticage du cas pratique pas à pas & flashcards..."
          : "3/3: Step-by-step case breakdown & flashcards generation..."
      );
    }, 6500);

    // Pre-resolve existing chapter sheet before calling /api/generate-sheet
    // so continuation lots strictly stay in the SAME chapter and receive prior context
    const targetId = data.targetSheetId || presetTargetSheetId;
    const preMatchedSheet =
      data.isFuseWithExisting || targetId
        ? findMatchingSheet(data.subjectId, data.chapterTitle, data.chapterNumber, targetId)
        : null;
    const isContinuationRequest = Boolean(
      data.isContinuation || data.isFuseWithExisting || targetId || preMatchedSheet
    );
    const existingCourseContext =
      isContinuationRequest && preMatchedSheet
        ? preMatchedSheet.ocr_transcript || preMatchedSheet.cours_detaille || ''
        : undefined;

    try {
      const hasOcrTranscript = Boolean(data.ocrTranscript && data.ocrTranscript.trim());
      const requestPayload = JSON.stringify({
        ...data,
        images: hasOcrTranscript ? [] : data.images,
        hasOcrTranscript,
        chapterTitle: preMatchedSheet?.chapterTitle || data.chapterTitle,
        chapterNumber: preMatchedSheet?.chapterNumber || data.chapterNumber,
        isContinuation: isContinuationRequest,
        existingCourseContext,
        language,
      });

      const callGenerateApi = async () => {
        const doFetch = async () => {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 90000);
          try {
            const resp = await fetch('/api/generate-sheet', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: requestPayload,
              signal: controller.signal,
            });
            const ct = resp.headers.get('content-type') || '';
            if (ct.includes('application/json')) {
              return { ok: resp.ok, json: await resp.json() };
            }
            await resp.text();
            return {
              ok: false,
              json: {
                success: false,
                retryable: true,
                error: isFr
                  ? "Les serveurs de reconnaissance visuelle (OCR) sont momentanément occupés. Veuillez réessayer dans quelques instants."
                  : "The OCR vision servers are temporarily busy. Please try again in a few moments.",
              },
            };
          } catch (err: any) {
            return {
              ok: false,
              json: {
                success: false,
                retryable: true,
                error:
                  err?.name === 'AbortError'
                    ? isFr
                      ? "Délai dépassé lors de la génération. Veuillez réessayer."
                      : "Generation request timed out. Please try again."
                    : err?.message || (isFr ? "Erreur réseau." : "Network error."),
              },
            };
          } finally {
            clearTimeout(timeoutId);
          }
        };

        let res = await doFetch();
        if ((!res.ok || !res.json?.success) && res.json?.retryable && !res.json?.quotaExceeded) {
          await new Promise((resolve) => setTimeout(resolve, 1500));
          res = await doFetch();
        }
        return res;
      };

      const { ok, json: result } = await callGenerateApi();

      clearTimeout(stepTimer);
      clearTimeout(stepTimer2);

      if (!ok || !result?.success) {
        const friendlyErr =
          result?.error || (isFr ? "Erreur lors de la génération." : "Generation error.");
        setErrorMessage(friendlyErr);
        return;
      }

      const cleanResultTitle = String(result.data.title || '')
        .replace(/^(?:fiche\s+de\s+synth[èe]se\s*[:\-–—]?\s*)+/i, '')
        .trim() || result.data.title;

      // Determine final chapter attribution:
      // Priority 1: Pre-matched existing chapter (when fusing/continuing same chapter — NEVER open a new chapter)
      // Priority 2: User explicitly assigned or existing chapter
      // Priority 3: OCR detected chapter / AI identified chapter title
      const detectedChap = result.data.detected_chapter;
      const rawChapterTitle =
        preMatchedSheet?.chapterTitle ||
        data.chapterTitle ||
        (!isContinuationRequest && detectedChap?.has_chapter && detectedChap?.chapter_title) ||
        result.data.chapter_title ||
        `Chapitre 1 : ${cleanResultTitle}`;
      const finalChapterTitle = String(rawChapterTitle)
        .replace(/^(?:fiche\s+de\s+synth[èe]se\s*[:\-–—]?\s*)+/i, '')
        .trim();

      const finalChapterNumber =
        preMatchedSheet?.chapterNumber ||
        data.chapterNumber ||
        (!isContinuationRequest && detectedChap?.has_chapter && detectedChap?.chapter_number) ||
        result.data.chapter_number ||
        1;

      const rawGenerated: StudySheet = {
        id: `sheet-${Date.now()}`,
        createdAt: Date.now(),
        subjectId: data.subjectId,
        subjectName: data.subjectName,
        chapterTitle: finalChapterTitle,
        chapterNumber: finalChapterNumber,
        pageRange: undefined,
        ocr_transcript: data.ocrTranscript || data.textContent,
        savedImages: (data.images || []).map((img) => ({
          data: img.data,
          mimeType: img.mimeType,
        })),
        ...result.data,
        title: cleanResultTitle,
        detected_chapter: isContinuationRequest
          ? { has_chapter: false }
          : result.data.detected_chapter,
      };

      // FUSION LOGIC: If adding continuation notes/photos to an existing fiche or chapter,
      // fuse directly into the same chapter sheet without opening a new chapter!
      const matchingSheet =
        preMatchedSheet ||
        findMatchingSheet(data.subjectId, finalChapterTitle, finalChapterNumber, targetId);

      let sheetToSave: StudySheet;
      if (
        matchingSheet &&
        (isContinuationRequest || matchingSheet.chapterTitle === finalChapterTitle)
      ) {
        sheetToSave = fuseStudySheets(matchingSheet, rawGenerated);
      } else {
        sheetToSave = rawGenerated;
      }

      const updatedList = saveSingleSheet(sheetToSave);
      setSavedSheets(updatedList);
      setCurrentSheet(sheetToSave);
      setIsCreatingNew(false);
      setActiveTab('sheet');

      // Launch Gemini Live voice breakdown immediately after OCR + sheet generation
      startOralBreakdownForSheet(sheetToSave);

      // Clear preset parameters once consumed
      setPresetChapterTitle('');
      setPresetTargetSheetId('');
      setPresetImages([]);
      setPresetTextContent('');
    } catch (err: any) {
      clearTimeout(stepTimer);
      clearTimeout(stepTimer2);
      console.warn("Generate sheet error:", err?.message || err);
      setErrorMessage(err?.message || (isFr ? "Une erreur est survenue lors de l'analyse." : "An error occurred during analysis."));
    } finally {
      setIsLoading(false);
      setLoadingStep('');
    }
  };

  const startOralBreakdownForSheet = (targetSheet: StudySheet) => {
    playCourseOralBreakdown(targetSheet, language, {
      onSegmentStart: ({ text, partIndex, totalParts }) => {
        setWelcomeState({
          sheetId: targetSheet.id,
          phase: 'speaking',
          text,
          progress: { partIndex, totalParts },
        });
      },
      onFullExplanationReady: (fullExplanation) => {
        setSavedSheets((prevSheets) => {
          const base = prevSheets.find((s) => s.id === targetSheet.id) || targetSheet;
          const updatedSheet: StudySheet = {
            ...base,
            ai_course_explanation: fullExplanation,
            updatedAt: Date.now(),
          };
          return saveSingleSheet(updatedSheet);
        });
        setCurrentSheet((prevCurrent) =>
          prevCurrent && prevCurrent.id === targetSheet.id
            ? { ...prevCurrent, ai_course_explanation: fullExplanation, updatedAt: Date.now() }
            : prevCurrent
        );
      },
      onEnd: () => {
        setWelcomeState((prev) =>
          prev.sheetId === targetSheet.id ? { ...prev, phase: 'spotlight', progress: null } : prev
        );
      },
    });
  };

  const handleUpdateConversation = (sheetId: string, entries: TutorConversationEntry[]) => {
    setSavedSheets((prevSheets) => {
      const base = prevSheets.find((s) => s.id === sheetId);
      if (!base) return prevSheets;
      const updatedSheet: StudySheet = {
        ...base,
        tutor_conversation: entries,
        updatedAt: Date.now(),
      };
      return saveSingleSheet(updatedSheet);
    });
    setCurrentSheet((prevCurrent) =>
      prevCurrent && prevCurrent.id === sheetId
        ? { ...prevCurrent, tutor_conversation: entries, updatedAt: Date.now() }
        : prevCurrent
    );
  };

  const handleUpdateAiCourseExplanation = (sheetId: string, aiCourseExplanation: string) => {
    const now = Date.now();
    setSavedSheets((prevSheets) => {
      const base = prevSheets.find((s) => s.id === sheetId);
      if (!base) return prevSheets;
      return saveSingleSheet({
        ...base,
        ai_course_explanation: aiCourseExplanation,
        updatedAt: now,
      });
    });
    setCurrentSheet((prevCurrent) =>
      prevCurrent && prevCurrent.id === sheetId
        ? { ...prevCurrent, ai_course_explanation: aiCourseExplanation, updatedAt: now }
        : prevCurrent
    );
  };

  const handleUpdateOcrTranscript = (sheetId: string, ocrTranscript: string) => {
    const now = Date.now();
    const targetSheet =
      (currentSheet && currentSheet.id === sheetId ? currentSheet : null) ||
      savedSheets.find((s) => s.id === sheetId);
    const remappedOverrides = remapOcrOverridesAfterEdit(
      targetSheet?.ocr_transcript || '',
      ocrTranscript,
      targetSheet?.ocr_line_overrides
    );
    const remappedPhrases = remapOcrRedPhrasesAfterEdit(
      targetSheet?.ocr_transcript || '',
      ocrTranscript,
      targetSheet?.ocr_red_phrases
    );

    setSavedSheets((prevSheets) => {
      const base = prevSheets.find((s) => s.id === sheetId) || (targetSheet?.id === sheetId ? targetSheet : undefined);
      if (!base) return prevSheets;
      return saveSingleSheet({
        ...base,
        ocr_transcript: ocrTranscript,
        ocr_line_overrides: remappedOverrides,
        ocr_red_phrases: remappedPhrases,
        updatedAt: now,
      });
    });
    setCurrentSheet((prevCurrent) =>
      prevCurrent && prevCurrent.id === sheetId
        ? {
            ...prevCurrent,
            ocr_transcript: ocrTranscript,
            ocr_line_overrides: remappedOverrides,
            ocr_red_phrases: remappedPhrases,
            updatedAt: now,
          }
        : prevCurrent
    );
  };

  const handleUpdateOcrLineOverrides = (
    sheetId: string,
    overrides: Record<number, OcrLineRedMode>
  ) => {
    const now = Date.now();
    const targetSheet =
      (currentSheet && currentSheet.id === sheetId ? currentSheet : null) ||
      savedSheets.find((s) => s.id === sheetId);
    if (!targetSheet) return;

    const cleaned: Record<number, OcrLineRedMode> = {};
    for (const [k, v] of Object.entries(overrides)) {
      const idx = Number(k);
      if (Number.isInteger(idx) && v && v !== 'auto') {
        cleaned[idx] = v;
      }
    }
    const nextOverrides = Object.keys(cleaned).length > 0 ? cleaned : undefined;

    setSavedSheets((prevSheets) => {
      const base = prevSheets.find((s) => s.id === sheetId) || targetSheet;
      return saveSingleSheet({
        ...base,
        ocr_line_overrides: nextOverrides,
        updatedAt: now,
      });
    });
    setCurrentSheet((prevCurrent) =>
      prevCurrent && prevCurrent.id === sheetId
        ? { ...prevCurrent, ocr_line_overrides: nextOverrides, updatedAt: now }
        : prevCurrent
    );
  };

  const handleUpdateOcrRedPhrases = (
    sheetId: string,
    phrasesByLine: Record<number, string[]>
  ) => {
    const now = Date.now();
    const targetSheet =
      (currentSheet && currentSheet.id === sheetId ? currentSheet : null) ||
      savedSheets.find((s) => s.id === sheetId);
    if (!targetSheet) return;

    const cleaned: Record<number, string[]> = {};
    for (const [k, list] of Object.entries(phrasesByLine)) {
      const idx = Number(k);
      if (Number.isInteger(idx) && Array.isArray(list)) {
        const unique = Array.from(new Set(list.map((s) => s.trim()).filter(Boolean)));
        if (unique.length > 0) {
          cleaned[idx] = unique;
        }
      }
    }
    const nextPhrases = Object.keys(cleaned).length > 0 ? cleaned : undefined;

    setSavedSheets((prevSheets) => {
      const base = prevSheets.find((s) => s.id === sheetId) || targetSheet;
      return saveSingleSheet({
        ...base,
        ocr_red_phrases: nextPhrases,
        updatedAt: now,
      });
    });
    setCurrentSheet((prevCurrent) =>
      prevCurrent && prevCurrent.id === sheetId
        ? { ...prevCurrent, ocr_red_phrases: nextPhrases, updatedAt: now }
        : prevCurrent
    );
  };

  const handleAddFlashcard = (
    sheetId: string,
    card: Flashcard
  ): { added: boolean; duplicate?: boolean; limitReached?: boolean; total: number } => {
    const targetSheet =
      (currentSheet && currentSheet.id === sheetId ? currentSheet : null) ||
      savedSheets.find((s) => s.id === sheetId);
    const existingCards = targetSheet?.flashcards || [];
    const normalizedFront = card.front.trim().toLowerCase();
    const normalizedBack = card.back.trim().toLowerCase();

    if (!normalizedFront || !normalizedBack) {
      return { added: false, total: existingCards.length };
    }

    const isDup = existingCards.some(
      (c) =>
        c.front.trim().toLowerCase() === normalizedFront ||
        (c.back.trim().toLowerCase() === normalizedBack && c.front.trim().toLowerCase() === normalizedFront)
    );
    if (isDup) {
      return { added: false, duplicate: true, total: existingCards.length };
    }

    if (existingCards.length >= 30) {
      return { added: false, limitReached: true, total: existingCards.length };
    }

    const nextCards: Flashcard[] = [
      ...existingCards,
      { front: card.front.trim(), back: card.back.trim() },
    ];

    setSavedSheets((prevSheets) => {
      const base = prevSheets.find((s) => s.id === sheetId) || targetSheet;
      if (!base) return prevSheets;
      const updatedSheet: StudySheet = {
        ...base,
        flashcards: nextCards,
        updatedAt: Date.now(),
      };
      return saveSingleSheet(updatedSheet);
    });
    setCurrentSheet((prevCurrent) =>
      prevCurrent && prevCurrent.id === sheetId
        ? { ...prevCurrent, flashcards: nextCards, updatedAt: Date.now() }
        : prevCurrent
    );

    return { added: true, total: nextCards.length };
  };

  const handleRemoveFlashcard = (sheetId: string, cardIndex: number) => {
    const targetSheet =
      (currentSheet && currentSheet.id === sheetId ? currentSheet : null) ||
      savedSheets.find((s) => s.id === sheetId);
    if (!targetSheet) return;
    const nextCards = (targetSheet.flashcards || []).filter((_, idx) => idx !== cardIndex);

    setSavedSheets((prevSheets) => {
      const base = prevSheets.find((s) => s.id === sheetId) || targetSheet;
      const updatedSheet: StudySheet = {
        ...base,
        flashcards: nextCards,
        updatedAt: Date.now(),
      };
      return saveSingleSheet(updatedSheet);
    });
    setCurrentSheet((prevCurrent) =>
      prevCurrent && prevCurrent.id === sheetId
        ? { ...prevCurrent, flashcards: nextCards, updatedAt: Date.now() }
        : prevCurrent
    );
  };

  const handleUpdateStudyMastery = (
    sheetId: string,
    updater: (prev: StudyMasteryState | undefined) => StudyMasteryState
  ) => {
    const targetSheet =
      (currentSheet && currentSheet.id === sheetId ? currentSheet : null) ||
      savedSheets.find((s) => s.id === sheetId);
    if (!targetSheet) return;

    const nextMastery = updater(targetSheet.study_mastery);
    const now = Date.now();

    setSavedSheets((prevSheets) => {
      const base = prevSheets.find((s) => s.id === sheetId) || targetSheet;
      const updatedSheet: StudySheet = {
        ...base,
        study_mastery: nextMastery,
        updatedAt: now,
      };
      return saveSingleSheet(updatedSheet);
    });
    setCurrentSheet((prevCurrent) =>
      prevCurrent && prevCurrent.id === sheetId
        ? { ...prevCurrent, study_mastery: nextMastery, updatedAt: now }
        : prevCurrent
    );
  };

  const liveTutor = useGeminiLiveTutor({
    sheet: currentSheet,
    language,
    onUpdateConversation: handleUpdateConversation,
    onUpdateStudyMastery: handleUpdateStudyMastery,
    onAddFlashcard: handleAddFlashcard,
  });

  const handleSaveToLibrary = () => {
    if (!currentSheet) return;
    const updated = saveSingleSheet(currentSheet);
    setSavedSheets(updated);
  };

  const dismissWelcome = () => {
    stopWelcomeGreeting();
    setWelcomeState({ sheetId: null, phase: 'idle', text: '', progress: null });
  };

  const handleDeleteSheet = (id: string) => {
    if (welcomeState.sheetId === id) {
      dismissWelcome();
    }
    const updated = deleteSavedSheet(id);
    setSavedSheets(updated);
    if (currentSheet?.id === id) {
      if (updated.length > 0) {
        setCurrentSheet(updated[0]);
      } else {
        setCurrentSheet(null);
        setIsCreatingNew(true);
      }
    }
  };

  const handleClearAllSheets = () => {
    dismissWelcome();
    clearAllSheets();
    setSavedSheets([]);
    setCurrentSheet(null);
    setIsCreatingNew(true);
  };

  // Helper to open workspace configured to continue/fuse into an existing chapter or sheet
  const handleContinueChapter = (
    subjectId: number,
    chapterTitle: string,
    chapterNumber: number,
    targetSheetId?: string
  ) => {
    dismissWelcome();
    setPresetSubjectId(subjectId);
    setPresetChapterTitle(chapterTitle);
    setPresetChapterNumber(chapterNumber);
    setPresetTargetSheetId(targetSheetId || '');
    setPresetImages([]);
    setPresetTextContent('');
    setWorkspaceResetKey((k) => k + 1);
    setIsCreatingNew(true);
    setErrorMessage(null);
  };

  const isCurrentSheetSaved = Boolean(
    currentSheet && savedSheets.some((s) => s.id === currentSheet.id)
  );
  const activeAccentColor = currentSheet
    ? getSubjectTheme(currentSheet.subjectId).accentColor
    : '#166534';

  return (
    <div
      style={{ '--dynamic-accent': activeAccentColor } as React.CSSProperties}
      className="min-h-screen relative isolate bg-[#EAECEF] dark:bg-[#0D0F13] text-[#181A1F] dark:text-[#F1F3F5] flex flex-col font-sans transition-colors overflow-x-hidden"
    >
      {/* Dynamic Translucent Ambient Mesh Backdrop for Apple Liquid Glass Refraction */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden no-print"
      >
        <div
          className="absolute -top-36 -left-28 w-[34rem] h-[34rem] rounded-full blur-[110px] opacity-30 dark:opacity-28 transition-colors duration-700"
          style={{ background: activeAccentColor }}
        />
        <div
          className="absolute top-[28%] -right-32 w-[32rem] h-[32rem] rounded-full blur-[120px] opacity-25 dark:opacity-20"
          style={{ background: '#0EA5E9' }}
        />
        <div
          className="absolute -bottom-36 left-[24%] w-[36rem] h-[28rem] rounded-full blur-[120px] opacity-20 dark:opacity-18"
          style={{ background: '#10B981' }}
        />
      </div>

      {/* Top Bar matching Top Bar Contract */}
      <Header
        activeTab={isCreatingNew ? 'sheet' : activeTab}
        setActiveTab={(tab) => {
          if (tab !== 'sheet' && tab !== 'presentation') {
            dismissWelcome();
          }
          setIsCreatingNew(false);
          setActiveTab(tab);
        }}
        language={language}
        setLanguage={setLanguage}
        themeMode={themeMode}
        onToggleTheme={() => setThemeMode((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        savedCount={savedSheets.length}
        onNewSheetClick={() => {
          dismissWelcome();
          setIsCreatingNew(true);
          setPresetChapterTitle('');
          setPresetTargetSheetId('');
          setPresetImages([]);
          setPresetTextContent('');
          setWorkspaceResetKey((k) => k + 1);
          setErrorMessage(null);
        }}
      />

      {/* Main Workspace Area */}
      <main className="flex-1">
        {isCreatingNew ? (
          <InputWorkspace
            key={workspaceResetKey}
            onGenerate={handleGenerateSheet}
            isLoading={isLoading}
            loadingStep={loadingStep}
            error={errorMessage}
            language={language}
            initialSubjectId={presetSubjectId}
            initialChapterTitle={presetChapterTitle}
            initialChapterNumber={presetChapterNumber}
            initialImages={presetImages}
            initialTargetSheetId={presetTargetSheetId}
            initialTextContent={presetTextContent}
          />
        ) : (
          <>
            {activeTab === 'chapters' && (
              <ChaptersView
                sheets={savedSheets}
                language={language}
                onSelectSheet={(sheet) => {
                  if (sheet.id !== welcomeState.sheetId) dismissWelcome();
                  setCurrentSheet(sheet);
                  setIsCreatingNew(false);
                  setActiveTab('sheet');
                }}
                onDeleteSheet={handleDeleteSheet}
                onContinueChapter={handleContinueChapter}
                onClearAllChapters={handleClearAllSheets}
                onNewChapterClick={() => {
                  dismissWelcome();
                  setIsCreatingNew(true);
                  setPresetChapterTitle('');
                  setPresetTargetSheetId('');
                  setPresetImages([]);
                  setPresetTextContent('');
                  setWorkspaceResetKey((k) => k + 1);
                  setErrorMessage(null);
                }}
              />
            )}

            {activeTab === 'sheet' && currentSheet && (
              <SheetViewer
                sheet={currentSheet}
                language={language}
                onSaveToLibrary={handleSaveToLibrary}
                isSaved={isCurrentSheetSaved}
                onGoToFlashcards={() => {
                  dismissWelcome();
                  setActiveTab('flashcards');
                }}
                onGoToQuiz={() => {
                  dismissWelcome();
                  setActiveTab('quiz');
                }}
                onGoToStudyMethods={() => {
                  dismissWelcome();
                  setActiveTab('study');
                }}
                onGoToPresentation={() => {
                  setActiveTab('presentation');
                }}
                onGoToOcrSearch={() => {
                  setMaxiAiSearchNonce(Date.now());
                  setActiveTab('presentation');
                }}
                onViewAllChapters={() => {
                  dismissWelcome();
                  setActiveTab('chapters');
                }}
                onContinueChapter={(targetSheetId) => {
                  if (currentSheet) {
                    handleContinueChapter(
                      currentSheet.subjectId,
                      currentSheet.chapterTitle || `Chapitre ${currentSheet.chapterNumber || 1}`,
                      currentSheet.chapterNumber || 1,
                      targetSheetId || currentSheet.id
                    );
                  }
                }}
              />
            )}

            {activeTab === 'presentation' && currentSheet && (
              <NotebookPresentationView
                sheet={currentSheet}
                language={language}
                liveTutor={liveTutor}
                onBackToSheet={() => setActiveTab('sheet')}
                onUpdateConversation={(entries) => handleUpdateConversation(currentSheet.id, entries)}
                onUpdateOcrTranscript={(ocrText) => handleUpdateOcrTranscript(currentSheet.id, ocrText)}
                onUpdateOcrLineOverrides={(overrides) =>
                  handleUpdateOcrLineOverrides(currentSheet.id, overrides)
                }
                onUpdateOcrRedPhrases={(phrases) =>
                  handleUpdateOcrRedPhrases(currentSheet.id, phrases)
                }
                onUpdateAiCourseExplanation={(txt) =>
                  handleUpdateAiCourseExplanation(currentSheet.id, txt)
                }
                onAddFlashcard={(card) => handleAddFlashcard(currentSheet.id, card)}
                focusSearchNonce={maxiAiSearchNonce}
                welcomePhase={welcomeState.sheetId === currentSheet.id ? welcomeState.phase : 'idle'}
                welcomeText={welcomeState.sheetId === currentSheet.id ? welcomeState.text : ''}
                onDismissWelcome={dismissWelcome}
                onReplayOralCourse={() => {
                  if (!currentSheet) return;
                  unlockWelcomeAudio();
                  startOralBreakdownForSheet(currentSheet);
                }}
              />
            )}

            {activeTab === 'study' && currentSheet && (
              <StudyMethodStudio
                sheet={currentSheet}
                language={language}
                onBackToSheet={() => setActiveTab('sheet')}
                onGoToFlashcards={() => setActiveTab('flashcards')}
                onGoToQuiz={() => setActiveTab('quiz')}
                onGoToMaXiAi={() => setActiveTab('presentation')}
                onUpdateStudyMastery={(updater) => handleUpdateStudyMastery(currentSheet.id, updater)}
                onLaunchLive={(focus) => liveTutor.startLiveWithFocus(focus, true)}
              />
            )}

            {activeTab === 'flashcards' && currentSheet && (
              <FlashcardsView
                sheet={currentSheet}
                language={language}
                onBackToSheet={() => setActiveTab('sheet')}
                onAddFlashcard={(card) => handleAddFlashcard(currentSheet.id, card)}
                onRemoveFlashcard={(idx) => handleRemoveFlashcard(currentSheet.id, idx)}
                onUpdateStudyMastery={(updater) => handleUpdateStudyMastery(currentSheet.id, updater)}
                onLaunchLive={(focus) => liveTutor.startLiveWithFocus(focus, true)}
              />
            )}

            {activeTab === 'quiz' && currentSheet && (
              <QuizExamView
                sheet={currentSheet}
                language={language}
                onBackToSheet={() => setActiveTab('sheet')}
                onUpdateStudyMastery={(updater) => handleUpdateStudyMastery(currentSheet.id, updater)}
                onLaunchLive={(focus) => liveTutor.startLiveWithFocus(focus, true)}
              />
            )}
          </>
        )}
      </main>

      {/* Library Drawer/Modal (Secondary fallback) */}
      <LibraryModal
        sheets={savedSheets}
        isOpen={isLibraryOpen}
        onClose={() => setIsLibraryOpen(false)}
        onSelectSheet={(sheet) => {
          if (sheet.id !== welcomeState.sheetId) dismissWelcome();
          setCurrentSheet(sheet);
          setIsCreatingNew(false);
          setActiveTab('sheet');
        }}
        onDeleteSheet={handleDeleteSheet}
        onContinueChapter={handleContinueChapter}
        language={language}
      />

      {/* Minimal Footer with Legal Notices */}
      <footer className="border-t border-white/60 dark:border-white/10 py-4 px-4 text-center text-xs text-[#6B7280] dark:text-[#9CA3AF] no-print bg-white/45 dark:bg-[#14161B]/50 backdrop-blur-md">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-4">
          <p>
            {isFr
              ? "Fiche Intelligente · Enregistrement 100% local"
              : "Fiche Intelligente · Saved locally"}
          </p>
          <span className="hidden sm:inline text-[#9CA3AF]/60">·</span>
          <nav
            aria-label={isFr ? 'Informations légales' : 'Legal information'}
            className="flex flex-wrap items-center justify-center gap-3"
          >
            <button
              type="button"
              onClick={() => setLegalModalTab('mentions')}
              className="hover:text-[#166534] dark:hover:text-[#86EFAC] underline-offset-4 hover:underline transition-colors cursor-pointer"
            >
              {isFr ? 'Mentions légales' : 'Legal Notice'}
            </button>
            <span className="text-[#9CA3AF]/50">·</span>
            <button
              type="button"
              onClick={() => setLegalModalTab('privacy')}
              className="hover:text-[#166534] dark:hover:text-[#86EFAC] underline-offset-4 hover:underline transition-colors cursor-pointer"
            >
              {isFr ? 'Confidentialité' : 'Privacy'}
            </button>
            <span className="text-[#9CA3AF]/50">·</span>
            <button
              type="button"
              onClick={() => setLegalModalTab('terms')}
              className="hover:text-[#166534] dark:hover:text-[#86EFAC] underline-offset-4 hover:underline transition-colors cursor-pointer"
            >
              {isFr ? "Conditions d'utilisation" : 'Terms of Use'}
            </button>
          </nav>
        </div>
      </footer>

      {/* Legal Notices & Privacy Modal */}
      <LegalNoticeModal
        isOpen={legalModalTab !== null}
        initialTab={legalModalTab || 'mentions'}
        onClose={() => setLegalModalTab(null)}
        language={language}
      />

      {/* Transient Liquid Glass Gemini Live Audio Controller while speaking post-OCR outside MaXi-Ai */}
      {!isCreatingNew &&
        currentSheet &&
        activeTab !== 'presentation' &&
        welcomeState.sheetId === currentSheet.id &&
        welcomeState.phase === 'speaking' && (
          <div className="fixed bottom-4 right-4 z-40 w-[min(92vw,380px)] no-print">
            <LiquidWaveCard
              compact
              title={isFr ? 'Gemini Live · Lecture du cours' : 'Gemini Live · Course Breakdown'}
              subtitle={currentSheet.subjectName}
              transcript={welcomeState.text}
              isActive={true}
            >
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('presentation')}
                  className="px-3 py-1.5 rounded-xl bg-[#166534]/90 hover:bg-[#14532D] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer ring-1 ring-white/20"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#FACC15]" />
                  <span>{isFr ? 'Ouvrir dans MaXi-Ai' : 'Open in MaXi-Ai'}</span>
                </button>
                <button
                  type="button"
                  onClick={dismissWelcome}
                  className="px-3 py-1.5 rounded-xl bg-red-600/90 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Square className="w-3 h-3" />
                  <span>{isFr ? 'Arrêter' : 'Stop'}</span>
                </button>
              </div>
            </LiquidWaveCard>
          </div>
        )}

      {/* Persistent Gemini Live Floating Companion across study tabs (hidden on Fiche & MaXi-Ai) */}
      {!isCreatingNew && currentSheet && activeTab !== 'presentation' && activeTab !== 'sheet' && (
        <GeminiLiveDock
          liveTutor={liveTutor}
          sheetTitle={currentSheet.title}
          language={language}
        />
      )}

      {/* PWA Offline Notification Indicator */}
      <OfflineIndicator language={language} />
    </div>
  );
}

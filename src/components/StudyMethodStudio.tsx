import React, { useEffect, useMemo, useState } from 'react';
import {
  AdaptiveCourseToolkit,
  AdaptiveJournalLine,
  BloomHigherLevel,
  LiveStudyFocusContext,
  PracticeGapItem,
  SQ3RAiQuestionItem,
  SQ3RProgressState,
  StudyMasteryState,
  StudySheet,
} from '../types/sheet';
import { getSubjectTheme } from '../data/subjectThemes';
import { evaluateSafeFormula } from '../utils/safeFormulaEval';
import {
  SPACED_REPETITION_DAYS,
  buildDefaultBloomChallenges,
  evaluateReciteRecall,
  extractSurveyOutline,
  getDefaultBloom,
  getDefaultSQ3R,
  getDefaultSpacedRepetition,
  getSpacedRepetitionMilestones,
} from '../utils/studyMethods';
import {
  StructuredCoursePart,
  StructuredPartKind,
} from '../utils/courseSectionFormatter';
import { playPartVerbatimAudio, stopWelcomeGreeting } from '../utils/welcomeAudio';
import {
  BookOpen,
  Calculator,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  Compass,
  Eye,
  EyeOff,
  HelpCircle,
  Languages,
  Layers,
  Lightbulb,
  Loader2,
  Mountain,
  Plus,
  Radio,
  RefreshCw,
  Scale,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
  Target,
  Trash2,
  Volume2,
  Wand2,
  Wrench,
} from 'lucide-react';

interface StudyMethodStudioProps {
  sheet: StudySheet;
  language: 'fr' | 'en';
  onBackToSheet: () => void;
  onGoToFlashcards: () => void;
  onGoToQuiz: () => void;
  onGoToMaXiAi?: () => void;
  onUpdateStudyMastery: (updater: (prev: StudyMasteryState | undefined) => StudyMasteryState) => void;
  onLaunchLive?: (focus: LiveStudyFocusContext) => void;
}

type StudioSection = 'sq3r' | 'bloom' | 'spaced' | 'adaptive';

const BLOOM_META: Array<{
  level: BloomHigherLevel;
  tierNumber: number;
  labelFr: string;
  labelEn: string;
  verbFr: string;
  verbEn: string;
  colorClass: string;
  badgeBg: string;
  widthPct: string;
}> = [
  {
    level: 'create',
    tierNumber: 6,
    labelFr: '6. Créer (Sommet)',
    labelEn: '6. Create (Peak)',
    verbFr: 'Concevoir, synthétiser, inventer un cas',
    verbEn: 'Design, synthesize, formulate original work',
    colorClass: 'from-amber-500 to-yellow-500 text-stone-950 border-amber-400',
    badgeBg: 'bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200',
    widthPct: 'w-[58%]',
  },
  {
    level: 'evaluate',
    tierNumber: 5,
    labelFr: '5. Évaluer',
    labelEn: '5. Evaluate',
    verbFr: 'Critiquer, justifier, juger les limites',
    verbEn: 'Critique, justify, weigh limits & validity',
    colorClass: 'from-emerald-600 to-teal-600 text-white border-emerald-500',
    badgeBg: 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200',
    widthPct: 'w-[68%]',
  },
  {
    level: 'analyze',
    tierNumber: 4,
    labelFr: '4. Analyser',
    labelEn: '4. Analyze',
    verbFr: 'Comparer, relier cause-effet, déjouer les pièges',
    verbEn: 'Compare, trace cause-effect, spot traps',
    colorClass: 'from-sky-600 to-blue-600 text-white border-sky-500',
    badgeBg: 'bg-sky-100 dark:bg-sky-950/50 text-sky-900 dark:text-sky-200',
    widthPct: 'w-[78%]',
  },
  {
    level: 'apply',
    tierNumber: 3,
    labelFr: '3. Appliquer',
    labelEn: '3. Apply',
    verbFr: 'Utiliser la formule ou règle sur un cas réel',
    verbEn: 'Apply rule or formula to solve a concrete case',
    colorClass: 'from-indigo-600 to-violet-600 text-white border-indigo-500',
    badgeBg: 'bg-indigo-100 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200',
    widthPct: 'w-[88%]',
  },
];

export const StudyMethodStudio: React.FC<StudyMethodStudioProps> = ({
  sheet,
  language,
  onBackToSheet,
  onGoToFlashcards,
  onGoToQuiz,
  onGoToMaXiAi,
  onUpdateStudyMastery,
  onLaunchLive,
}) => {
  const isFr = language === 'fr';
  const theme = getSubjectTheme(sheet.subjectId);

  const [activeSection, setActiveSection] = useState<StudioSection>('sq3r');
  const [newQuestionInput, setNewQuestionInput] = useState('');
  const [selectedBloomLevel, setSelectedBloomLevel] = useState<BloomHigherLevel>('apply');
  const [showBloomHint, setShowBloomHint] = useState<Record<string, boolean>>({});
  const [showBloomGuide, setShowBloomGuide] = useState<Record<string, boolean>>({});
  const [isGeneratingBloom, setIsGeneratingBloom] = useState(false);
  const [isEvaluatingBloom, setIsEvaluatingBloom] = useState(false);
  const [bloomNotice, setBloomNotice] = useState<string | null>(null);

  // Interactive AI SQ3R conversational questions (Step 2)
  const [isGeneratingSq3rAi, setIsGeneratingSq3rAi] = useState(false);
  const [evaluatingSq3rId, setEvaluatingSq3rId] = useState<string | null>(null);
  const [showSq3rHint, setShowSq3rHint] = useState<Record<string, boolean>>({});
  const [sq3rAiNotice, setSq3rAiNotice] = useState<string | null>(null);

  // Semantic AI evaluation for SQ3R Step 4 (Recite)
  const [isEvaluatingReciteAi, setIsEvaluatingReciteAi] = useState(false);
  const [reciteAiResult, setReciteAiResult] = useState<{
    scorePercent: number;
    matchedConcepts: string[];
    missingConcepts: string[];
    feedback: string;
  } | null>(null);

  // Subject & course adaptive toolkit generation
  const [isGeneratingAdaptive, setIsGeneratingAdaptive] = useState(false);
  const [adaptiveError, setAdaptiveError] = useState<string | null>(null);

  // Adaptive Lab local interactive states
  const [formulaVarValues, setFormulaVarValues] = useState<Record<string, number>>({});
  const [journalDraftLines, setJournalDraftLines] = useState<AdaptiveJournalLine[]>([
    { side: 'debit', accountLabel: '', amount: 0, explanation: '' },
    { side: 'credit', accountLabel: '', amount: 0, explanation: '' },
  ]);
  const [showJournalCorrection, setShowJournalCorrection] = useState(false);
  const [dialecticModelVisible, setDialecticModelVisible] = useState<Record<number, boolean>>({});
  const [isEvaluatingLab, setIsEvaluatingLab] = useState(false);
  const [labFeedback, setLabFeedback] = useState<string | null>(null);
  const [translationInputs, setTranslationInputs] = useState<Record<number, string>>({});
  const [translationFeedback, setTranslationFeedback] = useState<Record<number, string>>({});
  const [translatingIdx, setTranslatingIdx] = useState<number | null>(null);
  const [showTranslationKey, setShowTranslationKey] = useState<Record<number, boolean>>({});
  const [revealedConceptPairs, setRevealedConceptPairs] = useState<Record<number, boolean>>({});
  const [revealedCausalityCount, setRevealedCausalityCount] = useState<number>(1);
  const [readingPartId, setReadingPartId] = useState<string | null>(null);
  const [expandedSurveyPartId, setExpandedSurveyPartId] = useState<string | null>(null);

  const sq3r = useMemo(() => getDefaultSQ3R(sheet), [sheet]);
  const surveyOutline = useMemo(() => extractSurveyOutline(sheet, language), [sheet, language]);
  const srsMilestones = useMemo(() => getSpacedRepetitionMilestones(sheet, language), [sheet, language]);
  const bloomState = useMemo(() => getDefaultBloom(sheet, language), [sheet, language]);
  const adaptiveToolkit: AdaptiveCourseToolkit | undefined = sheet.study_mastery?.adaptiveToolkit;
  const gaps: PracticeGapItem[] = sheet.study_mastery?.gaps || [];
  const openGapsCount = gaps.filter((g) => g.status === 'open').length;

  // Initialize formula slider values whenever formulaLab changes
  useEffect(() => {
    if (adaptiveToolkit?.formulaLab?.variables?.length) {
      const defaults: Record<string, number> = {};
      adaptiveToolkit.formulaLab.variables.forEach((v) => {
        defaults[v.key] = v.defaultValue;
      });
      setFormulaVarValues(defaults);
    }
  }, [adaptiveToolkit?.generatedAt, adaptiveToolkit?.formulaLab]);

  // Reset local transient lab feedback on sheet change & stop audio on unmount
  useEffect(() => {
    stopWelcomeGreeting();
    setReadingPartId(null);
    setExpandedSurveyPartId(null);
    setReciteAiResult(null);
    setAdaptiveError(null);
    setLabFeedback(null);
    setShowJournalCorrection(false);
    setRevealedConceptPairs({});
    setRevealedCausalityCount(1);
    return () => {
      stopWelcomeGreeting();
    };
  }, [sheet.id]);

  const handleReadSurveyPart = async (part: StructuredCoursePart) => {
    if (readingPartId === part.id) {
      stopWelcomeGreeting();
      setReadingPartId(null);
      return;
    }

    stopWelcomeGreeting();
    const partTitle = part.redSegment || `${part.marker} ${part.title}`.trim() || part.raw;
    const scopeText = (part.sectionScopeLines.length > 0 ? part.sectionScopeLines : [part.raw, ...part.bodyLines]).join('\n');
    setReadingPartId(part.id);

    await playPartVerbatimAudio(sheet, partTitle, scopeText, language, {
      onEnd: () => {
        setReadingPartId((curr) => (curr === part.id ? null : curr));
      },
    });
  };

  const getSurveyIndentClass = (kind: StructuredPartKind) => {
    switch (kind) {
      case 'section':
      case 'intro':
      case 'roman':
        return '';
      case 'upper_alpha':
        return 'pl-2.5';
      case 'arabic':
        return 'pl-5';
      case 'lower_alpha':
      case 'mixed_sub':
        return 'pl-7';
      default:
        return '';
    }
  };

  const sq3rCompletedCount = [
    sq3r.surveyDone,
    sq3r.questionDone,
    sq3r.readDone,
    sq3r.reciteDone,
    sq3r.reviewDone,
  ].filter(Boolean).length;

  const bloomCompletedCount = bloomState.challenges.filter((c) => c.completed).length;
  const srsCompletedCount = srsMilestones.filter((m) => m.status === 'completed').length;

  const reciteEval = useMemo(() => {
    if (!sq3r.reciteNotes.trim()) return null;
    return evaluateReciteRecall(sq3r.reciteNotes, sheet);
  }, [sq3r.reciteNotes, sheet]);

  const combinedGuidingQuestions = useMemo(() => {
    const aiQs = adaptiveToolkit?.sq3rCustomQuestions || [];
    return Array.from(new Set([...aiQs, ...surveyOutline.guidingQuestions])).slice(0, 8);
  }, [adaptiveToolkit?.sq3rCustomQuestions, surveyOutline.guidingQuestions]);

  const updateSQ3R = (patch: Partial<SQ3RProgressState>) => {
    onUpdateStudyMastery((prev) => {
      const current = prev?.sq3r || getDefaultSQ3R(sheet);
      return {
        ...prev,
        sq3r: {
          ...current,
          ...patch,
        },
      };
    });
  };

  const handleAddCustomQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    const q = newQuestionInput.trim();
    if (!q) return;
    updateSQ3R({
      customQuestions: [...sq3r.customQuestions, q],
      questionDone: true,
    });
    setNewQuestionInput('');
  };

  const handleRemoveCustomQuestion = (idx: number) => {
    updateSQ3R({
      customQuestions: sq3r.customQuestions.filter((_, i) => i !== idx),
    });
  };

  const handleGenerateAiSq3rQuestions = async () => {
    setIsGeneratingSq3rAi(true);
    setSq3rAiNotice(null);
    try {
      const res = await fetch('/api/study-sq3r', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate',
          language,
          sheetContext: sheet,
        }),
      });
      const data = await res.json();
      if (!data.success || !Array.isArray(data.questions)) {
        throw new Error(data.error || 'Error');
      }
      updateSQ3R({
        aiQuestions: data.questions as SQ3RAiQuestionItem[],
      });
      setSq3rAiNotice(
        isFr
          ? '5 questions SQ3R conversationnelles générées sur ton cours ! Réponds à celle de ton choix.'
          : '5 fresh conversational SQ3R questions generated for your course! Answer any of them below.'
      );
    } catch (err: any) {
      setSq3rAiNotice(
        err?.message ||
          (isFr
            ? 'Impossible de générer de nouvelles questions SQ3R pour le moment.'
            : 'Unable to generate new SQ3R questions right now.')
      );
    } finally {
      setIsGeneratingSq3rAi(false);
    }
  };

  const handleUpdateSq3rAiItem = (
    id: string,
    patch: Partial<SQ3RAiQuestionItem>
  ) => {
    updateSQ3R({
      aiQuestions: (sq3r.aiQuestions || []).map((q) =>
        q.id === id ? { ...q, ...patch } : q
      ),
    });
  };

  const handleEvaluateSq3rAiAnswer = async (item: SQ3RAiQuestionItem) => {
    if (!item.studentAnswer?.trim()) return;
    setEvaluatingSq3rId(item.id);
    try {
      const res = await fetch('/api/study-sq3r', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'evaluate',
          language,
          sheetContext: sheet,
          sq3rPhase: item.sq3rPhase,
          questionText: item.question,
          targetConcept: item.targetConcept,
          studentAnswer: item.studentAnswer,
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Error');
      updateSQ3R({
        questionDone: data.mastered ? true : sq3r.questionDone,
        aiQuestions: (sq3r.aiQuestions || []).map((q) =>
          q.id === item.id
            ? {
                ...q,
                aiFeedback: String(data.feedback || ''),
                answered: Boolean(data.mastered),
              }
            : q
        ),
      });
    } catch {
      handleUpdateSq3rAiItem(item.id, {
        aiFeedback: isFr
          ? `Vérifie ton idée avec cet indice du cours : ${item.hint}`
          : `Check your answer against this course clue: ${item.hint}`,
      });
      setShowSq3rHint((prev) => ({ ...prev, [item.id]: true }));
    } finally {
      setEvaluatingSq3rId(null);
    }
  };

  const handleEvaluateRecite = () => {
    const res = evaluateReciteRecall(sq3r.reciteNotes, sheet);
    updateSQ3R({
      reciteDone: true,
      reciteMatchScore: res.scorePercent,
    });
  };

  const handleEvaluateReciteAi = async () => {
    if (!sq3r.reciteNotes.trim()) return;
    setIsEvaluatingReciteAi(true);
    try {
      const res = await fetch('/api/study-evaluate-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'sq3r_recite',
          language,
          sheetContext: sheet,
          payload: { reciteText: sq3r.reciteNotes },
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Error');
      const score = Number(data.scorePercent) || 0;
      setReciteAiResult({
        scorePercent: score,
        matchedConcepts: data.matchedConcepts || [],
        missingConcepts: data.missingConcepts || [],
        feedback: String(data.feedback || ''),
      });
      updateSQ3R({
        reciteDone: score >= 50 ? true : sq3r.reciteDone,
        reciteMatchScore: score,
      });
    } catch {
      handleEvaluateRecite();
    } finally {
      setIsEvaluatingReciteAi(false);
    }
  };

  const handleToggleSpacedDay = (day: number) => {
    onUpdateStudyMastery((prev) => {
      const current = prev?.spacedRepetition || getDefaultSpacedRepetition(sheet);
      const exists = current.completedDays.includes(day);
      const nextDays = exists
        ? current.completedDays.filter((d) => d !== day)
        : [...current.completedDays, day].sort((a, b) => a - b);
      const nextTimestamps = { ...current.reviewedTimestamps };
      if (exists) {
        delete nextTimestamps[day];
      } else {
        nextTimestamps[day] = Date.now();
      }
      const nextSq3r = prev?.sq3r || getDefaultSQ3R(sheet);
      return {
        ...prev,
        spacedRepetition: {
          ...current,
          completedDays: nextDays,
          reviewedTimestamps: nextTimestamps,
        },
        sq3r: {
          ...nextSq3r,
          reviewDone: nextDays.length > 0 ? true : nextSq3r.reviewDone,
        },
      };
    });
  };

  const activeBloomChallenge =
    bloomState.challenges.find((c) => c.level === selectedBloomLevel) ||
    bloomState.challenges[0];

  const updateBloomChallenge = (
    level: BloomHigherLevel,
    patch: Partial<(typeof bloomState.challenges)[number]>
  ) => {
    onUpdateStudyMastery((prev) => {
      const currentBloom = prev?.bloom?.challenges?.length
        ? prev.bloom
        : { challenges: buildDefaultBloomChallenges(sheet, language) };
      return {
        ...prev,
        bloom: {
          ...currentBloom,
          challenges: currentBloom.challenges.map((c) =>
            c.level === level ? { ...c, ...patch } : c
          ),
        },
      };
    });
  };

  const handleGenerateAiBloom = async () => {
    setIsGeneratingBloom(true);
    setBloomNotice(null);
    try {
      const res = await fetch('/api/study-bloom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate',
          language,
          sheetContext: sheet,
        }),
      });
      const data = await res.json();
      if (!data.success || !Array.isArray(data.challenges)) {
        throw new Error(data.error || 'Error');
      }
      onUpdateStudyMastery((prev) => ({
        ...prev,
        bloom: {
          challenges: data.challenges.map((c: any) => ({
            level: c.level,
            prompt: String(c.prompt || ''),
            hint: String(c.hint || ''),
            modelGuide: String(c.modelGuide || ''),
            userAnswer: '',
            completed: false,
          })),
          lastAiGeneratedAt: Date.now(),
        },
      }));
      setBloomNotice(
        isFr
          ? 'Nouveaux défis Bloom générés sur mesure pour ce cours !'
          : 'Fresh AI Bloom challenges generated for this course!'
      );
    } catch (err: any) {
      setBloomNotice(
        err?.message ||
          (isFr
            ? 'Mode hors-ligne : les défis intégrés restent disponibles.'
            : 'Offline fallback: built-in challenges remain ready.')
      );
    } finally {
      setIsGeneratingBloom(false);
    }
  };

  const handleEvaluateBloomAnswer = async () => {
    if (!activeBloomChallenge || !activeBloomChallenge.userAnswer?.trim()) return;
    setIsEvaluatingBloom(true);
    setBloomNotice(null);
    try {
      const res = await fetch('/api/study-bloom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'evaluate',
          language,
          sheetContext: sheet,
          level: activeBloomChallenge.level,
          promptText: activeBloomChallenge.prompt,
          studentAnswer: activeBloomChallenge.userAnswer,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Evaluation failed');
      }
      updateBloomChallenge(activeBloomChallenge.level, {
        aiFeedback: data.feedback,
        completed: data.mastered ? true : activeBloomChallenge.completed,
      });
    } catch {
      updateBloomChallenge(activeBloomChallenge.level, {
        aiFeedback: isFr
          ? `Auto-vérification locale : compare ta réponse avec le repère du palier ci-dessous (${activeBloomChallenge.modelGuide}).`
          : `Local self-check: compare your answer against the tier guide below (${activeBloomChallenge.modelGuide}).`,
      });
      setShowBloomGuide((prev) => ({ ...prev, [activeBloomChallenge.level]: true }));
    } finally {
      setIsEvaluatingBloom(false);
    }
  };

  const handleGenerateAdaptiveToolkit = async () => {
    setIsGeneratingAdaptive(true);
    setAdaptiveError(null);
    try {
      const res = await fetch('/api/adaptive-course-tools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language,
          sheetContext: sheet,
        }),
      });
      const data = await res.json();
      if (!data.success || !data.toolkit) {
        throw new Error(data.error || 'Error');
      }
      onUpdateStudyMastery((prev) => ({
        ...prev,
        adaptiveToolkit: data.toolkit as AdaptiveCourseToolkit,
      }));
      setActiveSection('adaptive');
    } catch (err: any) {
      setAdaptiveError(
        err?.message ||
          (isFr
            ? 'Impossible d’adapter les ateliers à ce cours pour le moment.'
            : 'Unable to adapt tools to this course right now.')
      );
    } finally {
      setIsGeneratingAdaptive(false);
    }
  };

  const handleEvaluateDialecticLab = async () => {
    if (!adaptiveToolkit?.dialecticLab) return;
    const lab = adaptiveToolkit.dialecticLab;
    const inputs = lab.userInputs || {};
    const combined = lab.steps
      .map((s, idx) => `${s.label}:\n${inputs[idx] || '(vide)'}`)
      .join('\n\n');
    if (!Object.values(inputs).some((v) => String(v || '').trim())) return;

    setIsEvaluatingLab(true);
    setLabFeedback(null);
    try {
      const res = await fetch('/api/study-evaluate-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'evaluate_adaptive_lab',
          language,
          sheetContext: sheet,
          payload: {
            labType: lab.mode,
            taskPrompt: `${lab.title} — ${lab.casePrompt}`,
            studentSubmission: combined,
          },
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Error');
      setLabFeedback(String(data.feedback || ''));
    } catch (err: any) {
      setLabFeedback(
        err?.message ||
          (isFr
            ? 'Évaluation IA indisponible : compare tes étapes avec les corrigés modèles ci-dessous.'
            : 'AI evaluation unavailable: compare your steps against model answers below.')
      );
    } finally {
      setIsEvaluatingLab(false);
    }
  };

  const handleEvaluateTranslation = async (idx: number) => {
    const drill = adaptiveToolkit?.languageLab?.translationDrills?.[idx];
    const attempt = translationInputs[idx]?.trim();
    if (!drill || !attempt) return;
    setTranslatingIdx(idx);
    try {
      const res = await fetch('/api/study-evaluate-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'evaluate_adaptive_lab',
          language,
          sheetContext: sheet,
          payload: {
            labType: `translation (${drill.direction})`,
            taskPrompt: `Traduire : "${drill.promptSentence}" (Modèle attendu : "${drill.modelTranslation}")`,
            studentSubmission: attempt,
          },
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error('Eval failed');
      setTranslationFeedback((prev) => ({
        ...prev,
        [idx]: String(data.feedback || ''),
      }));
    } catch {
      setShowTranslationKey((prev) => ({ ...prev, [idx]: true }));
    } finally {
      setTranslatingIdx(null);
    }
  };

  const formulaResult = useMemo(() => {
    if (!adaptiveToolkit?.formulaLab?.expression) return null;
    return evaluateSafeFormula(adaptiveToolkit.formulaLab.expression, formulaVarValues);
  }, [adaptiveToolkit?.formulaLab?.expression, formulaVarValues]);

  const debitSum = useMemo(
    () =>
      journalDraftLines
        .filter((l) => l.side === 'debit')
        .reduce((acc, l) => acc + (Number(l.amount) || 0), 0),
    [journalDraftLines]
  );

  const creditSum = useMemo(
    () =>
      journalDraftLines
        .filter((l) => l.side === 'credit')
        .reduce((acc, l) => acc + (Number(l.amount) || 0), 0),
    [journalDraftLines]
  );

  const totalDialecticWordCount = useMemo(() => {
    const inputs = adaptiveToolkit?.dialecticLab?.userInputs || {};
    return Object.values(inputs)
      .join(' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
  }, [adaptiveToolkit?.dialecticLab?.userInputs]);

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E7E5DC] dark:border-[#2D2D29] pb-4">
        <div>
          <button
            type="button"
            onClick={onBackToSheet}
            className="text-xs font-semibold text-[#66665F] dark:text-[#A3A29B] hover:text-[#1E1E1C] dark:hover:text-white flex items-center gap-1.5 transition-colors mb-1 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{isFr ? 'Retour à la fiche complète' : 'Back to study sheet'}</span>
          </button>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
            {isFr ? 'Studio Méthodes Actives & Labo IA' : 'Active Study Studio & AI Subject Lab'}
          </h1>
          <p className="text-xs text-[#78776F] dark:text-[#A3A29B]">
            {sheet.title} · {sheet.subjectName}
            {adaptiveToolkit?.detectedSpecialty ? ` · ${adaptiveToolkit.detectedSpecialty}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleGenerateAdaptiveToolkit}
            disabled={isGeneratingAdaptive}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-[#166534] hover:bg-[#14532D] text-white flex items-center gap-1.5 disabled:opacity-60 cursor-pointer shadow-xs"
          >
            {isGeneratingAdaptive ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FACC15]" />
            ) : (
              <Wand2 className="w-3.5 h-3.5 text-[#FACC15]" />
            )}
            <span>
              {adaptiveToolkit
                ? isFr
                  ? 'Ré-adapter au cours (IA)'
                  : 'Re-adapt AI Kit'
                : isFr
                ? 'Adapter au cours (IA)'
                : 'Adapt to Course (AI)'}
            </span>
          </button>
          <button
            type="button"
            onClick={onGoToFlashcards}
            className="px-3 py-2 rounded-xl text-xs font-semibold liquid-glass-btn text-[#1E1E1C] dark:text-[#ECEBE6] flex items-center gap-1.5 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-[#166534] dark:text-[#86EFAC]" />
            <span>Flashcards ({sheet.flashcards?.length || 0})</span>
          </button>
          <button
            type="button"
            onClick={onGoToQuiz}
            className="px-3 py-2 rounded-xl text-xs font-semibold liquid-glass-btn text-[#1E1E1C] dark:text-[#ECEBE6] flex items-center gap-1.5 cursor-pointer"
          >
            <Wrench className="w-3.5 h-3.5 text-amber-600" />
            <span>
              {isFr
                ? `Problèmes${openGapsCount > 0 ? ` (${openGapsCount} lac.)` : ''}`
                : `Practice${openGapsCount > 0 ? ` (${openGapsCount})` : ''}`}
            </span>
          </button>
        </div>
      </div>

      {adaptiveError && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-200">
          {adaptiveError}
        </div>
      )}

      {/* Summary 4-Pillar Selector Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setActiveSection('sq3r')}
          className={`p-4 rounded-[24px] text-left transition-all cursor-pointer ${
            activeSection === 'sq3r'
              ? 'liquid-glass-dynamic ring-2 ring-[#166534]/50'
              : 'liquid-glass-card hover:scale-[1.01]'
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#166534] dark:text-[#86EFAC]">
              <Compass className="w-4 h-4" />
              <span>SQ3R</span>
            </span>
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 tabular-nums">
              {sq3rCompletedCount}/5
            </span>
          </div>
          <p className="text-xs font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
            Survey · Question · Read · Recite
          </p>
          <p className="text-[11px] text-[#78776F] dark:text-[#A3A29B] mt-0.5">
            {isFr ? 'Survol, restitution IA & Live' : 'Active reading, AI & Live recall'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('bloom')}
          className={`p-4 rounded-[24px] text-left transition-all cursor-pointer ${
            activeSection === 'bloom'
              ? 'liquid-glass-dynamic ring-2 ring-amber-500/60'
              : 'liquid-glass-card hover:scale-[1.01]'
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
              <Mountain className="w-4 h-4" />
              <span>{isFr ? 'Pyramide de Bloom' : "Bloom's Pyramid"}</span>
            </span>
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-amber-100/80 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 tabular-nums">
              {bloomCompletedCount}/4
            </span>
          </div>
          <p className="text-xs font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
            {isFr ? 'Appliquer → Créer' : 'Apply → Create'}
          </p>
          <p className="text-[11px] text-[#78776F] dark:text-[#A3A29B] mt-0.5">
            {isFr ? 'Défendre chaque palier à l’oral' : 'Climb & defend tiers on Live'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('spaced')}
          className={`p-4 rounded-[24px] text-left transition-all cursor-pointer ${
            activeSection === 'spaced'
              ? 'liquid-glass-dynamic ring-2 ring-sky-500/60'
              : 'liquid-glass-card hover:scale-[1.01]'
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 dark:text-sky-300">
              <Calendar className="w-4 h-4" />
              <span>{isFr ? 'Répétition Espacée' : 'Spaced Repetition'}</span>
            </span>
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-sky-100/80 dark:bg-sky-950/60 text-sky-900 dark:text-sky-200 tabular-nums">
              {srsCompletedCount}/{SPACED_REPETITION_DAYS.length}
            </span>
          </div>
          <p className="text-xs font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
            {isFr ? 'Jours 1, 3, 7, 14 et 30' : 'Day 1, 3, 7, 14 and 30'}
          </p>
          <p className="text-[11px] text-[#78776F] dark:text-[#A3A29B] mt-0.5">
            {isFr ? 'Routines IA & sprints vocaux' : 'AI schedules & voice sprints'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('adaptive')}
          className={`p-4 rounded-[24px] text-left transition-all cursor-pointer ${
            activeSection === 'adaptive'
              ? 'liquid-glass-dynamic ring-2 ring-purple-500/60'
              : 'liquid-glass-card hover:scale-[1.01]'
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-700 dark:text-purple-300">
              <Wand2 className="w-4 h-4" />
              <span>{isFr ? 'Labo Matière IA' : 'Subject AI Lab'}</span>
            </span>
            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-100/80 dark:bg-purple-950/60 text-purple-900 dark:text-purple-200">
              {adaptiveToolkit ? (isFr ? 'Prêt' : 'Ready') : isFr ? 'IA' : 'AI'}
            </span>
          </div>
          <p className="text-xs font-bold text-[#1E1E1C] dark:text-[#ECEBE6] truncate">
            {adaptiveToolkit?.detectedSpecialty || sheet.subjectName}
          </p>
          <p className="text-[11px] text-[#78776F] dark:text-[#A3A29B] mt-0.5">
            {isFr ? 'Simulateur & atelier sur mesure' : 'Course-native simulator & drills'}
          </p>
        </button>
      </div>

      {/* SECTION 1: SQ3R METHOD */}
      {activeSection === 'sq3r' && (
        <div className="space-y-4">
          {/* Step 1: SURVEY */}
          <div className="liquid-glass-card rounded-[26px] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-[#166534] text-white font-mono text-xs font-bold flex items-center justify-center">
                  S
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                    {isFr ? '1. Survey (Survoler les marqueurs du cahier)' : '1. Survey (Preview Notebook Markers)'}
                  </h2>
                  <p className="text-[11px] text-[#78776F] dark:text-[#A3A29B]">
                    {isFr
                      ? 'Repère les marqueurs du cahier (Section, I, A, 1, a, b-1), Remarques, Applications, _Notions) et écoute chaque partie.'
                      : 'Scan notebook markers (Section, I, A, 1, a, b-1), Remarks, Applications, _Terms) and listen part by part.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {onGoToMaXiAi && (
                  <button
                    type="button"
                    onClick={onGoToMaXiAi}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#166534]/30 text-[#166534] dark:text-[#86EFAC] hover:bg-[#FAF9F5] dark:hover:bg-[#1A1816] cursor-pointer"
                  >
                    {isFr ? 'Ouvrir dans MaXi-Ai' : 'Open in MaXi-Ai'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => updateSQ3R({ surveyDone: !sq3r.surveyDone })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    sq3r.surveyDone
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-800'
                      : 'bg-[#FAF9F5] dark:bg-[#1A1816] border border-[#D5D3CA] dark:border-[#3E3E38] text-[#44443F] dark:text-[#D5D3CA]'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{sq3r.surveyDone ? (isFr ? 'Survol validé' : 'Surveyed') : isFr ? 'Valider le survol' : 'Mark Surveyed'}</span>
                </button>
              </div>
            </div>

            {adaptiveToolkit?.sq3rSurveyChecklist?.length ? (
              <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 text-xs space-y-1">
                <span className="font-mono text-[10px] font-bold uppercase text-[#166534] dark:text-[#86EFAC] block">
                  {isFr ? 'Points de repère IA adaptés au cours :' : 'AI course-tailored survey checklist:'}
                </span>
                <ul className="space-y-1 text-[#1E1E1C] dark:text-[#ECEBE6]">
                  {adaptiveToolkit.sq3rSurveyChecklist.map((item, i) => (
                    <li key={i}>• {item}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 text-xs">
              <div className="p-3.5 rounded-2xl liquid-glass-surface space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase text-[#166534] dark:text-[#86EFAC]">
                    {isFr
                      ? `Plan & Marqueurs OCR (${surveyOutline.outlineParts.length})`
                      : `OCR Outline & Markers (${surveyOutline.outlineParts.length})`}
                  </span>
                  {surveyOutline.hasVerbatimOcr && (
                    <span className="text-[10px] font-mono text-[#78776F] dark:text-[#A3A29B]">
                      {isFr ? 'Cahier mot pour mot' : 'Verbatim notebook'}
                    </span>
                  )}
                </div>

                {surveyOutline.outlineParts.length > 0 ? (
                  <ul className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                    {surveyOutline.outlineParts.map((part) => {
                      const isReading = readingPartId === part.id;
                      const isExpanded = expandedSurveyPartId === part.id;
                      return (
                        <li key={part.id} className={`${getSurveyIndentClass(part.kind)} space-y-1`}>
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSurveyPartId((prev) => (prev === part.id ? null : part.id))
                              }
                              className="text-left flex-1 min-w-0 leading-snug cursor-pointer hover:underline"
                            >
                              <span className="font-bold text-red-600 dark:text-red-400">
                                {part.redSegment || `${part.marker} ${part.title}`.trim()}
                              </span>
                              {part.restSegment && (
                                <span className="text-[#353531] dark:text-[#D5D4CC]">
                                  {part.restSegment}
                                </span>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReadSurveyPart(part)}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer ${
                                isReading
                                  ? 'bg-red-600 text-white'
                                  : 'bg-[#166534] hover:bg-[#14532D] text-white'
                              }`}
                              title={
                                isFr
                                  ? 'Lire uniquement cette partie jusqu’à sa dernière ligne'
                                  : 'Read only this part down to its last line'
                              }
                            >
                              {isReading ? (
                                <Square className="w-2.5 h-2.5" />
                              ) : (
                                <Volume2 className="w-2.5 h-2.5 text-[#FACC15]" />
                              )}
                              <span>{isReading ? 'Stop' : 'IA'}</span>
                            </button>
                          </div>
                          {isExpanded && part.sectionScopeLines.length > 0 && (
                            <div className="ml-2 pl-2.5 border-l-2 border-red-300 dark:border-red-800 space-y-0.5 text-[11px] text-[#353531] dark:text-[#D5D4CC]">
                              {part.sectionScopeLines.map((line, idx) => (
                                <p key={idx} className="whitespace-pre-wrap break-words">
                                  {line}
                                </p>
                              ))}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-[#78776F] italic">
                    {sheet.tension || sheet.noyau}
                  </p>
                )}

                {surveyOutline.annotationParts.length > 0 && (
                  <div className="pt-2 border-t border-[#E7E5DC] dark:border-[#2D2D29] space-y-1.5">
                    <span className="font-mono text-[10px] font-bold uppercase text-red-700 dark:text-red-400 block">
                      {isFr
                        ? `Applications, Exemples, Remarques & Tirets (${surveyOutline.annotationParts.length})`
                        : `Applications, Examples, Remarks & Dashes (${surveyOutline.annotationParts.length})`}
                    </span>
                    <ul className="space-y-1 max-h-40 overflow-y-auto pr-1">
                      {surveyOutline.annotationParts.slice(0, 12).map((part) => {
                        const isReading = readingPartId === part.id;
                        return (
                          <li key={part.id} className="flex items-start justify-between gap-2 text-[11px]">
                            <div className="min-w-0 flex-1">
                              <span className="font-bold text-red-600 dark:text-red-400">
                                {part.redSegment || part.marker}
                              </span>
                              {part.restSegment && (
                                <span className="text-[#353531] dark:text-[#D5D4CC]">
                                  {part.restSegment}
                                </span>
                              )}
                              {part.parentContext && (
                                <span className="block text-[10px] text-[#78776F] dark:text-[#A3A29B]">
                                  {isFr ? 'Dans :' : 'In:'} {part.parentContext}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleReadSurveyPart(part)}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer ${
                                isReading
                                  ? 'bg-red-600 text-white'
                                  : 'bg-[#166534] hover:bg-[#14532D] text-white'
                              }`}
                            >
                              {isReading ? (
                                <Square className="w-2.5 h-2.5" />
                              ) : (
                                <Volume2 className="w-2.5 h-2.5 text-[#FACC15]" />
                              )}
                              <span>{isReading ? 'Stop' : 'IA'}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-2xl liquid-glass-surface space-y-2.5">
                <div className="space-y-1.5">
                  <span className="font-mono text-[10px] font-bold uppercase text-red-700 dark:text-red-400 block">
                    {isFr
                      ? `Notions _soulignées & « Guillemets » OCR (${surveyOutline.ocrNotations.length})`
                      : `OCR _Underscored & « Quoted » Terms (${surveyOutline.ocrNotations.length})`}
                  </span>
                  {surveyOutline.ocrNotations.length > 0 ? (
                    <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                      {surveyOutline.ocrNotations.map((n) => (
                        <div key={n.id} className="text-[11px] leading-snug">
                          <span className="font-bold text-red-600 dark:text-red-400">
                            {n.kind === 'underscore' ? `_${n.term}` : `« ${n.term} »`}
                          </span>
                          {n.parentContext && (
                            <span className="text-[10px] text-[#78776F] dark:text-[#A3A29B]">
                              {' '}· {n.parentContext}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#78776F] italic">
                      {isFr
                        ? 'Aucun _terme ou « guillemet » détecté dans l’OCR.'
                        : 'No _terms or quotes detected in OCR.'}
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-[#E7E5DC] dark:border-[#2D2D29] space-y-1.5">
                  <span className="font-mono text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
                    {isFr
                      ? `Termes clés à repérer (${surveyOutline.keyTerms.length})`
                      : `Key Terms to Spot (${surveyOutline.keyTerms.length})`}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {surveyOutline.keyTerms.length > 0 ? (
                      surveyOutline.keyTerms.map((t, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded-md bg-white dark:bg-[#22221F] border border-[#D5D3CA] dark:border-[#3E3E38] text-[11px] font-semibold text-[#1E1E1C] dark:text-[#ECEBE6]"
                        >
                          {t}
                        </span>
                      ))
                    ) : (
                      <span className="text-[#78776F] italic">
                        {sheet.specifique?.items?.slice(0, 4).join(' · ') || sheet.title}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Step 2: QUESTION */}
          <div className="liquid-glass-card rounded-[26px] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-sky-700 text-white font-mono text-xs font-bold flex items-center justify-center">
                  Q
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                    {isFr ? '2. Question (L’IA te questionne façon SQ3R)' : '2. Question (AI Asks You in SQ3R Style)'}
                  </h2>
                  <p className="text-[11px] text-[#78776F] dark:text-[#A3A29B]">
                    {isFr
                      ? 'Laisse l’IA piquer ta curiosité avec des questions SQ3R variées ou ajoute tes propres questions.'
                      : 'Let the AI spark curiosity with varied SQ3R questions or add your own guiding questions.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleGenerateAiSq3rQuestions}
                  disabled={isGeneratingSq3rAi}
                  className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {isGeneratingSq3rAi ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-[#FACC15]" />
                  )}
                  <span>
                    {sq3r.aiQuestions?.length
                      ? isFr
                        ? 'Nouvelles questions SQ3R (IA)'
                        : 'New AI SQ3R Questions'
                      : isFr
                      ? 'Me questionner façon SQ3R (IA)'
                      : 'Ask Me SQ3R Questions (AI)'}
                  </span>
                </button>
                {onLaunchLive && (
                  <button
                    type="button"
                    onClick={() =>
                      onLaunchLive({
                        area: 'sq3r_survey',
                        label: isFr ? 'SQ3R · Coach Questionnement' : 'SQ3R · Questioning Coach',
                        promptSeed: isFr
                          ? `Pose immédiatement à l'élève une question SQ3R curieuse et conversationnelle sur ce cours (par exemple : « Hé, savais-tu que... À ton avis, comment / pourquoi... ? » ou d'autres tournures variées) sans lui donner la réponse tout de suite. Attends son avis et rebondis étape par étape.`
                          : `Immediately ask the student a curious, conversational SQ3R question about this lesson (for example: "Hey, did you know that... In your opinion, how/why...?" or other varied engaging formulations) without spoiling the answer. Wait for their reasoning and guide step by step.`,
                      })
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#166534] hover:bg-[#14532D] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Radio className="w-3.5 h-3.5 text-[#FACC15]" />
                    <span>{isFr ? 'Questions SQ3R en Live' : 'SQ3R Voice Quiz'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => updateSQ3R({ questionDone: !sq3r.questionDone })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    sq3r.questionDone
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-800'
                      : 'bg-[#FAF9F5] dark:bg-[#1A1816] border border-[#D5D3CA] dark:border-[#3E3E38] text-[#44443F] dark:text-[#D5D3CA]'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{sq3r.questionDone ? (isFr ? 'Questions prêtes' : 'Done') : isFr ? 'Valider l’étape Q' : 'Mark Ready'}</span>
                </button>
              </div>
            </div>

            {sq3rAiNotice && (
              <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-xs text-sky-900 dark:text-sky-200 font-medium">
                {sq3rAiNotice}
              </div>
            )}

            {/* Interactive AI Conversational SQ3R Questions */}
            {sq3r.aiQuestions && sq3r.aiQuestions.length > 0 && (
              <div className="space-y-3 pt-1">
                {sq3r.aiQuestions.map((item) => {
                  const isEval = evaluatingSq3rId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-2xl liquid-glass-surface space-y-2.5 border border-sky-300/60 dark:border-sky-800/60"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase bg-sky-600 text-white shrink-0">
                            {item.sq3rPhase}
                          </span>
                          <span className="text-[11px] font-bold text-sky-900 dark:text-sky-200 truncate">
                            {item.targetConcept}
                          </span>
                        </div>
                        {item.answered && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{isFr ? 'Compris' : 'Mastered'}</span>
                          </span>
                        )}
                      </div>

                      <p className="text-xs sm:text-[13px] font-semibold text-[#1E1E1C] dark:text-[#ECEBE6] leading-relaxed">
                        {item.question}
                      </p>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setShowSq3rHint((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                          }
                          className="px-2.5 py-1 rounded-lg bg-white/80 dark:bg-[#22221F] border border-[#D5D3CA] dark:border-[#3E3E38] text-[11px] font-semibold text-[#55554F] dark:text-[#D5D3CA] flex items-center gap-1 cursor-pointer"
                        >
                          <Lightbulb className="w-3 h-3 text-amber-500" />
                          <span>{isFr ? 'Indice' : 'Hint'}</span>
                        </button>
                        {onLaunchLive && (
                          <button
                            type="button"
                            onClick={() =>
                              onLaunchLive({
                                area: 'sq3r_survey',
                                label: `SQ3R · ${item.targetConcept}`,
                                promptSeed: isFr
                                  ? `Question SQ3R active (${item.sq3rPhase}) : "${item.question}"\nNotion ciblée : ${item.targetConcept}\nRéponse provisoire de l'élève : ${item.studentAnswer?.trim() || '(réponse à l’oral)'}\nDiscute avec l'élève sur cette question façon SQ3R et aide-le à relier le mécanisme au cahier.`
                                  : `Active SQ3R question (${item.sq3rPhase}): "${item.question}"\nTarget concept: ${item.targetConcept}\nStudent draft: ${item.studentAnswer?.trim() || '(answering aloud)'}\nCoach the student conversationally in SQ3R style.`,
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-[#166534]/90 hover:bg-[#14532D] text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Radio className="w-3 h-3 text-[#FACC15]" />
                            <span>{isFr ? 'Répondre à l’oral' : 'Answer Live'}</span>
                          </button>
                        )}
                      </div>

                      {showSq3rHint[item.id] && (
                        <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200">
                          <strong>{isFr ? 'Indice : ' : 'Hint: '}</strong>
                          {item.hint}
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={item.studentAnswer || ''}
                          onChange={(e) =>
                            handleUpdateSq3rAiItem(item.id, { studentAnswer: e.target.value })
                          }
                          placeholder={
                            isFr ? 'Ton avis / ta réponse en quelques mots...' : 'Your take / answer in a few words...'
                          }
                          className="flex-1 px-3 py-1.5 rounded-xl border border-[#D5D3CA] dark:border-[#3E3E38] bg-white/90 dark:bg-[#1A1816] text-xs text-[#1E1E1C] dark:text-[#ECEBE6] focus:outline-none focus:ring-1 focus:ring-sky-600"
                        />
                        <button
                          type="button"
                          onClick={() => handleEvaluateSq3rAiAnswer(item)}
                          disabled={isEval || !item.studentAnswer?.trim()}
                          className="px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          {isEval ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          <span>{isFr ? 'Vérifier (IA)' : 'Check (AI)'}</span>
                        </button>
                      </div>

                      {item.aiFeedback && (
                        <div className="p-2.5 rounded-xl bg-white/85 dark:bg-[#22221F] border border-sky-300/60 dark:border-sky-800 text-xs text-[#1E1E1C] dark:text-[#ECEBE6] leading-relaxed">
                          {item.aiFeedback}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-2 text-xs">
              {combinedGuidingQuestions.map((gq, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-lg bg-sky-50/60 dark:bg-sky-950/20 border border-sky-200/80 dark:border-sky-900/50 text-[#1E1E1C] dark:text-[#ECEBE6] flex items-start gap-2"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400 shrink-0 mt-0.5" />
                  <span>{gq}</span>
                </div>
              ))}

              {sq3r.customQuestions.map((cq, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900 flex items-center justify-between gap-2"
                >
                  <span className="font-semibold text-[#14532D] dark:text-[#DCFCE7]">
                    {isFr ? 'Ma question :' : 'My question:'} {cq}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveCustomQuestion(idx)}
                    className="p-1 text-[#8C8B82] hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              <form onSubmit={handleAddCustomQuestion} className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={newQuestionInput}
                  onChange={(e) => setNewQuestionInput(e.target.value)}
                  placeholder={
                    isFr
                      ? 'Ajoute ta propre question sur une notion du cahier...'
                      : 'Add your own guiding question...'
                  }
                  className="flex-1 px-3 py-2 rounded-xl border border-[#D5D3CA] dark:border-[#3E3E38] bg-[#FAF9F5] dark:bg-[#1A1816] text-xs text-[#1E1E1C] dark:text-[#ECEBE6] focus:outline-none focus:ring-1 focus:ring-[#166534]"
                />
                <button
                  type="submit"
                  disabled={!newQuestionInput.trim()}
                  className="px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isFr ? 'Ajouter' : 'Add'}</span>
                </button>
              </form>
            </div>
          </div>

          {/* Step 3: READ */}
          <div className="liquid-glass-card rounded-[26px] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-indigo-700 text-white font-mono text-xs font-bold flex items-center justify-center">
                  R1
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                    {isFr ? '3. Read (Lire activement pour répondre aux questions)' : '3. Read (Read Actively to Answer)'}
                  </h2>
                  <p className="text-[11px] text-[#78776F] dark:text-[#A3A29B]">
                    {isFr
                      ? 'Lis les définitions exactes du cahier, les formules et les mécanismes en cherchant les réponses.'
                      : 'Read the full course, definitions, and mechanisms looking for answers.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => updateSQ3R({ readDone: !sq3r.readDone })}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  sq3r.readDone
                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-800'
                    : 'bg-[#FAF9F5] dark:bg-[#1A1816] border border-[#D5D3CA] dark:border-[#3E3E38] text-[#44443F] dark:text-[#D5D3CA]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{sq3r.readDone ? (isFr ? 'Lecture validée' : 'Read') : isFr ? 'Valider la lecture' : 'Mark Read'}</span>
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/80 dark:border-indigo-900/50 text-xs space-y-2">
              <p className="font-semibold text-[#1E1E1C] dark:text-[#ECEBE6]">
                <strong className="text-indigo-800 dark:text-indigo-300">
                  {isFr ? 'Noyau à maîtriser : ' : 'Core idea: '}
                </strong>
                {sheet.noyau}
              </p>
              <p className="text-[#44443F] dark:text-[#D5D3CA]">
                <strong className="text-indigo-800 dark:text-indigo-300">
                  {isFr ? 'Mécanisme / Formule : ' : 'Mechanism: '}
                </strong>
                {sheet.mecanisme}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onBackToSheet}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{isFr ? 'Ouvrir la fiche synthétique' : 'Open summary sheet'}</span>
                </button>
                {onGoToMaXiAi && (
                  <button
                    type="button"
                    onClick={onGoToMaXiAi}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#166534] dark:text-[#86EFAC] hover:underline cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{isFr ? 'Lire le cahier mot pour mot dans MaXi-Ai' : 'Read verbatim notebook in MaXi-Ai'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Step 4: RECITE */}
          <div className="liquid-glass-card rounded-[26px] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-amber-600 text-white font-mono text-xs font-bold flex items-center justify-center">
                  R2
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                    {isFr ? '4. Recite (Réciter par écrit, IA ou à l’oral en Live)' : '4. Recite (Written, AI or Live Oral Recall)'}
                  </h2>
                  <p className="text-[11px] text-[#78776F] dark:text-[#A3A29B]">
                    {isFr
                      ? 'Explique de mémoire sans regarder le cahier, fais évaluer par l’IA ou récite directement à voix haute avec Gemini Live.'
                      : 'Recite from memory by text, AI semantic grading, or live voice with Gemini Live.'}
                  </p>
                </div>
              </div>
              {sq3r.reciteMatchScore !== undefined && (
                <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 tabular-nums">
                  {isFr ? `Couverture : ${sq3r.reciteMatchScore}%` : `Coverage: ${sq3r.reciteMatchScore}%`}
                </span>
              )}
            </div>

            <textarea
              rows={4}
              value={sq3r.reciteNotes}
              onChange={(e) => updateSQ3R({ reciteNotes: e.target.value })}
              placeholder={
                isFr
                  ? 'Explique le cours avec tes propres mots sans regarder la fiche : définitions exactes, formules, pièges à éviter...'
                  : 'Recite the course in your own words from memory: definitions, formulas, key traps...'
              }
              className="w-full p-3 rounded-xl border border-[#D5D3CA] dark:border-[#3E3E38] bg-[#FAF9F5] dark:bg-[#1A1816] text-xs text-[#1E1E1C] dark:text-[#ECEBE6] focus:outline-none focus:ring-1 focus:ring-amber-600"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleEvaluateReciteAi}
                  disabled={!sq3r.reciteNotes.trim() || isEvaluatingReciteAi}
                  className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                >
                  {isEvaluatingReciteAi ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{isFr ? 'Évaluer par l’IA (Sémantique)' : 'AI Semantic Grade'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleEvaluateRecite}
                  disabled={!sq3r.reciteNotes.trim()}
                  className="px-3 py-2 rounded-xl border border-[#D5D3CA] dark:border-[#3E3E38] bg-[#FAF9F5] dark:bg-[#1A1816] text-xs font-semibold text-[#1E1E1C] dark:text-[#ECEBE6] disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                >
                  <Target className="w-3.5 h-3.5 text-amber-600" />
                  <span>{isFr ? 'Vérifier mots-clés' : 'Quick check'}</span>
                </button>

                {onLaunchLive && (
                  <button
                    type="button"
                    onClick={() =>
                      onLaunchLive({
                        area: 'sq3r_recite',
                        label: isFr ? 'SQ3R · Récitation orale' : 'SQ3R · Oral Recall',
                        promptSeed: `Étape 4 SQ3R (Recite). Questions directrices : ${combinedGuidingQuestions.slice(0, 3).join(' | ')}\nL'élève souhaite réciter de mémoire à l'oral sans regarder sa fiche. Écoute-le, évalue la fidélité sémantique au cours, signale ce qu'il a oublié puis appelle l'outil record_sq3r_recite.`,
                      })
                    }
                    className="px-3.5 py-2 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow-xs"
                  >
                    <Radio className="w-3.5 h-3.5 text-[#FACC15]" />
                    <span>{isFr ? 'Réciter à l’oral (Gemini Live)' : 'Recite Live (Voice)'}</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => updateSQ3R({ reciteDone: !sq3r.reciteDone })}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  sq3r.reciteDone
                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-300'
                    : 'border border-[#D5D3CA] dark:border-[#3E3E38] text-[#55554F] dark:text-[#D5D3CA]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{sq3r.reciteDone ? (isFr ? 'Récitation validée' : 'Recited') : isFr ? 'Marquer terminé' : 'Mark Done'}</span>
              </button>
            </div>

            {reciteAiResult && (
              <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-800 text-xs space-y-2">
                <div className="flex items-center justify-between font-bold text-amber-950 dark:text-amber-100">
                  <span>{isFr ? 'Évaluation sémantique IA :' : 'AI Semantic Evaluation:'}</span>
                  <span className="font-mono tabular-nums">{reciteAiResult.scorePercent}%</span>
                </div>
                <p className="text-[#1E1E1C] dark:text-[#ECEBE6] leading-relaxed">
                  {reciteAiResult.feedback}
                </p>
                {reciteAiResult.matchedConcepts.length > 0 && (
                  <p className="text-emerald-800 dark:text-emerald-300">
                    <strong>{isFr ? 'Bien restitué :' : 'Recalled:'}</strong>{' '}
                    {reciteAiResult.matchedConcepts.join(' · ')}
                  </p>
                )}
                {reciteAiResult.missingConcepts.length > 0 && (
                  <p className="text-rose-800 dark:text-rose-300">
                    <strong>{isFr ? 'Oublié ou incomplet :' : 'Missing:'}</strong>{' '}
                    {reciteAiResult.missingConcepts.join(' · ')}
                  </p>
                )}
              </div>
            )}

            {!reciteAiResult &&
              reciteEval &&
              (reciteEval.matchedTerms.length > 0 || reciteEval.missedTerms.length > 0) && (
                <div className="p-3.5 rounded-xl bg-[#FAF9F5] dark:bg-[#1A1816] border border-[#E7E5DC] dark:border-[#2D2D29] text-xs space-y-2">
                  {reciteEval.matchedTerms.length > 0 && (
                    <div>
                      <span className="font-bold text-emerald-700 dark:text-emerald-300">
                        {isFr ? 'Notions retrouvées de mémoire :' : 'Recalled concepts:'}{' '}
                      </span>
                      <span className="text-[#2A2A26] dark:text-[#D5D3CA]">
                        {reciteEval.matchedTerms.join(' · ')}
                      </span>
                    </div>
                  )}
                  {reciteEval.missedTerms.length > 0 && (
                    <div>
                      <span className="font-bold text-rose-700 dark:text-rose-300">
                        {isFr ? 'À renforcer / oubliées :' : 'Missed / reinforce:'}{' '}
                      </span>
                      <span className="text-[#55554F] dark:text-[#A3A29B]">
                        {reciteEval.missedTerms.join(' · ')}
                      </span>
                    </div>
                  )}
                </div>
              )}
          </div>

          {/* Step 5: REVIEW */}
          <div className="liquid-glass-card rounded-[26px] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-emerald-700 text-white font-mono text-xs font-bold flex items-center justify-center">
                  R3
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                    {isFr ? '5. Review (Ancrer à J+1, J+3, J+7, J+14 et J+30)' : '5. Review (Spaced Repetition at Day 1, 3, 7, 14, 30)'}
                  </h2>
                  <p className="text-[11px] text-[#78776F] dark:text-[#A3A29B]">
                    {isFr
                      ? 'Consolide via la répétition espacée, la pyramide de Bloom et le labo de la matière.'
                      : 'Consolidate with spaced repetition, Bloom tiers, and the course-native lab.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => updateSQ3R({ reviewDone: !sq3r.reviewDone })}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  sq3r.reviewDone
                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-300'
                    : 'border border-[#D5D3CA] dark:border-[#3E3E38] text-[#55554F] dark:text-[#D5D3CA]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{sq3r.reviewDone ? (isFr ? 'Révision validée' : 'Reviewed') : isFr ? 'Valider l’étape R3' : 'Mark Reviewed'}</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveSection('spaced')}
                className="px-3 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 text-sky-800 dark:text-sky-200 text-xs font-semibold cursor-pointer flex items-center gap-1.5"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>{isFr ? 'Planning J+1 · 3 · 7 · 14 · 30' : 'Day 1..30 Schedule'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('bloom')}
                className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200 text-xs font-semibold cursor-pointer flex items-center gap-1.5"
              >
                <Mountain className="w-3.5 h-3.5" />
                <span>{isFr ? 'Pyramide de Bloom' : "Bloom's Pyramid"}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('adaptive')}
                className="px-3 py-2 rounded-xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900 text-purple-900 dark:text-purple-200 text-xs font-semibold cursor-pointer flex items-center gap-1.5"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>{isFr ? 'Labo Matière IA' : 'Subject AI Lab'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: BLOOM'S TAXONOMY PYRAMID CLIMBER */}
      {activeSection === 'bloom' && (
        <div className="space-y-5">
          <div className="liquid-glass-card rounded-[26px] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                  {isFr
                    ? 'Gravir la Pyramide de Bloom (Appliquer → Créer)'
                    : "Climb Bloom's Taxonomy Pyramid (Apply → Create)"}
                </h2>
                <p className="text-xs text-[#78776F] dark:text-[#A3A29B]">
                  {isFr
                    ? 'Sélectionne un palier, rédige ta réponse ou défends-le à voix haute sur Gemini Live pour le valider en direct.'
                    : 'Select a tier, write your answer or defend it aloud on Gemini Live.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onLaunchLive && (
                  <button
                    type="button"
                    onClick={() =>
                      onLaunchLive({
                        area: 'bloom',
                        label: isFr ? 'Pyramide de Bloom · Quiz Vocal' : "Bloom's Pyramid · Voice Quiz",
                        promptSeed: isFr
                          ? `Interroge l'élève oralement en gravissant la Pyramide de Bloom (Appliquer → Analyser → Évaluer → Créer) avec des questions curieuses et variées (ex: « Hé, savais-tu que... À ton avis, comment... ? », « Attends, que se passe-t-il si... ? »). Commence par le palier "${selectedBloomLevel}" puis adapte selon ses réponses et appelle mark_bloom_tier_mastered quand il réussit !`
                          : `Quiz the student conversationally up Bloom's Pyramid (Apply → Analyze → Evaluate → Create) using engaging, varied Socratic hooks (e.g., "Hey, did you know that... In your opinion, how...?", "Wait — what happens if...?"). Start at "${selectedBloomLevel}", adapt dynamically, and call mark_bloom_tier_mastered as they succeed!`,
                      })
                    }
                    className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Radio className="w-3.5 h-3.5 text-[#FEF08A]" />
                    <span>{isFr ? 'Questions Bloom en Live' : 'Bloom Live Quiz'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleGenerateAiBloom}
                  disabled={isGeneratingBloom}
                  className="px-3.5 py-2 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {isGeneratingBloom ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5 text-[#FACC15]" />
                  )}
                  <span>{isFr ? 'Renouveler les défis IA' : 'Generate New AI Challenges'}</span>
                </button>
              </div>
            </div>

            {bloomNotice && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 font-medium">
                {bloomNotice}
              </div>
            )}

            {/* Visual Pyramid */}
            <div className="flex flex-col items-center gap-2 py-2">
              {BLOOM_META.map((tier) => {
                const item = bloomState.challenges.find((c) => c.level === tier.level);
                const isSelected = selectedBloomLevel === tier.level;
                const isDone = Boolean(item?.completed);

                return (
                  <button
                    key={tier.level}
                    type="button"
                    onClick={() => setSelectedBloomLevel(tier.level)}
                    className={`${tier.widthPct} py-2.5 px-4 rounded-xl border-2 bg-gradient-to-r ${tier.colorClass} transition-all cursor-pointer flex items-center justify-between gap-2 text-left shadow-xs ${
                      isSelected ? 'ring-2 ring-offset-2 ring-[#166534] scale-[1.01]' : 'opacity-90 hover:opacity-100'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">
                        {isFr ? tier.labelFr : tier.labelEn}
                      </div>
                      <div className="text-[10px] opacity-90 truncate">
                        {isFr ? tier.verbFr : tier.verbEn}
                      </div>
                    </div>
                    {isDone ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    )}
                  </button>
                );
              })}

              {/* Foundational base tiers */}
              <div className="w-[95%] py-2 px-4 rounded-xl border border-[#D5D3CA] dark:border-[#383833] bg-[#FAF9F5] dark:bg-[#1A1816] text-[#55554F] dark:text-[#A3A29B] flex items-center justify-between text-xs">
                <span className="font-semibold">
                  {isFr
                    ? '1–2. Base : Mémoriser & Comprendre (Définitions + SQ3R + Flashcards)'
                    : '1–2. Foundation: Remember & Understand (Definitions + SQ3R + Flashcards)'}
                </span>
                <span className="font-mono text-[11px] font-bold text-[#166534] dark:text-[#86EFAC]">
                  {sq3rCompletedCount >= 2 || (sheet.definitions_cahier?.length || 0) > 0 ? '✓' : '—'}
                </span>
              </div>
            </div>

            {/* Active Bloom Level Workspace */}
            {activeBloomChallenge && (
              <div className="p-4 sm:p-5 rounded-2xl liquid-glass-surface space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                      BLOOM_META.find((m) => m.level === activeBloomChallenge.level)?.badgeBg || ''
                    }`}
                  >
                    {isFr
                      ? BLOOM_META.find((m) => m.level === activeBloomChallenge.level)?.labelFr
                      : BLOOM_META.find((m) => m.level === activeBloomChallenge.level)?.labelEn}
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      updateBloomChallenge(activeBloomChallenge.level, {
                        completed: !activeBloomChallenge.completed,
                      })
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                      activeBloomChallenge.completed
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-300'
                        : 'bg-white dark:bg-[#22221F] border border-[#D5D3CA] dark:border-[#3E3E38] text-[#44443F] dark:text-[#D5D3CA]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {activeBloomChallenge.completed
                        ? isFr
                          ? 'Palier validé ✓'
                          : 'Tier Mastered ✓'
                        : isFr
                        ? 'Valider ce palier'
                        : 'Mark Tier Mastered'}
                    </span>
                  </button>
                </div>

                <p className="text-sm font-semibold text-[#1E1E1C] dark:text-[#ECEBE6] leading-relaxed">
                  {activeBloomChallenge.prompt}
                </p>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setShowBloomHint((prev) => ({
                        ...prev,
                        [activeBloomChallenge.level]: !prev[activeBloomChallenge.level],
                      }))
                    }
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#22221F] border border-[#D5D3CA] dark:border-[#3E3E38] text-xs font-semibold text-[#55554F] dark:text-[#D5D3CA] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                    <span>{isFr ? 'Indice' : 'Hint'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setShowBloomGuide((prev) => ({
                        ...prev,
                        [activeBloomChallenge.level]: !prev[activeBloomChallenge.level],
                      }))
                    }
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#22221F] border border-[#D5D3CA] dark:border-[#3E3E38] text-xs font-semibold text-[#55554F] dark:text-[#D5D3CA] cursor-pointer"
                  >
                    {isFr ? 'Repère de correction' : 'Model guide'}
                  </button>
                </div>

                {showBloomHint[activeBloomChallenge.level] && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                    <strong>{isFr ? 'Indice : ' : 'Hint: '}</strong>
                    {activeBloomChallenge.hint}
                  </div>
                )}

                {showBloomGuide[activeBloomChallenge.level] && (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200">
                    <strong>{isFr ? 'Éléments attendus : ' : 'Expected elements: '}</strong>
                    {activeBloomChallenge.modelGuide}
                  </div>
                )}

                <textarea
                  rows={3}
                  value={activeBloomChallenge.userAnswer || ''}
                  onChange={(e) =>
                    updateBloomChallenge(activeBloomChallenge.level, { userAnswer: e.target.value })
                  }
                  placeholder={
                    isFr
                      ? 'Rédige ta réponse pour gravir ce palier de Bloom...'
                      : 'Write your response to climb this Bloom tier...'
                  }
                  className="w-full p-3 rounded-xl border border-[#D5D3CA] dark:border-[#3E3E38] bg-white dark:bg-[#22221F] text-xs text-[#1E1E1C] dark:text-[#ECEBE6] focus:outline-none focus:ring-1 focus:ring-[#166534]"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleEvaluateBloomAnswer}
                    disabled={isEvaluatingBloom || !activeBloomChallenge.userAnswer?.trim()}
                    className="px-4 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    style={{ backgroundColor: theme.accentColor }}
                  >
                    {isEvaluatingBloom ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>{isFr ? 'Faire évaluer par le tuteur IA' : 'Evaluate with AI Tutor'}</span>
                  </button>

                  {onLaunchLive && (
                    <button
                      type="button"
                      onClick={() =>
                        onLaunchLive({
                          area: 'bloom',
                          bloomLevel: activeBloomChallenge.level,
                          label: isFr
                            ? `Bloom · ${BLOOM_META.find((m) => m.level === activeBloomChallenge.level)?.labelFr}`
                            : `Bloom · ${activeBloomChallenge.level}`,
                          promptSeed: `Palier Bloom "${activeBloomChallenge.level}" :\nDéfi : ${activeBloomChallenge.prompt}\nRepère attendu : ${activeBloomChallenge.modelGuide}\nBrouillon élève : ${activeBloomChallenge.userAnswer?.trim() || '(défense orale sans notes)'}\nNote : pose une question ciblée pour challenger son raisonnement, puis appelle mark_bloom_tier_mastered(level="${activeBloomChallenge.level}") dès qu'il maîtrise ce palier.`,
                        })
                      }
                      className="px-4 py-2 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <Radio className="w-3.5 h-3.5 text-[#FACC15]" />
                      <span>{isFr ? 'Défendre à l’oral (Gemini Live)' : 'Defend Live (Voice)'}</span>
                    </button>
                  )}
                </div>

                {activeBloomChallenge.aiFeedback && (
                  <div className="p-3.5 rounded-xl bg-white dark:bg-[#22221F] border border-[#166534]/30 text-xs text-[#1E1E1C] dark:text-[#ECEBE6] space-y-1">
                    <span className="font-bold text-[#166534] dark:text-[#86EFAC] block">
                      {isFr ? 'Retour pédagogique (Bloom) :' : 'Bloom Feedback:'}
                    </span>
                    <p className="leading-relaxed whitespace-pre-line">{activeBloomChallenge.aiFeedback}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: SPACED REPETITION DAY 1, 3, 7, 14, 30 */}
      {activeSection === 'spaced' && (
        <div className="liquid-glass-card rounded-[26px] p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                {isFr
                  ? 'Calendrier de Répétition Espacée : Jour 1, 3, 7, 14 et 30'
                  : 'Spaced Repetition Schedule: Day 1, 3, 7, 14 & 30'}
              </h2>
              <p className="text-xs text-[#78776F] dark:text-[#A3A29B]">
                {isFr
                  ? 'Valide chaque session aux intervalles scientifiques J+1, J+3, J+7, J+14 et J+30 ou lance un sprint vocal Gemini Live sur un palier.'
                  : 'Complete each review checkpoint at Day 1, 3, 7, 14, and 30 or run a Gemini Live vocal review sprint.'}
              </p>
            </div>
            <span className="font-mono text-xs font-bold px-3 py-1.5 rounded-xl bg-sky-100 dark:bg-sky-950/50 text-sky-900 dark:text-sky-200 tabular-nums self-start sm:self-auto">
              {srsCompletedCount} / 5 {isFr ? 'sessions validées' : 'completed'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {srsMilestones.map((m) => {
              const planDay = adaptiveToolkit?.spacedFocusPlan?.find((p) => p.day === m.day);
              const statusLabel =
                m.status === 'completed'
                  ? isFr
                    ? 'Validé ✓'
                    : 'Done ✓'
                  : m.status === 'due_today'
                  ? isFr
                    ? 'À réviser aujourd’hui'
                    : 'Due today'
                  : m.status === 'overdue'
                  ? isFr
                    ? 'À rattraper'
                    : 'Overdue'
                  : isFr
                  ? 'Planifié'
                  : 'Upcoming';

              const cardStyle =
                m.status === 'completed'
                  ? 'border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                  : m.status === 'due_today'
                  ? 'border-amber-400 bg-amber-50/80 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200 ring-2 ring-amber-400/30'
                  : m.status === 'overdue'
                  ? 'border-rose-400 bg-rose-50/70 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200'
                  : 'border-[#E7E5DC] dark:border-[#34342E] bg-[#FAF9F5] dark:bg-[#1A1816] text-[#44443F] dark:text-[#D5D3CA]';

              return (
                <div
                  key={m.day}
                  className={`p-4 rounded-2xl border-2 flex flex-col justify-between gap-3 ${cardStyle}`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-base font-bold tabular-nums">
                        {isFr ? `Jour ${m.day}` : `Day ${m.day}`}
                      </span>
                      <span className="font-mono text-[11px] opacity-80">{m.dateLabel}</span>
                    </div>
                    <p className="text-[11px] font-semibold">{statusLabel}</p>
                    {planDay && (
                      <div className="pt-1.5 border-t border-current/15 text-[11px] space-y-0.5">
                        <span className="font-bold block leading-tight">{planDay.focusTitle}</span>
                        <span className="opacity-85 block leading-snug">{planDay.task}</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {onLaunchLive && m.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={() =>
                          onLaunchLive({
                            area: 'spaced_repetition',
                            spacedDay: m.day,
                            label: isFr ? `Sprint vocal J+${m.day}` : `Live Sprint Day ${m.day}`,
                            promptSeed: `Révision espacée Jour ${m.day}.${planDay ? ` Objectif du jour : ${planDay.focusTitle} — ${planDay.task}.` : ''} Fais un sprint flash de 3 questions rapides sur les notions clés et flashcards à revoir, puis appelle complete_spaced_day(day=${m.day}) s'il réussit.`,
                          })
                        }
                        className="w-full py-1.5 px-2 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Radio className="w-3 h-3 text-[#FACC15]" />
                        <span>{isFr ? `Sprint Live J+${m.day}` : `Live Sprint D${m.day}`}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleToggleSpacedDay(m.day)}
                      className={`w-full py-2 px-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                        m.status === 'completed'
                          ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                          : 'bg-white dark:bg-[#22221F] border border-current hover:opacity-90'
                      }`}
                    >
                      {m.status === 'completed'
                        ? isFr
                          ? 'Révisé ✓'
                          : 'Reviewed ✓'
                        : isFr
                        ? `Valider J+${m.day}`
                        : `Complete Day ${m.day}`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="p-4 rounded-xl bg-[#FAF9F5] dark:bg-[#1A1816] border border-[#E7E5DC] dark:border-[#2D2D29] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="text-xs text-[#44443F] dark:text-[#D5D3CA]">
              <strong className="text-[#1E1E1C] dark:text-white block">
                {isFr
                  ? 'Routine recommandée à chaque échéance (J+1, 3, 7, 14, 30) :'
                  : 'Recommended routine on each milestone:'}
              </strong>
              <span>
                {isFr
                  ? '1) Revois les flashcards « À revoir », 2) Refais les problèmes pratiques, ou lance un Sprint Live.'
                  : '1) Review flagged flashcards, 2) Solve practice problems, or start a Live voice sprint.'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onGoToFlashcards}
                className="px-3 py-2 rounded-xl bg-[#166534] text-white text-xs font-bold cursor-pointer"
              >
                {isFr ? 'Lancer Flashcards' : 'Start Flashcards'}
              </button>
              <button
                type="button"
                onClick={onGoToQuiz}
                className="px-3 py-2 rounded-xl border border-[#D5D3CA] dark:border-[#3E3E38] bg-white dark:bg-[#22221F] text-xs font-semibold cursor-pointer"
              >
                {isFr ? 'Problèmes & Lacunes' : 'Practice & Gaps'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: SUBJECT & COURSE ADAPTIVE AI LAB */}
      {activeSection === 'adaptive' && (
        <div className="space-y-5">
          {!adaptiveToolkit ? (
            <div className="liquid-glass-card rounded-[26px] border-dashed border-purple-400/50 dark:border-purple-600/45 p-6 sm:p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-purple-100 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 flex items-center justify-center mx-auto">
                <Wand2 className="w-6 h-6" />
              </div>
              <div className="max-w-lg mx-auto space-y-1.5">
                <h2 className="font-serif text-xl font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                  {isFr
                    ? `Adapter les ateliers IA à « ${sheet.subjectName} »`
                    : `Adapt AI Lab to "${sheet.subjectName}"`}
                </h2>
                <p className="text-xs text-[#66665F] dark:text-[#A3A29B] leading-relaxed">
                  {isFr
                    ? `L'IA analyse ton cours exact (« ${sheet.title} ») pour fabriquer automatiquement un laboratoire interactif propre à ta matière (simulateur de formules, journal Débit/Crédit, syllogisme juridique, dialectique/contraction, arène de langues ou distinction de concepts) et personnaliser ton planning J+1..30.`
                    : `AI analyzes this exact lesson to build a subject-native interactive simulator, custom SQ3R prompts, and personalized spaced repetition checkpoints.`}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleGenerateAdaptiveToolkit}
                  disabled={isGeneratingAdaptive}
                  className="px-5 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-60 cursor-pointer shadow-sm"
                >
                  {isGeneratingAdaptive ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#FACC15]" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-[#FACC15]" />
                  )}
                  <span>
                    {isGeneratingAdaptive
                      ? isFr
                        ? 'Analyse IA du cours en cours...'
                        : 'Analyzing course...'
                      : isFr
                      ? 'Générer les ateliers sur mesure (IA)'
                      : 'Build Custom AI Lab'}
                  </span>
                </button>
                {onLaunchLive && (
                  <button
                    type="button"
                    onClick={() =>
                      onLaunchLive({
                        area: 'adaptive_lab',
                        label: `${sheet.subjectName} · Coach Live`,
                        promptSeed: `Atelier interactif en direct sur "${sheet.title}" (${sheet.subjectName}). Adopte la méthodologie de la matière et challenge l'élève sur un cas ou jeu de rôle concret.`,
                      })
                    }
                    className="px-4 py-2.5 rounded-xl border border-[#D5D3CA] dark:border-[#3E3E38] bg-[#FAF9F5] dark:bg-[#1A1816] text-xs font-bold text-[#1E1E1C] dark:text-[#ECEBE6] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Radio className="w-3.5 h-3.5 text-[#166534] dark:text-[#86EFAC]" />
                    <span>{isFr ? 'Démarrer en direct (Gemini Live)' : 'Launch on Gemini Live'}</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Top Specialty & Exam Golden Rule Card */}
              <div className="liquid-glass-dynamic rounded-[26px] p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                      {adaptiveToolkit.detectedSpecialty} · {adaptiveToolkit.studyCoachPersona}
                    </span>
                    <h2 className="font-serif text-lg sm:text-xl font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                      {isFr ? 'Règle d’Or Attendue sur la Copie' : 'Exam Grader Golden Rule'}
                    </h2>
                  </div>

                  {onLaunchLive && (
                    <button
                      type="button"
                      onClick={() =>
                        onLaunchLive({
                          area: 'adaptive_lab',
                          label: adaptiveToolkit.detectedSpecialty,
                          promptSeed: `Rôle coach : ${adaptiveToolkit.studyCoachPersona}\nSpécialité : ${adaptiveToolkit.detectedSpecialty}\nRègle d'or d'examen : ${adaptiveToolkit.examSuccessFormula}\n${adaptiveToolkit.languageLab?.liveRoleplayScenario ? `Scénario jeu de rôle : ${adaptiveToolkit.languageLab.liveRoleplayScenario}` : ''}`,
                        })
                      }
                      className="px-3.5 py-2 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Radio className="w-3.5 h-3.5 text-[#FACC15]" />
                      <span>{isFr ? 'Coach Matière sur Gemini Live' : 'Live Subject Coach'}</span>
                    </button>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-purple-50/70 dark:bg-purple-950/25 border border-purple-200 dark:border-purple-900/60 text-xs font-semibold text-[#1E1E1C] dark:text-[#ECEBE6] leading-relaxed">
                  {adaptiveToolkit.examSuccessFormula}
                </div>
              </div>

              {/* LAB 1: QUANT / FINANCE FORMULA SIMULATOR */}
              {adaptiveToolkit.formulaLab && (
                <div className="liquid-glass-card rounded-[26px] p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <SlidersHorizontal className="w-4 h-4 text-[#166534] dark:text-[#86EFAC]" />
                      <h3 className="font-serif text-lg font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                        {adaptiveToolkit.formulaLab.title}
                      </h3>
                    </div>
                    <span className="font-mono text-xs px-2.5 py-1 rounded-lg bg-[#FAF9F5] dark:bg-[#1A1816] border border-[#E7E5DC] dark:border-[#2D2D29] font-semibold">
                      {adaptiveToolkit.formulaLab.formulaDisplay}
                    </span>
                  </div>

                  {/* Interactive Variables Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {adaptiveToolkit.formulaLab.variables.map((v) => {
                      const val = formulaVarValues[v.key] ?? v.defaultValue;
                      return (
                        <div
                          key={v.key}
                          className="p-3.5 rounded-xl bg-[#FAF9F5] dark:bg-[#1A1816] border border-[#E7E5DC] dark:border-[#2D2D29] space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <label className="font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                              {v.label}
                            </label>
                            <span className="font-mono font-bold text-[#166534] dark:text-[#86EFAC] tabular-nums">
                              {val} {v.unit}
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <input
                              type="range"
                              min={v.min}
                              max={v.max}
                              step={v.step || 1}
                              value={val}
                              onChange={(e) =>
                                setFormulaVarValues((prev) => ({
                                  ...prev,
                                  [v.key]: Number(e.target.value),
                                }))
                              }
                              className="flex-1 accent-[#166534] cursor-pointer"
                            />
                            <input
                              type="number"
                              value={val}
                              step={v.step || 1}
                              onChange={(e) =>
                                setFormulaVarValues((prev) => ({
                                  ...prev,
                                  [v.key]: Number(e.target.value) || 0,
                                }))
                              }
                              className="w-24 px-2 py-1 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] bg-white dark:bg-[#22221F] font-mono text-xs tabular-nums text-right"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Live Calculated Result */}
                  <div className="p-4 rounded-xl bg-[#166534] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-white/75 block">
                        {adaptiveToolkit.formulaLab.outputLabel}
                      </span>
                      <span className="font-mono text-2xl font-bold tabular-nums text-[#FACC15]">
                        {formulaResult !== null
                          ? `${formulaResult.toLocaleString(isFr ? 'fr-FR' : 'en-US', {
                              maximumFractionDigits: 4,
                            })} ${adaptiveToolkit.formulaLab.outputUnit}`
                          : '—'}
                      </span>
                    </div>

                    {onLaunchLive && (
                      <button
                        type="button"
                        onClick={() =>
                          onLaunchLive({
                            area: 'adaptive_lab',
                            label: adaptiveToolkit.formulaLab!.title,
                            promptSeed: `Simulateur "${adaptiveToolkit.formulaLab!.title}" (${adaptiveToolkit.formulaLab!.formulaDisplay}). Paramètres actuels : ${JSON.stringify(formulaVarValues)} => Résultat = ${formulaResult} ${adaptiveToolkit.formulaLab!.outputUnit}. Question What-If : ${adaptiveToolkit.formulaLab!.whatIfQuestion}`,
                          })
                        }
                        className="px-3.5 py-2 rounded-xl bg-white text-[#14532D] hover:bg-[#FAF7F0] text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Radio className="w-3.5 h-3.5 text-[#166534]" />
                        <span>{isFr ? 'Tester le What-If sur Gemini Live' : 'Test What-If Live'}</span>
                      </button>
                    )}
                  </div>

                  <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800 text-xs space-y-1">
                    <p className="font-bold text-amber-950 dark:text-amber-100">
                      <Calculator className="w-3.5 h-3.5 inline mr-1.5" />
                      {adaptiveToolkit.formulaLab.whatIfQuestion}
                    </p>
                    <p className="text-[#44443F] dark:text-[#D5D3CA]">
                      {adaptiveToolkit.formulaLab.interpretationRule}
                    </p>
                  </div>
                </div>
              )}

              {/* LAB 2: ACCOUNTING DEBIT / CREDIT JOURNAL LAB */}
              {adaptiveToolkit.journalLab && (
                <div className="liquid-glass-card rounded-[26px] p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-serif text-lg font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                      {adaptiveToolkit.journalLab.title}
                    </h3>
                    <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                      <span
                        className={`px-2.5 py-1 rounded-lg font-bold ${
                          debitSum > 0 && Math.abs(debitSum - creditSum) < 0.01
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200'
                        }`}
                      >
                        Débit: {debitSum.toLocaleString()} · Crédit: {creditSum.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs font-medium text-[#1E1E1C] dark:text-[#ECEBE6] bg-[#FAF9F5] dark:bg-[#1A1816] p-3.5 rounded-xl border border-[#E7E5DC] dark:border-[#2D2D29]">
                    {adaptiveToolkit.journalLab.scenario}
                  </p>

                  <div className="space-y-2">
                    {journalDraftLines.map((line, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                        <select
                          value={line.side}
                          onChange={(e) =>
                            setJournalDraftLines((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, side: e.target.value as 'debit' | 'credit' }
                                  : item
                              )
                            )
                          }
                          className="col-span-4 sm:col-span-3 px-2.5 py-2 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] bg-[#FAF9F5] dark:bg-[#1A1816] text-xs font-bold"
                        >
                          <option value="debit">{isFr ? 'DÉBIT' : 'DEBIT'}</option>
                          <option value="credit">{isFr ? 'CRÉDIT' : 'CREDIT'}</option>
                        </select>
                        <input
                          type="text"
                          value={line.accountLabel}
                          onChange={(e) =>
                            setJournalDraftLines((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, accountLabel: e.target.value } : item
                              )
                            )
                          }
                          placeholder={isFr ? 'N° & Intitulé de compte...' : 'Account # & label...'}
                          className="col-span-5 sm:col-span-6 px-3 py-2 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] bg-[#FAF9F5] dark:bg-[#1A1816] text-xs"
                        />
                        <input
                          type="number"
                          value={line.amount || ''}
                          onChange={(e) =>
                            setJournalDraftLines((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, amount: Number(e.target.value) || 0 } : item
                              )
                            )
                          }
                          placeholder="0"
                          className="col-span-2 px-2 py-2 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] bg-[#FAF9F5] dark:bg-[#1A1816] font-mono text-xs text-right tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setJournalDraftLines((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="col-span-1 p-1.5 text-[#8C8B82] hover:text-rose-600 cursor-pointer flex justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setJournalDraftLines((prev) => [
                          ...prev,
                          { side: 'credit', accountLabel: '', amount: 0, explanation: '' },
                        ])
                      }
                      className="px-3 py-1.5 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isFr ? 'Ajouter une ligne' : 'Add line'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowJournalCorrection((p) => !p)}
                      className="px-3 py-1.5 rounded-lg bg-[#166534] text-white text-xs font-bold cursor-pointer"
                    >
                      {showJournalCorrection
                        ? isFr
                          ? 'Masquer le journal attendu'
                          : 'Hide expected entry'
                        : isFr
                        ? 'Vérifier l’écriture comptable'
                        : 'Check expected entry'}
                    </button>

                    {onLaunchLive && (
                      <button
                        type="button"
                        onClick={() =>
                          onLaunchLive({
                            area: 'adaptive_lab',
                            label: adaptiveToolkit.journalLab!.title,
                            promptSeed: `Écriture comptable : ${adaptiveToolkit.journalLab!.scenario}\nBrouillon élève : ${JSON.stringify(journalDraftLines)}\nJournal attendu : ${JSON.stringify(adaptiveToolkit.journalLab!.expectedLines)}\nAudite sa partie double à l'oral.`,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#166534]/10 dark:bg-[#86EFAC]/15 border border-[#166534]/30 text-[#166534] dark:text-[#86EFAC] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>{isFr ? 'Auditer sur Gemini Live' : 'Audit on Live'}</span>
                      </button>
                    )}
                  </div>

                  {showJournalCorrection && (
                    <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800 space-y-2 text-xs">
                      <p className="font-bold text-emerald-900 dark:text-emerald-200">
                        {adaptiveToolkit.journalLab.keyRule}
                      </p>
                      <div className="space-y-1.5 font-mono">
                        {adaptiveToolkit.journalLab.expectedLines.map((l, i) => (
                          <div
                            key={i}
                            className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-white/80 dark:bg-[#1E1E1C]"
                          >
                            <span>
                              <strong className={l.side === 'debit' ? 'text-sky-700' : 'text-amber-700'}>
                                [{l.side === 'debit' ? 'DÉBIT' : 'CRÉDIT'}]
                              </strong>{' '}
                              {l.accountLabel}
                            </span>
                            <span className="font-bold tabular-nums">{l.amount.toLocaleString()}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* LAB 3: DIALECTIC / LEGAL SYLLOGISM / STRATEGY / CONTRACTION */}
              {adaptiveToolkit.dialecticLab && (
                <div className="liquid-glass-card rounded-[26px] p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Scale className="w-4 h-4 text-[#166534] dark:text-[#86EFAC]" />
                      <h3 className="font-serif text-lg font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                        {adaptiveToolkit.dialecticLab.title}
                      </h3>
                    </div>
                    {adaptiveToolkit.dialecticLab.targetWordCount ? (
                      <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 tabular-nums">
                        {totalDialecticWordCount} / {adaptiveToolkit.dialecticLab.targetWordCount}{' '}
                        {isFr ? 'mots' : 'words'}
                      </span>
                    ) : null}
                  </div>

                  <p className="text-xs font-medium text-[#1E1E1C] dark:text-[#ECEBE6] bg-[#FAF9F5] dark:bg-[#1A1816] p-3.5 rounded-xl border border-[#E7E5DC] dark:border-[#2D2D29] leading-relaxed">
                    {adaptiveToolkit.dialecticLab.casePrompt}
                  </p>

                  <div className="space-y-3">
                    {adaptiveToolkit.dialecticLab.steps.map((step, idx) => {
                      const val = adaptiveToolkit.dialecticLab?.userInputs?.[idx] || '';
                      return (
                        <div
                          key={idx}
                          className="p-3.5 rounded-xl bg-[#FAF9F5] dark:bg-[#1A1816] border border-[#E7E5DC] dark:border-[#2D2D29] space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#166534] dark:text-[#86EFAC]">
                              {idx + 1}. {step.label}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setDialecticModelVisible((p) => ({ ...p, [idx]: !p[idx] }))
                              }
                              className="text-[11px] font-semibold text-[#66665F] hover:text-[#1E1E1C] dark:text-[#A3A29B] flex items-center gap-1 cursor-pointer"
                            >
                              {dialecticModelVisible[idx] ? (
                                <EyeOff className="w-3 h-3" />
                              ) : (
                                <Eye className="w-3 h-3" />
                              )}
                              <span>{isFr ? 'Modèle' : 'Model'}</span>
                            </button>
                          </div>

                          <textarea
                            rows={2}
                            value={val}
                            onChange={(e) => {
                              const nextText = e.target.value;
                              onUpdateStudyMastery((prev) => {
                                if (!prev?.adaptiveToolkit?.dialecticLab) return prev || {};
                                return {
                                  ...prev,
                                  adaptiveToolkit: {
                                    ...prev.adaptiveToolkit,
                                    dialecticLab: {
                                      ...prev.adaptiveToolkit.dialecticLab,
                                      userInputs: {
                                        ...(prev.adaptiveToolkit.dialecticLab.userInputs || {}),
                                        [idx]: nextText,
                                      },
                                    },
                                  },
                                };
                              });
                            }}
                            placeholder={step.guidePlaceholder}
                            className="w-full p-2.5 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] bg-white dark:bg-[#22221F] text-xs text-[#1E1E1C] dark:text-[#ECEBE6] focus:outline-none focus:ring-1 focus:ring-[#166534]"
                          />

                          {dialecticModelVisible[idx] && (
                            <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-950 dark:text-emerald-100">
                              {step.modelAnswer}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleEvaluateDialecticLab}
                      disabled={isEvaluatingLab}
                      className="px-4 py-2 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                    >
                      {isEvaluatingLab ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FACC15]" />
                      ) : (
                        <Send className="w-3.5 h-3.5 text-[#FACC15]" />
                      )}
                      <span>{isFr ? 'Évaluer par le prof IA' : 'Evaluate with AI'}</span>
                    </button>

                    {onLaunchLive && (
                      <button
                        type="button"
                        onClick={() =>
                          onLaunchLive({
                            area: 'adaptive_lab',
                            label: adaptiveToolkit.dialecticLab!.title,
                            promptSeed: `Atelier (${adaptiveToolkit.dialecticLab!.mode}) : ${adaptiveToolkit.dialecticLab!.casePrompt}\nÉcoute l'argumentation orale de l'élève étape par étape (${adaptiveToolkit.dialecticLab!.steps.map((s) => s.label).join(' -> ')}) et challenge-le avec rigueur.`,
                          })
                        }
                        className="px-4 py-2 rounded-xl bg-[#166534]/10 dark:bg-[#86EFAC]/15 border border-[#166534]/30 text-[#166534] dark:text-[#86EFAC] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>{isFr ? 'Plaider / Débattre sur Gemini Live' : 'Debate Live'}</span>
                      </button>
                    )}
                  </div>

                  {labFeedback && (
                    <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800 text-xs text-[#1E1E1C] dark:text-[#ECEBE6] whitespace-pre-line leading-relaxed">
                      {labFeedback}
                    </div>
                  )}
                </div>
              )}

              {/* LAB 4: LANGUAGE ARENA (ENGLISH / SPANISH / BUSINESS) */}
              {adaptiveToolkit.languageLab && (
                <div className="liquid-glass-card rounded-[26px] p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Languages className="w-4 h-4 text-[#166534] dark:text-[#86EFAC]" />
                      <h3 className="font-serif text-lg font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                        {adaptiveToolkit.languageLab.title} ({adaptiveToolkit.languageLab.targetLanguageLabel})
                      </h3>
                    </div>

                    {onLaunchLive && (
                      <button
                        type="button"
                        onClick={() =>
                          onLaunchLive({
                            area: 'adaptive_lab',
                            label: isFr
                              ? `Jeu de rôle ${adaptiveToolkit.languageLab!.targetLanguageLabel}`
                              : `${adaptiveToolkit.languageLab!.targetLanguageLabel} Live Roleplay`,
                            promptSeed: `JEUX DE RÔLE EN LANGUE CIBLE (${adaptiveToolkit.languageLab!.targetLanguageLabel}) : ${adaptiveToolkit.languageLab!.liveRoleplayScenario}\nParle principalement dans la langue cible (${adaptiveToolkit.languageLab!.targetLanguageLabel}), corrige gentiment les faux-amis et guide l'élève à voix haute.`,
                          })
                        }
                        className="px-3.5 py-2 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Radio className="w-3.5 h-3.5 text-[#FACC15]" />
                        <span>{isFr ? 'Jeu de rôle sur Gemini Live' : 'Start Live Roleplay'}</span>
                      </button>
                    )}
                  </div>

                  {/* Traps */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                    {adaptiveToolkit.languageLab.trapsToWatch.map((t, i) => (
                      <div
                        key={i}
                        className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800 space-y-1"
                      >
                        <span className="font-bold text-rose-700 dark:text-rose-300 block">
                          ✗ {t.trap}
                        </span>
                        <span className="font-bold text-emerald-800 dark:text-emerald-300 block">
                          ✓ {t.correction}
                        </span>
                        <span className="text-[#55554F] dark:text-[#A3A29B] italic block">
                          {t.example}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Translation Drills */}
                  <div className="space-y-3">
                    {adaptiveToolkit.languageLab.translationDrills.map((drill, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl bg-[#FAF9F5] dark:bg-[#1A1816] border border-[#E7E5DC] dark:border-[#2D2D29] space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-bold uppercase text-sky-700 dark:text-sky-300">
                            {drill.direction}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setShowTranslationKey((p) => ({ ...p, [idx]: !p[idx] }))
                            }
                            className="text-[11px] font-semibold text-[#66665F] hover:text-[#1E1E1C] cursor-pointer"
                          >
                            {showTranslationKey[idx]
                              ? isFr
                                ? 'Masquer corrigé'
                                : 'Hide key'
                              : isFr
                              ? 'Voir modèle'
                              : 'Show key'}
                          </button>
                        </div>
                        <p className="font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                          « {drill.promptSentence} »
                        </p>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={translationInputs[idx] || ''}
                            onChange={(e) =>
                              setTranslationInputs((p) => ({ ...p, [idx]: e.target.value }))
                            }
                            placeholder={isFr ? 'Ta traduction...' : 'Your translation...'}
                            className="flex-1 px-3 py-2 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] bg-white dark:bg-[#22221F] text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleEvaluateTranslation(idx)}
                            disabled={translatingIdx === idx || !translationInputs[idx]?.trim()}
                            className="px-3 py-2 rounded-lg bg-[#166534] text-white text-xs font-bold disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
                          >
                            {translatingIdx === idx ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Send className="w-3.5 h-3.5 text-[#FACC15]" />
                            )}
                            <span>{isFr ? 'Corriger (IA)' : 'Grade'}</span>
                          </button>
                        </div>
                        {translationFeedback[idx] && (
                          <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 text-emerald-950 dark:text-emerald-100">
                            {translationFeedback[idx]}
                          </div>
                        )}
                        {showTranslationKey[idx] && (
                          <div className="p-2.5 rounded-lg bg-white dark:bg-[#22221F] border border-[#D5D3CA] dark:border-[#383733] font-semibold">
                            → {drill.modelTranslation}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* LAB 5: CONCEPT DISTINCTIONS & CAUSALITY LAB */}
              {adaptiveToolkit.conceptLab && (
                <div className="liquid-glass-card rounded-[26px] p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-serif text-lg font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                      {adaptiveToolkit.conceptLab.title}
                    </h3>
                    {onLaunchLive && (
                      <button
                        type="button"
                        onClick={() =>
                          onLaunchLive({
                            area: 'adaptive_lab',
                            label: adaptiveToolkit.conceptLab!.title,
                            promptSeed: `Atelier Distinctions & Causalité : ${adaptiveToolkit.conceptLab!.pairs.map((p) => `${p.conceptA} vs ${p.conceptB}`).join(', ')}. Interroge l'élève sur la différence clé entre ces paires sans lui lire la réponse.`,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#166534] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Radio className="w-3.5 h-3.5 text-[#FACC15]" />
                        <span>{isFr ? 'Tester à l’oral (Live)' : 'Test Live'}</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {adaptiveToolkit.conceptLab.pairs.map((pair, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl bg-[#FAF9F5] dark:bg-[#1A1816] border border-[#E7E5DC] dark:border-[#2D2D29] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#166534] dark:text-[#86EFAC]">
                            {pair.conceptA} ≠ {pair.conceptB}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedConceptPairs((p) => ({ ...p, [idx]: !p[idx] }))
                            }
                            className="text-[11px] font-semibold text-[#66665F] hover:text-[#1E1E1C] cursor-pointer"
                          >
                            {revealedConceptPairs[idx]
                              ? isFr
                                ? 'Masquer'
                                : 'Hide'
                              : isFr
                              ? 'Révéler'
                              : 'Reveal'}
                          </button>
                        </div>
                        {revealedConceptPairs[idx] ? (
                          <div className="space-y-1 text-[#2A2A26] dark:text-[#D5D3CA]">
                            <p>{pair.keyDifference}</p>
                            <p className="italic text-[#66665F] dark:text-[#A3A29B]">
                              Ex : {pair.courseExample}
                            </p>
                          </div>
                        ) : (
                          <p className="text-[#8C8B82] italic">
                            {isFr
                              ? 'Essaie d’énoncer la différence de mémoire avant de révéler...'
                              : 'Explain the difference from memory before revealing...'}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>

                  {adaptiveToolkit.conceptLab.causalitySteps?.length > 0 && (
                    <div className="p-4 rounded-xl bg-[#FAF9F5] dark:bg-[#1A1816] border border-[#E7E5DC] dark:border-[#2D2D29] space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                          {adaptiveToolkit.conceptLab.causalityPrompt}
                        </span>
                        {revealedCausalityCount <
                          adaptiveToolkit.conceptLab.causalitySteps.length && (
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedCausalityCount((c) => c + 1)
                            }
                            className="px-2.5 py-1 rounded-lg bg-[#166534] text-white text-[11px] font-bold cursor-pointer"
                          >
                            {isFr ? '+ Étape suivante' : '+ Next step'}
                          </button>
                        )}
                      </div>
                      <ol className="space-y-1.5">
                        {adaptiveToolkit.conceptLab.causalitySteps
                          .slice(0, revealedCausalityCount)
                          .map((step, i) => (
                            <li key={i} className="font-medium text-[#2A2A26] dark:text-[#D5D3CA]">
                              <span className="font-mono font-bold text-[#166534] dark:text-[#86EFAC] mr-1.5">
                                {i + 1}.
                              </span>
                              {step}
                            </li>
                          ))}
                      </ol>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

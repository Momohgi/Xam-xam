import React, { useEffect, useMemo, useState } from 'react';
import {
  CustomPracticeProblem,
  LiveStudyFocusContext,
  PracticeGapItem,
  QuizQuestion,
  StudyMasteryState,
  StudySheet,
} from '../types/sheet';
import { getSubjectTheme } from '../data/subjectThemes';
import { matchRelatedCourseConcept } from '../utils/studyMethods';
import {
  AlertCircle,
  Award,
  CheckCircle,
  CheckCircle2,
  ChevronLeft,
  Eye,
  EyeOff,
  Lightbulb,
  Loader2,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Send,
  Sparkles,
  Timer,
  Wrench,
} from 'lucide-react';

interface QuizExamViewProps {
  sheet: StudySheet;
  language: 'fr' | 'en';
  onBackToSheet: () => void;
  onUpdateStudyMastery?: (updater: (prev: StudyMasteryState | undefined) => StudyMasteryState) => void;
  onLaunchLive?: (focus: LiveStudyFocusContext) => void;
}

interface PracticeProblemEntry {
  key: string;
  sourceLabel: string;
  q: string;
  a: string;
}

export const QuizExamView: React.FC<QuizExamViewProps> = ({
  sheet,
  language,
  onBackToSheet,
  onUpdateStudyMastery,
  onLaunchLive,
}) => {
  const isFr = language === 'fr';
  const theme = getSubjectTheme(sheet.subjectId);

  // Combine course exam questions, worked case practice steps, AND AI-generated custom problems
  const practiceProblems: PracticeProblemEntry[] = useMemo(() => {
    const baseQuestions: PracticeProblemEntry[] = (sheet.questions || []).map(
      (item: QuizQuestion, idx: number) => ({
        key: `q-${idx}`,
        sourceLabel: isFr ? 'Question d’examen' : 'Exam problem',
        q: item.q,
        a: item.a,
      })
    );

    const caseProblems: PracticeProblemEntry[] = (sheet.cas_pratique?.etapes || []).map(
      (step, idx) => ({
        key: `case-${idx}`,
        sourceLabel: isFr ? `Cas pratique · Étape ${step.numero}` : `Case problem · Step ${step.numero}`,
        q: `${step.titre} — ${sheet.cas_pratique?.enonce ? `${sheet.cas_pratique.enonce.slice(0, 110)}... ` : ''}(Principe : ${step.formule_ou_principe})`,
        a: `${step.calcul_detaille}\nRésultat : ${step.resultat}\nInterprétation : ${step.interpretation_du_prof}`,
      })
    );

    const customProblems: PracticeProblemEntry[] = (
      sheet.study_mastery?.customPracticeProblems || []
    ).map((cp: CustomPracticeProblem) => ({
      key: cp.id,
      sourceLabel: cp.sourceLabel || (isFr ? 'Problème IA matière' : 'AI Practice Problem'),
      q: cp.q,
      a: cp.a,
    }));

    return [...customProblems, ...baseQuestions, ...caseProblems];
  }, [sheet.questions, sheet.cas_pratique, sheet.study_mastery?.customPracticeProblems, isFr]);

  // Timer state
  const [selectedDurationMinutes, setSelectedDurationMinutes] = useState<number>(10);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(10 * 60);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);
  const [timerExpired, setTimerExpired] = useState<boolean>(false);

  // Student inputs & grading
  const [studentAnswers, setStudentAnswers] = useState<Record<string, string>>({});
  const [revealedSolutions, setRevealedSolutions] = useState<Record<string, boolean>>({});
  const [grades, setGrades] = useState<Record<string, boolean | null>>({});

  // AI grading & subject-adaptive problem generation
  const [evaluatingProblemKey, setEvaluatingProblemKey] = useState<string | null>(null);
  const [problemAiFeedback, setProblemAiFeedback] = useState<
    Record<string, { isCorrect: boolean; feedback: string }>
  >({});
  const [isGeneratingProblem, setIsGeneratingProblem] = useState<boolean>(false);
  const [problemGenError, setProblemGenError] = useState<string | null>(null);

  // Gap remediation state
  const [loadingGapId, setLoadingGapId] = useState<string | null>(null);
  const [revealedRemedialSol, setRevealedRemedialSol] = useState<Record<string, boolean>>({});
  const [revealedRemedialHint, setRevealedRemedialHint] = useState<Record<string, boolean>>({});

  const gaps: PracticeGapItem[] = sheet.study_mastery?.gaps || [];
  const openGaps = gaps.filter((g) => g.status === 'open');
  const fixedGaps = gaps.filter((g) => g.status === 'fixed');

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    if (isTimerRunning && secondsRemaining > 0) {
      interval = setInterval(() => {
        setSecondsRemaining((prev) => {
          if (prev <= 1) {
            setIsTimerRunning(false);
            setTimerExpired(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isTimerRunning, secondsRemaining]);

  const handleResetTimer = (minutes?: number) => {
    setIsTimerRunning(false);
    setTimerExpired(false);
    const m = minutes !== undefined ? minutes : selectedDurationMinutes;
    setSelectedDurationMinutes(m);
    setSecondsRemaining(m * 60);
  };

  const formatTime = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const toggleSolution = (key: string) => {
    setRevealedSolutions((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const setProblemGrade = (
    problem: PracticeProblemEntry,
    isCorrect: boolean,
    customGapConcept?: string
  ) => {
    setGrades((prev) => ({
      ...prev,
      [problem.key]: isCorrect,
    }));

    if (!onUpdateStudyMastery) return;

    const normalizedQ = problem.q.toLowerCase().trim();
    onUpdateStudyMastery((prev) => {
      const currentGaps = prev?.gaps || [];
      const existingIdx = currentGaps.findIndex(
        (g) => g.sourceQuestion.toLowerCase().trim() === normalizedQ
      );

      if (!isCorrect) {
        const related =
          customGapConcept?.trim() ||
          matchRelatedCourseConcept(problem.q, problem.a, sheet, language);
        const attempt = studentAnswers[problem.key]?.trim();
        if (existingIdx >= 0) {
          const updated = [...currentGaps];
          updated[existingIdx] = {
            ...updated[existingIdx],
            status: 'open',
            studentAttempt: attempt || updated[existingIdx].studentAttempt,
            relatedConcept: related,
          };
          return { ...prev, gaps: updated };
        }
        const newGap: PracticeGapItem = {
          id: `gap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sourceQuestion: problem.q,
          expectedAnswer: problem.a,
          studentAttempt: attempt || undefined,
          relatedConcept: related,
          status: 'open',
          detectedAt: Date.now(),
        };
        return { ...prev, gaps: [newGap, ...currentGaps] };
      } else if (existingIdx >= 0) {
        const updated = [...currentGaps];
        updated[existingIdx] = {
          ...updated[existingIdx],
          status: 'fixed',
          fixedAt: Date.now(),
        };
        return { ...prev, gaps: updated };
      }
      return prev || {};
    });
  };

  const handleEvaluatePracticeAnswer = async (problem: PracticeProblemEntry) => {
    const attempt = studentAnswers[problem.key]?.trim();
    if (!attempt) return;
    setEvaluatingProblemKey(problem.key);
    try {
      const res = await fetch('/api/study-evaluate-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'practice_answer',
          language,
          sheetContext: sheet,
          payload: {
            question: problem.q,
            expectedAnswer: problem.a,
            studentAttempt: attempt,
          },
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Error');
      const isCorrect = Boolean(data.isCorrect);
      setProblemAiFeedback((prev) => ({
        ...prev,
        [problem.key]: {
          isCorrect,
          feedback: String(data.feedback || ''),
        },
      }));
      setProblemGrade(problem, isCorrect, data.detectedGapConcept);
    } catch {
      setRevealedSolutions((prev) => ({ ...prev, [problem.key]: true }));
      setProblemAiFeedback((prev) => ({
        ...prev,
        [problem.key]: {
          isCorrect: false,
          feedback: isFr
            ? 'Évaluation IA momentanément indisponible : compare directement avec le corrigé affiché ci-dessous.'
            : 'AI grading temporarily unavailable: compare directly with the model solution below.',
        },
      }));
    } finally {
      setEvaluatingProblemKey(null);
    }
  };

  const handleGenerateSubjectProblem = async () => {
    if (!onUpdateStudyMastery) return;
    setIsGeneratingProblem(true);
    setProblemGenError(null);
    try {
      const res = await fetch('/api/study-evaluate-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'generate_practice_problem',
          language,
          sheetContext: sheet,
          payload: {
            openGaps: openGaps.map((g) => ({
              sourceQuestion: g.sourceQuestion,
              relatedConcept: g.relatedConcept,
            })),
          },
        }),
      });
      const data = await res.json();
      if (!data.success || !data.problem) {
        throw new Error(data.error || 'Generation error');
      }
      onUpdateStudyMastery((prev) => ({
        ...prev,
        customPracticeProblems: [
          data.problem as CustomPracticeProblem,
          ...(prev?.customPracticeProblems || []),
        ],
      }));
    } catch (err: any) {
      setProblemGenError(
        err?.message ||
          (isFr
            ? 'Impossible de générer un nouveau problème pour le moment.'
            : 'Failed to generate a new problem.')
      );
    } finally {
      setIsGeneratingProblem(false);
    }
  };

  const handleGenerateRemedialExercise = async (gap: PracticeGapItem) => {
    if (!onUpdateStudyMastery) return;
    setLoadingGapId(gap.id);
    try {
      const res = await fetch('/api/fix-gap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language,
          sheetContext: sheet,
          missedQuestion: gap.sourceQuestion,
          expectedAnswer: gap.expectedAnswer,
          studentAttempt: gap.studentAttempt,
        }),
      });
      const data = await res.json();
      if (data.success && data.remedialExercise) {
        onUpdateStudyMastery((prev) => ({
          ...prev,
          gaps: (prev?.gaps || []).map((g) =>
            g.id === gap.id ? { ...g, remedialExercise: data.remedialExercise } : g
          ),
        }));
        return;
      }
      throw new Error('Fallback to local');
    } catch {
      // Deterministic local remediation fallback using the course rule
      onUpdateStudyMastery((prev) => ({
        ...prev,
        gaps: (prev?.gaps || []).map((g) =>
          g.id === gap.id
            ? {
                ...g,
                remedialExercise: {
                  question: isFr
                    ? `Application ciblée pour combler ta lacune : ré-explique avec tes mots et applique étape par étape la notion « ${gap.relatedConcept.slice(0, 120)} » sans regarder le corrigé.`
                    : `Targeted gap-fix drill: explain in your own words and solve step-by-step using "${gap.relatedConcept.slice(0, 120)}".`,
                  hint: isFr
                    ? `Vérifie d'abord le mécanisme exact : ${sheet.mecanisme.slice(0, 130)}`
                    : `Check the exact mechanism first: ${sheet.mecanisme.slice(0, 130)}`,
                  keyRule: gap.relatedConcept,
                  solution: gap.expectedAnswer,
                },
              }
            : g
        ),
      }));
    } finally {
      setLoadingGapId(null);
    }
  };

  const handleUpdateRemedialAttempt = (gapId: string, text: string) => {
    if (!onUpdateStudyMastery) return;
    onUpdateStudyMastery((prev) => ({
      ...prev,
      gaps: (prev?.gaps || []).map((g) =>
        g.id === gapId && g.remedialExercise
          ? { ...g, remedialExercise: { ...g.remedialExercise, studentAttempt: text } }
          : g
      ),
    }));
  };

  const handleToggleGapFixed = (gapId: string, fixed: boolean) => {
    if (!onUpdateStudyMastery) return;
    onUpdateStudyMastery((prev) => ({
      ...prev,
      gaps: (prev?.gaps || []).map((g) =>
        g.id === gapId
          ? { ...g, status: fixed ? 'fixed' : 'open', fixedAt: fixed ? Date.now() : undefined }
          : g
      ),
    }));
  };

  const correctCount = Object.values(grades).filter((g) => g === true).length;
  const gradedCount = Object.values(grades).filter((g) => g !== null && g !== undefined).length;
  const totalProblems = practiceProblems.length || 1;
  const scoreOutOf20 = Math.round((correctCount / totalProblems) * 20);

  const getScoreAppreciation = () => {
    if (scoreOutOf20 >= 16) return isFr ? 'Excellent ! Maîtrise parfaite du cours.' : 'Outstanding! Course concepts mastered.';
    if (scoreOutOf20 >= 12) return isFr ? 'Bien ! Corrige les dernières lacunes ci-dessous.' : 'Good! Fix the remaining gaps below.';
    if (scoreOutOf20 >= 10) return isFr ? 'Moyen. Utilise les exercices de remédiation ciblés.' : 'Fair. Use the targeted gap-fix drills below.';
    return isFr ? 'Lacunes détectées : lance les exercices de correction ci-dessous !' : 'Gaps detected: use the gap-fix drills below!';
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-8">
      {/* Back button & Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E7E5DC] dark:border-[#2D2D29] pb-4">
        <div>
          <button
            type="button"
            onClick={onBackToSheet}
            className="text-xs font-semibold text-[#66665F] hover:text-[#1E1E1C] dark:text-[#A3A29B] dark:hover:text-white flex items-center gap-1.5 transition-colors mb-1 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{isFr ? 'Retour à la fiche complète' : 'Back to study sheet'}</span>
          </button>
          <h1 className="font-serif text-2xl font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
            {isFr ? 'Problèmes Pratiques & Diagnostic des Lacunes' : 'Practice Problems & Gap Remediation'}
          </h1>
          <p className="text-xs text-[#78776F] dark:text-[#A3A29B]">
            {sheet.title} · {sheet.subjectName}
          </p>
        </div>

        {/* Exam Timer Cockpit */}
        <div className="liquid-glass-card p-3.5 rounded-2xl flex items-center gap-4 self-start sm:self-auto">
          <div className="flex items-center gap-2">
            <Timer className={`w-5 h-5 ${isTimerRunning ? 'text-amber-600 animate-pulse' : 'text-[#78776F]'}`} />
            <div>
              <span
                className={`font-mono text-xl font-bold tracking-tight ${
                  secondsRemaining <= 60 && isTimerRunning ? 'text-rose-600' : 'text-[#1E1E1C] dark:text-white'
                }`}
              >
                {formatTime(secondsRemaining)}
              </span>
              <span className="text-[10px] text-[#8C8B82] block">
                {isTimerRunning ? (isFr ? 'Chrono en cours' : 'Timer running') : isFr ? 'En pause' : 'Paused'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {isTimerRunning ? (
              <button
                type="button"
                onClick={() => setIsTimerRunning(false)}
                className="p-2 rounded-lg bg-[#EFECE4] dark:bg-[#383833] text-xs font-semibold hover:bg-[#E5E1D7] transition-colors cursor-pointer"
                title={isFr ? 'Pause' : 'Pause'}
              >
                <Pause className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsTimerRunning(true)}
                className="p-2 rounded-lg bg-[#2F5D50] text-white text-xs font-semibold hover:bg-[#254B40] transition-colors cursor-pointer"
                title={isFr ? 'Démarrer' : 'Start'}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
              </button>
            )}

            <button
              type="button"
              onClick={() => handleResetTimer()}
              className="p-2 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] text-xs hover:bg-[#F5F3EC] transition-colors cursor-pointer"
              title={isFr ? 'Réinitialiser' : 'Reset'}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-1 text-[11px] font-mono border-l border-[#E7E5DC] dark:border-[#2D2D29] pl-3">
            {[5, 10, 15].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleResetTimer(m)}
                className={`px-1.5 py-0.5 rounded cursor-pointer ${
                  selectedDurationMinutes === m && !isTimerRunning
                    ? 'bg-[#2F5D50] text-white font-bold'
                    : 'text-[#78776F] hover:text-[#1E1E1C]'
                }`}
              >
                {m}m
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Timer Expired Banner */}
      {timerExpired && (
        <div className="p-4 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span className="font-semibold">
              {isFr
                ? 'Temps imparti écoulé ! Compare tes réponses et identifie tes lacunes.'
                : 'Time is up! Check solutions and flag any knowledge gaps.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleResetTimer(10)}
            className="px-2.5 py-1 rounded bg-rose-700 text-white font-semibold hover:bg-rose-800 transition-colors cursor-pointer"
          >
            {isFr ? 'Recommencer' : 'Restart'}
          </button>
        </div>
      )}

      {/* Live Score & Gap Summary Box */}
      <div className="liquid-glass-dynamic p-5 rounded-[26px] space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
              style={{ backgroundColor: theme.accentColor }}
            >
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xs font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                {isFr ? 'Auto-évaluation IA & détection des lacunes :' : 'AI grading & automatic gap detection:'}
              </h2>
              <p className="text-xs text-[#78776F] dark:text-[#A3A29B]">
                {gradedCount === 0
                  ? isFr
                    ? 'Fais corriger tes réponses par l’IA ou clique « 0 pt » si tu bloques.'
                    : 'Have AI grade your answer or mark missed items to launch gap-fix drills.'
                  : getScoreAppreciation()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 self-end sm:self-auto">
            <div className="text-right">
              <span className="font-mono text-2xl font-bold text-[#1E1E1C] dark:text-white tabular-nums">
                {scoreOutOf20}/20
              </span>
              <span className="text-[11px] font-mono text-[#8C8B82] block tabular-nums">
                {correctCount} / {totalProblems} {isFr ? 'validées' : 'correct'} · {openGaps.length}{' '}
                {isFr ? 'lacune(s)' : 'gap(s)'}
              </span>
            </div>
          </div>
        </div>

        {onUpdateStudyMastery && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E7E5DC] dark:border-[#2D2D29]">
            <span className="text-[11px] text-[#66665F] dark:text-[#A3A29B]">
              {isFr
                ? `Adapté à « ${sheet.subjectName} »${openGaps.length > 0 ? ' · Cible en priorité tes lacunes ouvertes' : ''}`
                : `Tailored to "${sheet.subjectName}"`}
            </span>
            <button
              type="button"
              onClick={handleGenerateSubjectProblem}
              disabled={isGeneratingProblem}
              className="px-3.5 py-2 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 cursor-pointer shadow-xs"
            >
              {isGeneratingProblem ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FACC15]" />
              ) : (
                <Plus className="w-3.5 h-3.5 text-[#FACC15]" />
              )}
              <span>
                {isFr
                  ? 'Générer un nouveau problème matière (IA)'
                  : 'Generate Subject Practice Problem (AI)'}
              </span>
            </button>
          </div>
        )}

        {problemGenError && (
          <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-200">
            {problemGenError}
          </div>
        )}
      </div>

      {/* IDENTIFIED GAPS & FIX-THE-GAP REMEDIATION PANEL */}
      {(openGaps.length > 0 || fixedGaps.length > 0) && (
        <section className="p-5 rounded-[26px] liquid-glass-card border-amber-400/50 dark:border-amber-500/35 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-amber-700 dark:text-amber-300" />
              <h2 className="font-serif text-lg font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                {isFr ? 'Diagnostic & Correction des Lacunes' : 'Identified Gaps & Fix-It Drills'}
              </h2>
            </div>
            <div className="flex items-center gap-2 text-xs font-mono">
              <span className="px-2 py-0.5 rounded-md bg-rose-100/80 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 font-bold">
                {openGaps.length} {isFr ? 'à corriger' : 'open'}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 font-bold">
                {fixedGaps.length} {isFr ? 'corrigée(s)' : 'fixed'}
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {gaps.map((gap) => (
              <div
                key={gap.id}
                className={`p-4 rounded-2xl liquid-glass-surface space-y-3 ${
                  gap.status === 'fixed'
                    ? 'border-emerald-400/45 dark:border-emerald-700/50 opacity-85'
                    : 'border-amber-400/45 dark:border-amber-600/45'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1 flex-1 min-w-0">
                    <span
                      className={`inline-block text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded ${
                        gap.status === 'fixed'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                      }`}
                    >
                      {gap.status === 'fixed'
                        ? isFr
                          ? 'Lacune corrigée ✓'
                          : 'Gap Fixed ✓'
                        : isFr
                        ? 'Lacune identifiée'
                        : 'Gap Identified'}
                    </span>
                    <p className="text-xs font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                      {gap.sourceQuestion}
                    </p>
                    <p className="text-[11px] text-[#55554F] dark:text-[#A3A29B]">
                      <strong>{isFr ? 'Notion liée du cours : ' : 'Linked rule: '}</strong>
                      {gap.relatedConcept}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {gap.status === 'open' && onLaunchLive && (
                      <button
                        type="button"
                        onClick={() =>
                          onLaunchLive({
                            area: 'practice_gap',
                            gapId: gap.id,
                            label: isFr ? 'Débloquer cette lacune' : 'Fix Gap Live',
                            promptSeed: `Lacune ouverte : ${gap.sourceQuestion}\nRègle liée : ${gap.relatedConcept}\nRéponse attendue : ${gap.expectedAnswer}${gap.studentAttempt ? `\nTentative élève : ${gap.studentAttempt}` : ''}`,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#166534]/10 dark:bg-[#86EFAC]/15 border border-[#166534]/35 text-[#166534] dark:text-[#86EFAC] hover:bg-[#166534]/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>{isFr ? 'Débloquer en Live' : 'Fix on Live'}</span>
                      </button>
                    )}

                    {gap.status === 'open' && (
                      <button
                        type="button"
                        onClick={() => handleGenerateRemedialExercise(gap)}
                        disabled={loadingGapId === gap.id}
                        className="px-3 py-1.5 rounded-lg bg-[#166534] hover:bg-[#14532D] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                      >
                        {loadingGapId === gap.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5 text-[#FACC15]" />
                        )}
                        <span>
                          {gap.remedialExercise
                            ? isFr
                              ? 'Nouvel exercice'
                              : 'New drill'
                            : isFr
                            ? 'Corriger avec un exercice'
                            : 'Generate fix drill'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleToggleGapFixed(gap.id, gap.status !== 'fixed')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer flex items-center gap-1 ${
                        gap.status === 'fixed'
                          ? 'border-[#D5D3CA] text-[#55554F] dark:text-[#D5D3CA]'
                          : 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {gap.status === 'fixed'
                          ? isFr
                            ? 'Rouvrir'
                            : 'Reopen'
                          : isFr
                          ? 'Marquer corrigée'
                          : 'Mark fixed'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Remedial Drill Workspace */}
                {gap.remedialExercise && gap.status === 'open' && (
                  <div className="p-3.5 rounded-2xl liquid-glass-surface space-y-2.5 text-xs">
                    <p className="font-bold text-[#166534] dark:text-[#86EFAC]">
                      {isFr ? 'Exercice ciblé de remédiation :' : 'Targeted remedial exercise:'}
                    </p>
                    <p className="text-[#1E1E1C] dark:text-[#ECEBE6] leading-relaxed font-medium">
                      {gap.remedialExercise.question}
                    </p>

                    <textarea
                      rows={2}
                      value={gap.remedialExercise.studentAttempt || ''}
                      onChange={(e) => handleUpdateRemedialAttempt(gap.id, e.target.value)}
                      placeholder={
                        isFr
                          ? 'Essaie de résoudre cet exercice ciblé ici...'
                          : 'Solve this targeted drill here...'
                      }
                      className="w-full p-2.5 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] bg-white dark:bg-[#22221F] text-xs text-[#1E1E1C] dark:text-[#ECEBE6] focus:outline-none focus:ring-1 focus:ring-[#166534]"
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedRemedialHint((p) => ({ ...p, [gap.id]: !p[gap.id] }))
                        }
                        className="px-2.5 py-1 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] bg-white dark:bg-[#22221F] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Lightbulb className="w-3 h-3 text-amber-500" />
                        <span>{isFr ? 'Indice' : 'Hint'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setRevealedRemedialSol((p) => ({ ...p, [gap.id]: !p[gap.id] }))
                        }
                        className="px-2.5 py-1 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] bg-white dark:bg-[#22221F] text-[11px] font-semibold cursor-pointer"
                      >
                        {revealedRemedialSol[gap.id]
                          ? isFr
                            ? 'Masquer la correction'
                            : 'Hide solution'
                          : isFr
                          ? 'Voir la correction & règle'
                          : 'View solution & rule'}
                      </button>
                    </div>

                    {revealedRemedialHint[gap.id] && (
                      <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 text-amber-900 dark:text-amber-200">
                        <strong>{isFr ? 'Indice : ' : 'Hint: '}</strong>
                        {gap.remedialExercise.hint}
                      </div>
                    )}

                    {revealedRemedialSol[gap.id] && (
                      <div className="p-3 rounded-lg bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-1">
                        <p className="font-bold text-emerald-900 dark:text-emerald-200">
                          {isFr ? 'Règle clé : ' : 'Key rule: '}
                          {gap.remedialExercise.keyRule}
                        </p>
                        <p className="text-[#1E1E1C] dark:text-[#ECEBE6] whitespace-pre-line">
                          {gap.remedialExercise.solution}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Practice Problems List */}
      <div className="space-y-6">
        {practiceProblems.map((problem, idx) => {
          const isRevealed = revealedSolutions[problem.key] || false;
          const currentGrade = grades[problem.key];

          return (
            <div
              key={problem.key}
              className="liquid-glass-card rounded-[26px] p-6 space-y-4"
            >
              {/* Question Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span
                    className="w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold text-white shrink-0 mt-0.5"
                    style={{ backgroundColor: theme.accentColor }}
                  >
                    {idx + 1}
                  </span>
                  <div className="space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-[#78776F] dark:text-[#A3A29B]">
                      {problem.sourceLabel}
                    </span>
                    <p className="text-sm font-semibold text-[#1E1E1C] dark:text-[#ECEBE6] leading-snug">
                      {problem.q}
                    </p>
                  </div>
                </div>
              </div>

              {/* Student Scratchpad / Answer input */}
              <div>
                <label className="text-[11px] font-mono text-[#8C8B82] block mb-1">
                  {isFr ? 'Ton brouillon / argumentation (optionnel) :' : 'Your scratchpad answer (optional):'}
                </label>
                <textarea
                  rows={2}
                  value={studentAnswers[problem.key] || ''}
                  onChange={(e) =>
                    setStudentAnswers({ ...studentAnswers, [problem.key]: e.target.value })
                  }
                  placeholder={
                    isFr
                      ? 'Rédige ton raisonnement avant de regarder le corrigé...'
                      : 'Write your reasoning before viewing solution...'
                  }
                  className="w-full p-2.5 rounded-xl liquid-glass-surface text-xs text-[#1E1E1C] dark:text-[#ECEBE6] placeholder:text-[#9E9D95] focus:outline-none focus:ring-1 focus:ring-[#2F5D50]"
                />
              </div>

              {/* Reveal Solution, AI Grade, Live Coach & Self-Grading */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleEvaluatePracticeAnswer(problem)}
                    disabled={
                      evaluatingProblemKey === problem.key ||
                      !studentAnswers[problem.key]?.trim()
                    }
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#166534] hover:bg-[#14532D] disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    {evaluatingProblemKey === problem.key ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FACC15]" />
                    ) : (
                      <Send className="w-3.5 h-3.5 text-[#FACC15]" />
                    )}
                    <span>{isFr ? 'Évaluer ma réponse (IA)' : 'Grade with AI'}</span>
                  </button>

                  {onLaunchLive && (
                    <button
                      type="button"
                      onClick={() =>
                        onLaunchLive({
                          area: 'practice_gap',
                          label: isFr ? `Problème #${idx + 1}` : `Problem #${idx + 1}`,
                          promptSeed: `Problème #${idx + 1} (${problem.sourceLabel}) :\n${problem.q}\nTentative de l'élève : ${studentAnswers[problem.key]?.trim() || '(pas encore rédigée)'}\nCorrigé type : ${problem.a}`,
                        })
                      }
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#166534]/10 dark:bg-[#86EFAC]/15 border border-[#166534]/30 text-[#166534] dark:text-[#86EFAC] hover:bg-[#166534]/20 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Radio className="w-3.5 h-3.5" />
                      <span>{isFr ? 'Débloquer avec Gemini Live' : 'Coach via Gemini Live'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleSolution(problem.key)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl liquid-glass-btn text-xs font-semibold cursor-pointer"
                  >
                    {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>
                      {isRevealed
                        ? isFr
                          ? 'Masquer le corrigé'
                          : 'Hide solution'
                        : isFr
                        ? 'Voir corrigé type'
                        : 'Model solution'}
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[#8C8B82] hidden sm:inline">
                    {isFr ? 'Diagnostic :' : 'Check:'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setProblemGrade(problem, false)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      currentGrade === false
                        ? 'bg-rose-100 dark:bg-rose-950 border-rose-300 text-rose-800 dark:text-rose-200'
                        : 'border-[#D5D3CA] text-[#78776F] hover:bg-[#F5F3EC]'
                    }`}
                  >
                    0 pt {isFr ? '(Lacune à corriger)' : '(Gap to fix)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setProblemGrade(problem, true)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      currentGrade === true
                        ? 'bg-emerald-100 dark:bg-emerald-950 border-emerald-300 text-emerald-800 dark:text-emerald-200'
                        : 'border-[#D5D3CA] text-[#78776F] hover:bg-[#F5F3EC]'
                    }`}
                  >
                    +1 pt {isFr ? '(Maîtrisé)' : '(Mastered)'}
                  </button>
                </div>
              </div>

              {/* AI Grading Feedback Box */}
              {problemAiFeedback[problem.key] && (
                <div
                  className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                    problemAiFeedback[problem.key].isCorrect
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/25 text-emerald-950 dark:text-emerald-100'
                      : 'border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/25 text-amber-950 dark:text-amber-100'
                  }`}
                >
                  <span className="font-bold block">
                    {problemAiFeedback[problem.key].isCorrect
                      ? isFr
                        ? 'Correction IA · Réponse validée ✓'
                        : 'AI Grade · Validated ✓'
                      : isFr
                      ? 'Correction IA · Lacune détectée et ajoutée au plan de remédiation'
                      : 'AI Grade · Gap detected and logged'}
                  </span>
                  <p className="leading-relaxed whitespace-pre-line">
                    {problemAiFeedback[problem.key].feedback}
                  </p>
                </div>
              )}

              {/* Solution Box */}
              {isRevealed && (
                <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 text-xs text-[#2A2A26] dark:text-[#E2E1DA] space-y-1 animate-fadeIn">
                  <span className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>{isFr ? 'Raisonnement et barème officiel :' : 'Expected solution & criteria:'}</span>
                  </span>
                  <p className="leading-relaxed whitespace-pre-line pt-1">{problem.a}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

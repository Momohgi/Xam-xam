export interface ExamTrap {
  piege: string;
  pourquoi: string;
}

export interface PracticalCaseStep {
  numero: number;
  titre: string;
  formule_ou_principe: string;
  d_ou_vient_chaque_chiffre: string;
  calcul_detaille: string;
  resultat: string;
  interpretation_du_prof: string;
}

export interface PracticalCase {
  enonce: string;
  etapes: PracticalCaseStep[];
  correction?: string;
}

export interface QuizQuestion {
  q: string;
  a: string;
}

export interface Flashcard {
  front: string;
  back: string;
}

export interface AddFlashcardResult {
  added: boolean;
  duplicate?: boolean;
  limitReached?: boolean;
  total: number;
}

export interface TutorConversationEntry {
  id: string;
  role: 'user' | 'model';
  source: 'chat' | 'live';
  text: string;
  timestamp: number;
}

export interface CourseDefinition {
  terme: string;
  definition: string;
  remarque_prof?: string;
}

export type PresentationLayout =
  | 'title'
  | 'agenda'
  | 'concepts'
  | 'mechanism'
  | 'comparison'
  | 'case_study'
  | 'takeaway';

export type PresentationStyle = 'presenter' | 'detailed';
export type PresentationThemeId = 'teranga' | 'chalkboard' | 'editorial';

export interface PresentationSlideCard {
  heading: string;
  body: string;
  tag?: string;
}

export interface PresentationSlide {
  slideNumber: number;
  layout: PresentationLayout;
  kicker: string;
  title: string;
  subtitle?: string;
  bullets: string[];
  cards?: PresentationSlideCard[];
  leftColumn?: {
    heading: string;
    points: string[];
  };
  rightColumn?: {
    heading: string;
    points: string[];
  };
  formulaOrHighlight?: string;
  speakerNotes: string;
}

export interface PresentationDeck {
  deckTitle: string;
  subtitle: string;
  style: PresentationStyle;
  themeId: PresentationThemeId;
  generatedAt: number;
  slides: PresentationSlide[];
}

export interface SpacedRepetitionState {
  startedAt: number;
  completedDays: number[]; // subset of [1, 3, 7, 14, 30]
  reviewedTimestamps: Record<number, number>;
  flashcardMastery?: Record<string, 'mastered' | 'review'>;
}

export interface SQ3RAiQuestionItem {
  id: string;
  sq3rPhase: 'survey' | 'question' | 'read' | 'recite' | 'review';
  question: string;
  targetConcept: string;
  hint: string;
  studentAnswer?: string;
  aiFeedback?: string;
  answered?: boolean;
}

export interface SQ3RProgressState {
  surveyDone: boolean;
  questionDone: boolean;
  readDone: boolean;
  reciteDone: boolean;
  reviewDone: boolean;
  customQuestions: string[];
  aiQuestions?: SQ3RAiQuestionItem[];
  reciteNotes: string;
  reciteMatchScore?: number;
}

export type BloomHigherLevel = 'apply' | 'analyze' | 'evaluate' | 'create';

export interface BloomChallengeItem {
  level: BloomHigherLevel;
  prompt: string;
  hint: string;
  modelGuide: string;
  userAnswer?: string;
  aiFeedback?: string;
  completed?: boolean;
}

export interface BloomProgressState {
  challenges: BloomChallengeItem[];
  lastAiGeneratedAt?: number;
}

export interface RemedialExercise {
  question: string;
  hint: string;
  solution: string;
  keyRule: string;
  studentAttempt?: string;
  aiFeedback?: string;
}

export interface PracticeGapItem {
  id: string;
  sourceQuestion: string;
  expectedAnswer: string;
  studentAttempt?: string;
  relatedConcept: string;
  status: 'open' | 'fixed';
  detectedAt: number;
  fixedAt?: number;
  remedialExercise?: RemedialExercise;
}

export interface CustomPracticeProblem {
  id: string;
  sourceLabel: string;
  q: string;
  a: string;
  createdAt: number;
}

export interface AdaptiveFormulaVariable {
  key: string;
  label: string;
  unit: string;
  defaultValue: number;
  min: number;
  max: number;
  step: number;
}

export interface AdaptiveFormulaLab {
  title: string;
  formulaDisplay: string;
  expression: string; // e.g. "charges_fixes / (taux_mscv / 100)"
  outputLabel: string;
  outputUnit: string;
  variables: AdaptiveFormulaVariable[];
  whatIfQuestion: string;
  interpretationRule: string;
}

export interface AdaptiveJournalLine {
  side: 'debit' | 'credit';
  accountLabel: string;
  amount: number;
  explanation: string;
}

export interface AdaptiveJournalLab {
  title: string;
  scenario: string;
  expectedLines: AdaptiveJournalLine[];
  keyRule: string;
}

export interface AdaptiveDialecticStep {
  label: string;
  guidePlaceholder: string;
  modelAnswer: string;
}

export interface AdaptiveDialecticLab {
  mode: 'syllogism' | 'dialectic' | 'strategy_matrix' | 'contraction';
  title: string;
  casePrompt: string;
  targetWordCount?: number;
  steps: AdaptiveDialecticStep[];
  userInputs?: Record<number, string>;
  aiEvaluation?: string;
}

export interface AdaptiveLanguageLab {
  title: string;
  targetLanguageLabel: string;
  trapsToWatch: Array<{ trap: string; correction: string; example: string }>;
  translationDrills: Array<{
    promptSentence: string;
    direction: string;
    modelTranslation: string;
    userAttempt?: string;
    aiFeedback?: string;
  }>;
  liveRoleplayScenario: string;
}

export interface AdaptiveConceptLab {
  title: string;
  pairs: Array<{
    conceptA: string;
    conceptB: string;
    keyDifference: string;
    courseExample: string;
  }>;
  causalityPrompt: string;
  causalitySteps: string[];
}

export interface AdaptiveCourseToolkit {
  detectedSpecialty: string;
  archetype:
    | 'quant_formula'
    | 'accounting_ledger'
    | 'legal_syllogism'
    | 'humanities_dialectic'
    | 'language_arena'
    | 'concept_lab';
  studyCoachPersona: string;
  examSuccessFormula: string;
  sq3rSurveyChecklist: string[];
  sq3rCustomQuestions: string[];
  spacedFocusPlan: Array<{
    day: number;
    focusTitle: string;
    task: string;
  }>;
  formulaLab?: AdaptiveFormulaLab;
  journalLab?: AdaptiveJournalLab;
  dialecticLab?: AdaptiveDialecticLab;
  languageLab?: AdaptiveLanguageLab;
  conceptLab?: AdaptiveConceptLab;
  generatedAt: number;
}

export type LiveStudyFocusArea =
  | 'sheet'
  | 'sq3r_survey'
  | 'sq3r_recite'
  | 'bloom'
  | 'spaced_repetition'
  | 'flashcards'
  | 'practice_gap'
  | 'adaptive_lab';

export interface LiveStudyFocusContext {
  area: LiveStudyFocusArea;
  label: string;
  promptSeed?: string;
  bloomLevel?: BloomHigherLevel;
  gapId?: string;
  spacedDay?: number;
}

export interface StudyMasteryState {
  spacedRepetition?: SpacedRepetitionState;
  sq3r?: SQ3RProgressState;
  bloom?: BloomProgressState;
  gaps?: PracticeGapItem[];
  customPracticeProblems?: CustomPracticeProblem[];
  adaptiveToolkit?: AdaptiveCourseToolkit;
}

export interface StudySheet {
  id: string;
  createdAt: number;
  subjectId: number;
  subjectName: string;
  chapterId?: string;
  chapterNumber?: number;
  chapterTitle?: string;
  pageRange?: string;
  detected_chapter?: {
    has_chapter: boolean;
    chapter_number?: number;
    chapter_title?: string;
  };
  cours_detaille?: string;
  definitions_cahier?: CourseDefinition[];
  ocr_transcript?: string;
  ocr_line_overrides?: Record<number, OcrLineRedMode>;
  ocr_red_phrases?: Record<number, string[]>;
  ai_course_explanation?: string;
  tutor_conversation?: TutorConversationEntry[];
  title: string;
  summary_audio: string;
  tension: string;
  noyau: string;
  mecanisme: string;
  finalite: string;
  limites: string;
  specifique: {
    label: string;
    items: string[];
  };
  pieges_cours: ExamTrap[];
  pieges_hors_cours: ExamTrap[];
  cas_pratique: PracticalCase;
  questions: QuizQuestion[];
  flashcards: Flashcard[];
  manque: string[];
  savedImages?: Array<{ data: string; mimeType: string }>;
  presentation_deck?: PresentationDeck;
  study_mastery?: StudyMasteryState;
  updatedAt?: number;
  fusedCount?: number;
}

export interface ChapterGroup {
  id: string;
  subjectId: number;
  subjectName: string;
  chapterNumber: number;
  title: string;
  createdAt: number;
  updatedAt: number;
  sheets: StudySheet[];
  allImages?: Array<{ data: string; mimeType: string; sheetTitle: string }>;
}

export interface SubjectTheme {
  id: number;
  nameFr: string;
  nameEn: string;
  group: string;
  badgeBg: string;
  badgeText: string;
  accentColor: string;
  accentBg: string;
  borderColor: string;
  lightCardBg: string;
  icon: string;
}

export type OcrLineRedMode = 'auto' | 'normal' | 'marker_before_colon' | 'full_line';

export type ActiveTab = 'sheet' | 'presentation' | 'study' | 'flashcards' | 'quiz' | 'chapters';

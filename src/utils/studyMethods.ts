import {
  BloomChallengeItem,
  BloomProgressState,
  PracticeGapItem,
  SQ3RProgressState,
  SpacedRepetitionState,
  StudyMasteryState,
  StudySheet,
} from '../types/sheet';
import {
  ExtractedOcrNotation,
  StructuredCoursePart,
  extractOcrStructureAndNotations,
} from './courseSectionFormatter';

export const SPACED_REPETITION_DAYS = [1, 3, 7, 14, 30] as const;

export type MilestoneStatus = 'completed' | 'due_today' | 'overdue' | 'upcoming';

export interface SpacedRepetitionMilestone {
  day: number;
  dueDate: Date;
  dateLabel: string;
  status: MilestoneStatus;
  completedAt?: number;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function startOfDayTimestamp(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function getDefaultSpacedRepetition(sheet: StudySheet): SpacedRepetitionState {
  const existing = sheet.study_mastery?.spacedRepetition;
  return {
    startedAt: existing?.startedAt || sheet.createdAt || Date.now(),
    completedDays: existing?.completedDays ? [...existing.completedDays] : [],
    reviewedTimestamps: existing?.reviewedTimestamps ? { ...existing.reviewedTimestamps } : {},
    flashcardMastery: existing?.flashcardMastery ? { ...existing.flashcardMastery } : {},
  };
}

export function getSpacedRepetitionMilestones(
  sheet: StudySheet,
  language: 'fr' | 'en',
  now: number = Date.now()
): SpacedRepetitionMilestone[] {
  const srs = getDefaultSpacedRepetition(sheet);
  const startDay = startOfDayTimestamp(srs.startedAt);
  const todayStart = startOfDayTimestamp(now);

  return SPACED_REPETITION_DAYS.map((day) => {
    const dueTs = startDay + day * MS_PER_DAY;
    const dueDate = new Date(dueTs);
    const isCompleted = srs.completedDays.includes(day);

    let status: MilestoneStatus = 'upcoming';
    if (isCompleted) {
      status = 'completed';
    } else if (dueTs < todayStart) {
      status = 'overdue';
    } else if (dueTs === todayStart) {
      status = 'due_today';
    }

    const dateLabel = dueDate.toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-US', {
      day: 'numeric',
      month: 'short',
    });

    return {
      day,
      dueDate,
      dateLabel,
      status,
      completedAt: srs.reviewedTimestamps[day],
    };
  });
}

export function getNextDueSpacedMilestone(
  sheet: StudySheet,
  language: 'fr' | 'en',
  now: number = Date.now()
): SpacedRepetitionMilestone | null {
  const milestones = getSpacedRepetitionMilestones(sheet, language, now);
  return milestones.find((m) => m.status !== 'completed') || null;
}

export function getDefaultSQ3R(sheet: StudySheet): SQ3RProgressState {
  const existing = sheet.study_mastery?.sq3r;
  return {
    surveyDone: Boolean(existing?.surveyDone),
    questionDone: Boolean(existing?.questionDone),
    readDone: Boolean(existing?.readDone),
    reciteDone: Boolean(existing?.reciteDone),
    reviewDone: Boolean(existing?.reviewDone),
    customQuestions: existing?.customQuestions ? [...existing.customQuestions] : [],
    aiQuestions: existing?.aiQuestions ? existing.aiQuestions.map((q) => ({ ...q })) : undefined,
    reciteNotes: existing?.reciteNotes || '',
    reciteMatchScore: existing?.reciteMatchScore,
  };
}

export interface SurveyOutlineData {
  headings: string[];
  outlineParts: StructuredCoursePart[];
  annotationParts: StructuredCoursePart[];
  ocrNotations: ExtractedOcrNotation[];
  keyTerms: string[];
  guidingQuestions: string[];
  hasVerbatimOcr: boolean;
}

const SURVEY_OUTLINE_KINDS = new Set([
  'section',
  'intro',
  'roman',
  'upper_alpha',
  'arabic',
  'lower_alpha',
  'mixed_sub',
]);

const SURVEY_ANNOTATION_KINDS = new Set([
  'application',
  'example',
  'remark',
  'reminder',
  'dash_item',
  'custom_red',
]);

export function extractSurveyOutline(
  sheet: StudySheet,
  language: 'fr' | 'en' = 'fr'
): SurveyOutlineData {
  const isFr = language === 'fr';
  const hasVerbatimOcr = Boolean(sheet.ocr_transcript && sheet.ocr_transcript.trim().length > 0);
  const rawCourse = hasVerbatimOcr
    ? sheet.ocr_transcript!.trim()
    : sheet.cours_detaille || '';

  const { parts, notations } = extractOcrStructureAndNotations(
    rawCourse,
    hasVerbatimOcr ? sheet.ocr_line_overrides : undefined
  );

  const outlineParts = parts.filter((p) => SURVEY_OUTLINE_KINDS.has(p.kind));
  const annotationParts = parts.filter((p) => SURVEY_ANNOTATION_KINDS.has(p.kind));

  const headings = outlineParts
    .map((p) => (p.redSegment ? `${p.redSegment}${p.restSegment || ''}`.trim() : p.raw))
    .slice(0, 24);

  const mergedTerms: string[] = [];
  notations.forEach((n) => {
    const clean = n.term.trim();
    if (clean.length >= 2 && clean.length <= 65) mergedTerms.push(clean);
  });
  (sheet.definitions_cahier || []).forEach((d) => {
    if (d.terme?.trim()) mergedTerms.push(d.terme.trim());
  });

  const seenTermNorm = new Set<string>();
  const keyTerms: string[] = [];
  for (const term of mergedTerms) {
    const key = term.toLowerCase();
    if (!seenTermNorm.has(key)) {
      seenTermNorm.add(key);
      keyTerms.push(term);
    }
    if (keyTerms.length >= 24) break;
  }

  const guidingQuestions: string[] = [];
  if (sheet.tension) {
    guidingQuestions.push(
      isFr
        ? `Hé, savais-tu que ce chapitre tourne autour d'une question centrale : « ${sheet.tension} » ? À ton avis, comment le cours y répond-il ?`
        : `Hey, did you know this chapter revolves around a central tension: "${sheet.tension}"? In your opinion, how does the lesson resolve it?`
    );
  }
  outlineParts.slice(0, 6).forEach((p, idx) => {
    const label = p.title ? `${p.marker} ${p.title}`.trim() : p.redSegment || p.raw;
    const frTemplates = [
      `Hé, savais-tu que « ${label} » contient une idée pivot du chapitre ? À ton avis, comment s'articule-t-elle avec le reste du cours ?`,
      `Regarde de près « ${label} » dans ton cahier : d'après toi, pourquoi le professeur y consacre-t-il une partie entière et qu'est-ce qui changerait sans elle ?`,
      `Petite curiosité SQ3R sur « ${label} » : si un camarade te demandait de lui résumer ce passage en une image simple, comment lui expliquerais-tu ?`,
      `Pause réflexion sur « ${label} » : quel mécanisme ou quelle règle exacte dois-tu repérer ici avant de passer à la suite ?`,
      `Imagine qu'une question d'examen porte directement sur « ${label} » : quel piège ou nuance faudrait-il éviter selon toi ?`,
      `Avant de relire « ${label} », que penses-tu déjà savoir sur ce point et que veux-tu vérifier mot pour mot ?`,
    ];
    const enTemplates = [
      `Hey, did you know that "${label}" holds one of the core turning points of this lesson? In your opinion, how does it connect to the rest of the chapter?`,
      `Take a closer look at "${label}" in your notes: why do you think your teacher dedicated a full section to it, and what would break without it?`,
      `Quick SQ3R curiosity check on "${label}": if a classmate asked you to explain this part in plain words, how would you start?`,
      `Pause on "${label}" for a second: what exact mechanism, rule, or distinction should you hunt for while reading this part?`,
      `Suppose an exam question targeted "${label}" tomorrow — what nuance or classic trap would you watch out for?`,
      `Before peeking at "${label}" again, what do you already predict it says, and what do you want to verify verbatim?`,
    ];
    const pool = isFr ? frTemplates : enTemplates;
    guidingQuestions.push(pool[idx % pool.length]);
  });
  annotationParts
    .filter((p) => p.kind === 'application' || p.kind === 'example' || p.kind === 'remark')
    .slice(0, 3)
    .forEach((p, idx) => {
      const loc = p.parentContext ? ` (${p.parentContext})` : '';
      const label = p.redSegment || p.marker;
      if (isFr) {
        guidingQuestions.push(
          idx % 2 === 0
            ? `Imagine que tu tombes sur « ${label} »${loc} en plein devoir : selon toi, quelle est la première étape pour ne pas te tromper ?`
            : `Pourquoi le professeur a-t-il pris soin de noter « ${label} »${loc} ? À ton avis, qu'est-ce que cela éclaire dans le cours ?`
        );
      } else {
        guidingQuestions.push(
          idx % 2 === 0
            ? `Imagine "${label}"${loc} showed up right in the middle of your exam — in your opinion, what's the very first move to get it right?`
            : `Why do you think the teacher specifically noted "${label}"${loc}? What hidden pitfall or insight does it reveal?`
        );
      }
    });
  (sheet.questions || []).slice(0, 3).forEach((q) => {
    if (q?.q) guidingQuestions.push(q.q);
  });

  return {
    headings,
    outlineParts,
    annotationParts,
    ocrNotations: notations.slice(0, 24),
    keyTerms,
    guidingQuestions: Array.from(new Set(guidingQuestions)).slice(0, 10),
    hasVerbatimOcr,
  };
}

export function evaluateReciteRecall(
  reciteText: string,
  sheet: StudySheet
): {
  scorePercent: number;
  matchedTerms: string[];
  missedTerms: string[];
} {
  const normalizedInput = reciteText
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const candidateTerms: string[] = [];
  if (sheet.ocr_transcript?.trim()) {
    const { notations, parts } = extractOcrStructureAndNotations(
      sheet.ocr_transcript.trim(),
      sheet.ocr_line_overrides
    );
    notations.forEach((n) => {
      if (n.term?.trim() && n.term.trim().length <= 50) {
        candidateTerms.push(n.term.trim());
      }
    });
    parts
      .filter((p) => SURVEY_OUTLINE_KINDS.has(p.kind) && p.title)
      .slice(0, 6)
      .forEach((p) => {
        if (p.title.trim().length <= 50) candidateTerms.push(p.title.trim());
      });
  }
  (sheet.definitions_cahier || []).forEach((d) => {
    if (d.terme?.trim()) candidateTerms.push(d.terme.trim());
  });
  (sheet.specifique?.items || []).forEach((item) => {
    const head = item.split(':')[0]?.trim();
    if (head && head.length >= 3 && head.length <= 45) {
      candidateTerms.push(head);
    }
  });

  const uniqueTerms = Array.from(new Set(candidateTerms)).slice(0, 14);
  if (uniqueTerms.length === 0) {
    const words = normalizedInput.split(/\s+/).filter((w) => w.length >= 4);
    const score = Math.min(100, words.length * 8);
    return { scorePercent: score, matchedTerms: [], missedTerms: [] };
  }

  const matchedTerms: string[] = [];
  const missedTerms: string[] = [];

  for (const term of uniqueTerms) {
    const normTerm = term
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    const tokens = normTerm.split(/[\s'’/-]+/).filter((t) => t.length >= 3);
    const isHit =
      normalizedInput.includes(normTerm) ||
      (tokens.length > 0 && tokens.filter((t) => normalizedInput.includes(t)).length >= Math.ceil(tokens.length * 0.6));

    if (isHit) {
      matchedTerms.push(term);
    } else {
      missedTerms.push(term);
    }
  }

  const scorePercent = Math.round((matchedTerms.length / uniqueTerms.length) * 100);
  return { scorePercent, matchedTerms, missedTerms };
}

export function buildDefaultBloomChallenges(
  sheet: StudySheet,
  language: 'fr' | 'en'
): BloomChallengeItem[] {
  const isFr = language === 'fr';
  const firstDef = sheet.definitions_cahier?.[0];
  const firstTrap = sheet.pieges_cours?.[0];
  const casePrompt = sheet.cas_pratique?.enonce;
  const firstStep = sheet.cas_pratique?.etapes?.[0];

  return [
    {
      level: 'apply',
      prompt: isFr
        ? casePrompt
          ? `Hé, savais-tu que ce mécanisme (${sheet.mecanisme.slice(0, 95)}...) permet de résoudre ce cas concret : « ${casePrompt} » ? À ton avis, comment l'appliquerais-tu étape par étape pour arriver au bon résultat ?`
          : `Imagine qu'on te demande d'utiliser « ${firstDef?.terme || sheet.title} » dans une situation réelle dès maintenant : comment t'y prendrais-tu concrètement avec un exemple tiré de ton cours ?`
        : casePrompt
        ? `Hey, did you know this exact mechanism (${sheet.mecanisme.slice(0, 95)}...) unlocks this real case: "${casePrompt}"? In your opinion, how would you apply it step by step?`
        : `Suppose you had to put "${firstDef?.terme || sheet.title}" into action on a real problem right now — how would you apply it with a concrete example from your notes?`,
      hint: isFr
        ? firstStep?.formule_ou_principe || `Appuie-toi sur : ${sheet.mecanisme}`
        : firstStep?.formule_ou_principe || `Rely on: ${sheet.mecanisme}`,
      modelGuide: isFr
        ? firstStep?.calcul_detaille
          ? `${firstStep.formule_ou_principe} → ${firstStep.calcul_detaille} (Résultat : ${firstStep.resultat})`
          : sheet.mecanisme
        : firstStep?.calcul_detaille || sheet.mecanisme,
    },
    {
      level: 'analyze',
      prompt: isFr
        ? `Attends une seconde — regarde bien le fonctionnement de « ${sheet.title} » : d'après toi, qu'est-ce qui se dérègle dans l'enchaînement des causes et des effets si une condition change ou si quelqu'un tombe dans le piège « ${firstTrap?.piege || sheet.limites} » ?`
        : `Wait a second — look closely at how "${sheet.title}" works: in your opinion, what breaks in the cause-and-effect chain if a key assumption shifts or someone falls into "${firstTrap?.piege || sheet.limites}"?`,
      hint: isFr
        ? `Relie le noyau (${sheet.noyau.slice(0, 100)}...) aux mécanismes et aux pièges du cours.`
        : `Connect the core idea (${sheet.noyau.slice(0, 100)}...) to mechanisms and exam traps.`,
      modelGuide: isFr
        ? `${firstTrap?.pourquoi || sheet.limites} — Mécanisme impacté : ${sheet.mecanisme}`
        : `${firstTrap?.pourquoi || sheet.limites} — Impacted mechanism: ${sheet.mecanisme}`,
    },
    {
      level: 'evaluate',
      prompt: isFr
        ? `Jouons l'avocat du diable sur « ${sheet.title} » ! Ton cours précise : « ${sheet.limites.slice(0, 125)}... ». Selon toi, dans quelle situation cette approche reste-t-elle fiable, et quand faut-il absolument la critiquer ou la nuancer ?`
        : `Let's play devil's advocate on "${sheet.title}"! Your notes point out: "${sheet.limites.slice(0, 125)}...". In your opinion, when is this framework rock-solid, and when would you challenge its validity on an exam?`,
      hint: isFr
        ? `Compare finalité (${sheet.finalite.slice(0, 90)}...) vs limites (${sheet.limites.slice(0, 90)}...).`
        : `Weigh purpose (${sheet.finalite.slice(0, 90)}...) against limits (${sheet.limites.slice(0, 90)}...).`,
      modelGuide: isFr
        ? `Finalité : ${sheet.finalite} | Limites critiques : ${sheet.limites}`
        : `Purpose: ${sheet.finalite} | Critical limits: ${sheet.limites}`,
    },
    {
      level: 'create',
      prompt: isFr
        ? `À toi de prendre la place du professeur ! En combinant au moins deux notions de « ${sheet.title} », quel mini-sujet d'examen original inventerais-tu (avec un piège subtil comme « ${firstTrap?.piege || 'une confusion fréquente'} ») — et comment le corrigerais-tu en 3 lignes ?`
        : `Your turn to step into the teacher's shoes! Combining at least two ideas from "${sheet.title}", how would you design an original mini exam problem (with a clever trap like "${firstTrap?.piege || 'a classic mix-up'}") and write its 3-line answer key?`,
      hint: isFr
        ? `Utilise les termes clés : ${(sheet.definitions_cahier || []).slice(0, 3).map((d) => d.terme).join(', ') || sheet.specifique?.items?.slice(0, 2).join(', ') || sheet.title}.`
        : `Combine key terms: ${(sheet.definitions_cahier || []).slice(0, 3).map((d) => d.terme).join(', ') || sheet.title}.`,
      modelGuide: isFr
        ? `Un bon sujet créé par l'élève pose une donnée réaliste, intègre un piège classique (${firstTrap?.piege || 'confusion de formule'}) et justifie la réponse étape par étape.`
        : `A strong student-created problem sets realistic data, embeds a classic trap (${firstTrap?.piege || 'formula mix-up'}), and proves the solution step by step.`,
    },
  ];
}

export function getDefaultBloom(sheet: StudySheet, language: 'fr' | 'en'): BloomProgressState {
  const existing = sheet.study_mastery?.bloom;
  if (existing?.challenges && existing.challenges.length > 0) {
    return existing;
  }
  return {
    challenges: buildDefaultBloomChallenges(sheet, language),
  };
}

export function matchRelatedCourseConcept(
  questionText: string,
  answerText: string,
  sheet: StudySheet,
  language: 'fr' | 'en'
): string {
  const combined = `${questionText} ${answerText}`.toLowerCase();

  for (const def of sheet.definitions_cahier || []) {
    if (def.terme && combined.includes(def.terme.toLowerCase())) {
      return `${def.terme} : ${def.definition}`;
    }
  }

  for (const trap of sheet.pieges_cours || []) {
    const words = trap.piege.toLowerCase().split(/\s+/).filter((w) => w.length >= 4);
    if (words.some((w) => combined.includes(w))) {
      return `${language === 'fr' ? 'Piège du cours' : 'Course trap'} — ${trap.piege} (${trap.pourquoi})`;
    }
  }

  return sheet.noyau || sheet.mecanisme || sheet.title;
}

export function getPracticeGaps(sheet: StudySheet): PracticeGapItem[] {
  return sheet.study_mastery?.gaps || [];
}

export function mergeStudyMastery(
  existing?: StudyMasteryState,
  incoming?: StudyMasteryState
): StudyMasteryState | undefined {
  if (!existing && !incoming) return undefined;
  if (!existing) return incoming;
  if (!incoming) return existing;

  const existingDays = existing.spacedRepetition?.completedDays || [];
  const incomingDays = incoming.spacedRepetition?.completedDays || [];
  const mergedDays = Array.from(new Set([...existingDays, ...incomingDays])).sort((a, b) => a - b);

  const mergedGapsMap = new Map<string, PracticeGapItem>();
  [...(existing.gaps || []), ...(incoming.gaps || [])].forEach((g) => {
    mergedGapsMap.set(g.sourceQuestion.toLowerCase().trim(), g);
  });

  return {
    spacedRepetition: {
      startedAt: Math.min(
        existing.spacedRepetition?.startedAt || Date.now(),
        incoming.spacedRepetition?.startedAt || Date.now()
      ),
      completedDays: mergedDays,
      reviewedTimestamps: {
        ...(existing.spacedRepetition?.reviewedTimestamps || {}),
        ...(incoming.spacedRepetition?.reviewedTimestamps || {}),
      },
      flashcardMastery: {
        ...(existing.spacedRepetition?.flashcardMastery || {}),
        ...(incoming.spacedRepetition?.flashcardMastery || {}),
      },
    },
    sq3r: existing.sq3r || incoming.sq3r,
    bloom: existing.bloom || incoming.bloom,
    gaps: Array.from(mergedGapsMap.values()),
    customPracticeProblems: [
      ...(existing.customPracticeProblems || []),
      ...(incoming.customPracticeProblems || []),
    ],
    adaptiveToolkit: incoming.adaptiveToolkit || existing.adaptiveToolkit,
  };
}

export function buildLiveStudyMasteryPayload(sheet: StudySheet, language: 'fr' | 'en') {
  const sq3r = getDefaultSQ3R(sheet);
  const bloom = getDefaultBloom(sheet, language);
  const milestones = getSpacedRepetitionMilestones(sheet, language);
  const gaps = getPracticeGaps(sheet);
  const flashcardMastery = sheet.study_mastery?.spacedRepetition?.flashcardMastery || {};
  const reviewCards = (sheet.flashcards || [])
    .filter((c) => flashcardMastery[c.front] !== 'mastered')
    .slice(0, 12)
    .map((c) => ({ front: c.front, back: c.back }));

  return {
    sq3r: {
      surveyDone: sq3r.surveyDone,
      questionDone: sq3r.questionDone,
      readDone: sq3r.readDone,
      reciteDone: sq3r.reciteDone,
      reviewDone: sq3r.reviewDone,
      reciteMatchScore: sq3r.reciteMatchScore,
      customQuestions: sq3r.customQuestions,
    },
    bloom: bloom.challenges.map((c) => ({
      level: c.level,
      prompt: c.prompt,
      completed: Boolean(c.completed),
      userAnswer: c.userAnswer ? c.userAnswer.slice(0, 300) : undefined,
    })),
    spacedRepetition: {
      completedDays: milestones.filter((m) => m.status === 'completed').map((m) => m.day),
      dueOrOverdueDays: milestones
        .filter((m) => m.status === 'due_today' || m.status === 'overdue')
        .map((m) => ({ day: m.day, status: m.status, dateLabel: m.dateLabel })),
      cardsToReview: reviewCards,
    },
    openGaps: gaps
      .filter((g) => g.status === 'open')
      .map((g) => ({
        id: g.id,
        sourceQuestion: g.sourceQuestion,
        expectedAnswer: g.expectedAnswer,
        relatedConcept: g.relatedConcept,
        studentAttempt: g.studentAttempt,
      })),
    detectedSpecialty: sheet.study_mastery?.adaptiveToolkit?.detectedSpecialty,
    examSuccessFormula: sheet.study_mastery?.adaptiveToolkit?.examSuccessFormula,
  };
}


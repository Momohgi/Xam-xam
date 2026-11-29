import { StudySheet, ChapterGroup } from '../types/sheet';
import { mergeStudyMastery } from './studyMethods';

// Clean storage key dedicated purely to the user's actual course documents
const STORAGE_KEY = 'fiche_intelligente_user_sheets_clean';

// Purge all legacy auto-generated sample keys so no mock chapters linger
const LEGACY_KEYS = [
  'fiche_intelligente_saved_sheets',
  'fiche_intelligente_saved_sheets_v1',
  'fiche_intelligente_saved_sheets_v2',
  'fiche_intelligente_saved_sheets_v3',
  'fiche_intelligente_saved_sheets_v4',
  'fiche_intelligente_saved_sheets_v5'
];

export function getSavedSheets(): StudySheet[] {
  try {
    // Clean up any old mock data keys
    LEGACY_KEYS.forEach((key) => {
      try {
        localStorage.removeItem(key);
      } catch {
        // ignore
      }
    });

    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      // Exclude any auto-generated sample items if present
      return parsed.filter((s: StudySheet) => s && !s.id?.startsWith('sample-'));
    }
    return [];
  } catch (e) {
    console.error("Failed to read from localStorage:", e);
    return [];
  }
}

export function saveAllSheets(sheets: StudySheet[]): void {
  try {
    // Filter out sample items so they are never saved into user notebook
    const userOnly = sheets.filter((s) => !s.id?.startsWith('sample-'));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(userOnly));
  } catch (e) {
    console.error("Failed to save to localStorage:", e);
  }
}

export function saveSingleSheet(sheet: StudySheet): StudySheet[] {
  const existing = getSavedSheets();
  const index = existing.findIndex((s) => s.id === sheet.id);
  let updated: StudySheet[];
  if (index >= 0) {
    updated = [...existing];
    updated[index] = sheet;
  } else {
    updated = [sheet, ...existing];
  }
  saveAllSheets(updated);
  return updated;
}

export function deleteSavedSheet(id: string): StudySheet[] {
  const existing = getSavedSheets();
  const filtered = existing.filter((s) => s.id !== id);
  saveAllSheets(filtered);
  return filtered;
}

export function clearAllSheets(): StudySheet[] {
  try {
    localStorage.removeItem(STORAGE_KEY);
    LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));
  } catch (e) {
    console.error("Failed to clear localStorage:", e);
  }
  return [];
}

export function groupSheetsByChapter(sheets: StudySheet[]): ChapterGroup[] {
  const map = new Map<string, ChapterGroup>();

  for (const sheet of sheets) {
    const chapNum = sheet.chapterNumber || 1;
    const chapTitle = sheet.chapterTitle || `Chapitre ${chapNum} : ${sheet.title}`;
    const groupKey = `${sheet.subjectId}_${chapNum}_${chapTitle.toLowerCase().trim()}`;

    const sheetImgs = (sheet.savedImages || []).map((img) => ({
      data: img.data,
      mimeType: img.mimeType,
      sheetTitle: sheet.title,
    }));

    if (!map.has(groupKey)) {
      map.set(groupKey, {
        id: groupKey,
        subjectId: sheet.subjectId,
        subjectName: sheet.subjectName,
        chapterNumber: chapNum,
        title: chapTitle,
        createdAt: sheet.createdAt,
        updatedAt: sheet.updatedAt || sheet.createdAt,
        sheets: [sheet],
        allImages: sheetImgs,
      });
    } else {
      const group = map.get(groupKey)!;
      group.sheets.push(sheet);
      if (sheetImgs.length > 0) {
        group.allImages = [...(group.allImages || []), ...sheetImgs];
      }
      const sheetLastTime = sheet.updatedAt || sheet.createdAt;
      if (sheetLastTime > group.updatedAt) {
        group.updatedAt = sheetLastTime;
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getChaptersForSubject(subjectId: number): Array<{
  id: string;
  chapterNumber: number;
  title: string;
  count: number;
  primarySheetId: string;
}> {
  const sheets = getSavedSheets().filter((s) => s.subjectId === subjectId);
  const groups = groupSheetsByChapter(sheets);
  return groups.map((g) => ({
    id: g.id,
    chapterNumber: g.chapterNumber,
    title: g.title,
    count: g.sheets.length,
    primarySheetId: g.sheets[0]?.id || '',
  }));
}

/**
 * Searches for an existing corresponding fiche for the same subject and chapter,
 * or matching a specific sheet ID.
 */
export function findMatchingSheet(
  subjectId: number,
  chapterTitle?: string,
  chapterNumber?: number,
  targetSheetId?: string
): StudySheet | null {
  const allSheets = getSavedSheets();

  // 1. Direct ID match
  if (targetSheetId) {
    const foundById = allSheets.find((s) => s.id === targetSheetId);
    if (foundById) return foundById;
  }

  // 2. Exact subject + chapterTitle match
  if (chapterTitle && chapterTitle.trim()) {
    const cleanTargetTitle = chapterTitle.toLowerCase().trim();
    const foundByTitle = allSheets.find(
      (s) =>
        s.subjectId === subjectId &&
        s.chapterTitle &&
        s.chapterTitle.toLowerCase().trim() === cleanTargetTitle
    );
    if (foundByTitle) return foundByTitle;
  }

  // 3. Subject + chapterNumber match
  if (chapterNumber && chapterNumber > 0) {
    const foundByNum = allSheets.find(
      (s) => s.subjectId === subjectId && s.chapterNumber === chapterNumber
    );
    if (foundByNum) return foundByNum;
  }

  return null;
}

/**
 * Fuses an incoming study sheet into an existing corresponding fiche.
 * Combines photos, unabridged notes, mechanisms, case steps, traps, questions, and flashcards.
 */
export function fuseStudySheets(existing: StudySheet, incoming: StudySheet): StudySheet {
  // 1. Combine Photos without duplicates
  const existingImages = existing.savedImages || [];
  const incomingImages = incoming.savedImages || [];
  const seenBase64 = new Set(existingImages.map((img) => img.data));
  const newUniqueImages = incomingImages.filter((img) => !seenBase64.has(img.data));
  const mergedImages = [...existingImages, ...newUniqueImages];

  // 2. Merge Verbatim OCR Transcript & Cours Détaillé seamlessly as one continuous lesson
  const mergedOcrTranscript = [
    existing.ocr_transcript?.trim(),
    incoming.ocr_transcript?.trim(),
  ]
    .filter(Boolean)
    .join('\n\n');

  const partsCours: string[] = [];
  if (existing.cours_detaille?.trim()) {
    partsCours.push(existing.cours_detaille.trim());
  }
  if (incoming.cours_detaille?.trim() && incoming.cours_detaille.trim() !== existing.cours_detaille?.trim()) {
    partsCours.push(incoming.cours_detaille.trim());
  }
  const mergedCours = partsCours.join('\n\n');

  // 3. Merge Tension & Noyau
  const mergedTension =
    existing.tension && incoming.tension && existing.tension !== incoming.tension
      ? `${existing.tension}\n\n${incoming.tension}`
      : (existing.tension || incoming.tension || '');

  const mergedNoyau =
    existing.noyau && incoming.noyau && existing.noyau !== incoming.noyau
      ? `${existing.noyau}\n\n${incoming.noyau}`
      : (existing.noyau || incoming.noyau || '');

  const mergedDefinitions = [...(existing.definitions_cahier || [])];
  for (const def of incoming.definitions_cahier || []) {
    if (
      def?.terme &&
      def?.definition &&
      !mergedDefinitions.some(
        (ed) => ed.terme.toLowerCase().trim() === def.terme.toLowerCase().trim()
      )
    ) {
      mergedDefinitions.push(def);
    }
  }

  // 4. Merge Mécanisme, Finalité, Limites
  const mergedMecanisme =
    existing.mecanisme && incoming.mecanisme && existing.mecanisme !== incoming.mecanisme
      ? `${existing.mecanisme}\n\n${incoming.mecanisme}`
      : (existing.mecanisme || incoming.mecanisme || '');

  const mergedFinalite =
    existing.finalite && incoming.finalite && existing.finalite !== incoming.finalite
      ? `${existing.finalite}\n\n${incoming.finalite}`
      : (existing.finalite || incoming.finalite || '');

  const mergedLimites =
    existing.limites && incoming.limites && existing.limites !== incoming.limites
      ? `${existing.limites}\n\n${incoming.limites}`
      : (existing.limites || incoming.limites || '');

  // 5. Merge Subject Specific Items
  const mergedItems = Array.from(
    new Set([
      ...(existing.specifique?.items || []),
      ...(incoming.specifique?.items || []),
    ])
  );

  // 6. Merge Exam Traps (Course traps & Off-course traps)
  const mergedCourseTraps = [...(existing.pieges_cours || [])];
  for (const t of incoming.pieges_cours || []) {
    if (!mergedCourseTraps.some((et) => et.piege.toLowerCase().trim() === t.piege.toLowerCase().trim())) {
      mergedCourseTraps.push(t);
    }
  }

  const mergedOffCourseTraps = [...(existing.pieges_hors_cours || [])];
  for (const t of incoming.pieges_hors_cours || []) {
    if (!mergedOffCourseTraps.some((et) => et.piege.toLowerCase().trim() === t.piege.toLowerCase().trim())) {
      mergedOffCourseTraps.push(t);
    }
  }

  // 7. Merge Case Study (Steps and Statement)
  const existingSteps = existing.cas_pratique?.etapes || [];
  const incomingSteps = incoming.cas_pratique?.etapes || [];
  const stepOffset = existingSteps.length;
  const renumberedIncomingSteps = incomingSteps.map((st, i) => ({
    ...st,
    numero: stepOffset + i + 1,
    titre: st.titre ? st.titre : `Étape ${stepOffset + i + 1}`,
  }));
  const mergedEtapes = [...existingSteps, ...renumberedIncomingSteps];

  const mergedEnonce =
    existing.cas_pratique?.enonce &&
    incoming.cas_pratique?.enonce &&
    existing.cas_pratique.enonce !== incoming.cas_pratique.enonce
      ? `${existing.cas_pratique.enonce}\n\n${incoming.cas_pratique.enonce}`
      : (existing.cas_pratique?.enonce || incoming.cas_pratique?.enonce || '');

  const mergedCorrection = [
    existing.cas_pratique?.correction?.trim(),
    incoming.cas_pratique?.correction?.trim(),
  ]
    .filter(Boolean)
    .join('\n\n');

  // 8. Merge Active Recall Questions
  const mergedQuestions = [...(existing.questions || [])];
  for (const q of incoming.questions || []) {
    if (!mergedQuestions.some((eq) => eq.q.toLowerCase().trim() === q.q.toLowerCase().trim())) {
      mergedQuestions.push(q);
    }
  }

  // 9. Merge Flashcards (up to 30 flashcards max)
  const mergedFlashcards = [...(existing.flashcards || [])];
  for (const f of incoming.flashcards || []) {
    if (mergedFlashcards.length >= 30) break;
    if (!mergedFlashcards.some((ef) => ef.front.toLowerCase().trim() === f.front.toLowerCase().trim())) {
      mergedFlashcards.push(f);
    }
  }

  // 10. Merge Missing Points
  const mergedManque = Array.from(
    new Set([...(existing.manque || []), ...(incoming.manque || [])])
  );

  // 11. Refine Title (keep single clean lesson title without repeating "Fiche de synthèse")
  const cleanTitle = (t: string) =>
    t.replace(/^fiche\s+de\s+synth[èe]se\s*[:\-–—]?\s*/i, '').trim() || t.trim();
  const baseTitle = cleanTitle(existing.title);
  const nextTitle = cleanTitle(incoming.title || '');
  let mergedTitle = baseTitle;
  if (
    nextTitle &&
    !baseTitle.toLowerCase().includes(nextTitle.toLowerCase()) &&
    nextTitle.length > 5
  ) {
    mergedTitle = `${baseTitle} · ${nextTitle}`;
  }

  const mergedSummaryAudio = [
    existing.summary_audio?.trim(),
    incoming.summary_audio?.trim(),
  ]
    .filter(Boolean)
    .join(' ');

  const mergedAiExplanation = [
    existing.ai_course_explanation?.trim(),
    incoming.ai_course_explanation?.trim(),
  ]
    .filter(Boolean)
    .join('\n\n');

  const mergedConversation = [
    ...(existing.tutor_conversation || []),
    ...(incoming.tutor_conversation || []),
  ];

  return {
    ...existing,
    title: mergedTitle,
    chapterNumber: existing.chapterNumber || incoming.chapterNumber || 1,
    chapterTitle: existing.chapterTitle || incoming.chapterTitle,
    detected_chapter: { has_chapter: false },
    updatedAt: Date.now(),
    fusedCount: (existing.fusedCount || 1) + 1,
    pageRange: undefined,
    savedImages: mergedImages,
    ocr_transcript: mergedOcrTranscript || undefined,
    ocr_line_overrides: existing.ocr_line_overrides,
    ocr_red_phrases: existing.ocr_red_phrases,
    cours_detaille: mergedCours,
    ai_course_explanation: mergedAiExplanation || undefined,
    tutor_conversation: mergedConversation.length > 0 ? mergedConversation : undefined,
    tension: mergedTension,
    noyau: mergedNoyau,
    definitions_cahier: mergedDefinitions.length > 0 ? mergedDefinitions : undefined,
    mecanisme: mergedMecanisme,
    finalite: mergedFinalite,
    limites: mergedLimites,
    specifique: {
      label: existing.specifique?.label || incoming.specifique?.label || 'Points clés',
      items: mergedItems,
    },
    pieges_cours: mergedCourseTraps,
    pieges_hors_cours: mergedOffCourseTraps,
    cas_pratique: {
      enonce: mergedEnonce,
      etapes: mergedEtapes,
      correction: mergedCorrection,
    },
    questions: mergedQuestions,
    flashcards: mergedFlashcards,
    manque: mergedManque,
    summary_audio: mergedSummaryAudio,
    presentation_deck: existing.presentation_deck || incoming.presentation_deck,
    study_mastery: mergeStudyMastery(existing.study_mastery, incoming.study_mastery),
  };
}

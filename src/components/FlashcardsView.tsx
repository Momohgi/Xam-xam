import React, { useEffect, useMemo, useState } from 'react';
import {
  StudySheet,
  Flashcard,
  StudyMasteryState,
  LiveStudyFocusContext,
  AddFlashcardResult,
} from '../types/sheet';
import { getSubjectTheme } from '../data/subjectThemes';
import {
  getDefaultSpacedRepetition,
  getSpacedRepetitionMilestones,
} from '../utils/studyMethods';
import {
  RotateCw,
  CheckCircle,
  RefreshCcw,
  Shuffle,
  ChevronLeft,
  ChevronRight,
  PlusCircle,
  Trash2,
  X,
  Calendar,
  Radio,
} from 'lucide-react';

interface FlashcardsViewProps {
  sheet: StudySheet;
  language: 'fr' | 'en';
  onBackToSheet: () => void;
  onAddFlashcard?: (card: Flashcard) => AddFlashcardResult;
  onRemoveFlashcard?: (index: number) => void;
  onUpdateStudyMastery?: (updater: (prev: StudyMasteryState | undefined) => StudyMasteryState) => void;
  onLaunchLive?: (focus: LiveStudyFocusContext) => void;
}

export const FlashcardsView: React.FC<FlashcardsViewProps> = ({
  sheet,
  language,
  onBackToSheet,
  onAddFlashcard,
  onRemoveFlashcard,
  onUpdateStudyMastery,
  onLaunchLive,
}) => {
  const isFr = language === 'fr';
  const theme = getSubjectTheme(sheet.subjectId);

  const sourceCards: Flashcard[] = useMemo(() => {
    if (sheet.flashcards && sheet.flashcards.length > 0) {
      return sheet.flashcards;
    }
    return [
      { front: sheet.tension, back: sheet.noyau },
      { front: isFr ? 'Formule ou règle clé' : 'Key rule or formula', back: sheet.mecanisme },
      { front: isFr ? 'Objectif & finalité' : 'Purpose & rationale', back: sheet.finalite },
      { front: isFr ? "Limites d'application" : 'Model limits', back: sheet.limites },
    ];
  }, [sheet.flashcards, sheet.tension, sheet.noyau, sheet.mecanisme, sheet.finalite, sheet.limites, isFr]);

  const initialPersistedMastery = useMemo(() => {
    const saved = sheet.study_mastery?.spacedRepetition?.flashcardMastery || {};
    const mapped: Record<string, boolean> = {};
    Object.entries(saved).forEach(([k, v]) => {
      mapped[k] = v === 'mastered';
    });
    return mapped;
  }, [sheet.id, sheet.study_mastery?.spacedRepetition?.flashcardMastery]);

  const [cards, setCards] = useState<Flashcard[]>(sourceCards);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [masteredByFront, setMasteredByFront] = useState<Record<string, boolean>>(initialPersistedMastery);
  const [filterMode, setFilterMode] = useState<'all' | 'review'>('all');

  // Optional quick manual add modal/panel
  const [showAddForm, setShowAddForm] = useState(false);
  const [newFront, setNewFront] = useState('');
  const [newBack, setNewBack] = useState('');
  const [addFeedback, setAddFeedback] = useState<string | null>(null);

  const srsMilestones = useMemo(
    () => getSpacedRepetitionMilestones(sheet, language),
    [sheet, language]
  );

  // Sync deck whenever sheet or sheet.flashcards updates (e.g., added via OCR search popup)
  useEffect(() => {
    setCards(sourceCards);
    setCurrentIndex((prev) => (prev >= sourceCards.length ? Math.max(0, sourceCards.length - 1) : prev));
  }, [sheet.id, sourceCards]);

  useEffect(() => {
    setCurrentIndex(0);
    setIsFlipped(false);
    setMasteredByFront(initialPersistedMastery);
    setFilterMode('all');
  }, [sheet.id]);

  const displayedCards = useMemo(() => {
    if (filterMode === 'all') return cards;
    return cards.filter((c) => masteredByFront[c.front] !== true);
  }, [cards, filterMode, masteredByFront]);

  useEffect(() => {
    if (currentIndex >= displayedCards.length) {
      setCurrentIndex(Math.max(0, displayedCards.length - 1));
      setIsFlipped(false);
    }
  }, [displayedCards.length, currentIndex]);

  const totalCards = cards.length;
  const visibleCount = displayedCards.length;
  const currentCard = displayedCards[currentIndex];
  const masteredCount = cards.filter((c) => masteredByFront[c.front] === true).length;
  const reviewCount = totalCards - masteredCount;
  const progressPercent = totalCards > 0 ? Math.round((masteredCount / totalCards) * 100) : 0;

  const flipCard = () => {
    setIsFlipped((prev) => !prev);
  };

  const nextCard = () => {
    if (visibleCount === 0) return;
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev + 1) % visibleCount);
  };

  const prevCard = () => {
    if (visibleCount === 0) return;
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev - 1 + visibleCount) % visibleCount);
  };

  const persistCardStatus = (front: string, status: 'mastered' | 'review') => {
    if (!onUpdateStudyMastery) return;
    onUpdateStudyMastery((prev) => {
      const current = prev?.spacedRepetition || getDefaultSpacedRepetition(sheet);
      return {
        ...prev,
        spacedRepetition: {
          ...current,
          flashcardMastery: {
            ...(current.flashcardMastery || {}),
            [front]: status,
          },
        },
      };
    });
  };

  const toggleSpacedDay = (day: number) => {
    if (!onUpdateStudyMastery) return;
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
      return {
        ...prev,
        spacedRepetition: {
          ...current,
          completedDays: nextDays,
          reviewedTimestamps: nextTimestamps,
        },
      };
    });
  };

  const markMastered = () => {
    if (!currentCard) return;
    setMasteredByFront((prev) => ({ ...prev, [currentCard.front]: true }));
    persistCardStatus(currentCard.front, 'mastered');
    setIsFlipped(false);
    if (filterMode === 'all' && currentIndex < visibleCount - 1) {
      setCurrentIndex((prev) => prev + 1);
    }
  };

  const markReview = () => {
    if (!currentCard) return;
    setMasteredByFront((prev) => ({ ...prev, [currentCard.front]: false }));
    persistCardStatus(currentCard.front, 'review');
    setIsFlipped(false);
    if (currentIndex < visibleCount - 1) {
      setCurrentIndex((prev) => prev + 1);
    }
  };

  const shuffleCards = () => {
    setIsFlipped(false);
    const shuffled = [...cards].sort(() => Math.random() - 0.5);
    setCards(shuffled);
    setCurrentIndex(0);
  };

  const resetDeck = () => {
    setIsFlipped(false);
    setCards(sourceCards);
    setCurrentIndex(0);
    setMasteredByFront({});
    setFilterMode('all');
    if (onUpdateStudyMastery) {
      onUpdateStudyMastery((prev) => {
        const current = prev?.spacedRepetition || getDefaultSpacedRepetition(sheet);
        return {
          ...prev,
          spacedRepetition: {
            ...current,
            flashcardMastery: {},
          },
        };
      });
    }
  };

  const handleCreateCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddFlashcard) return;
    const front = newFront.trim();
    const back = newBack.trim();
    if (!front || !back) return;

    const res = onAddFlashcard({ front, back });
    if (res.added) {
      setNewFront('');
      setNewBack('');
      setShowAddForm(false);
      setAddFeedback(null);
    } else if (res.duplicate) {
      setAddFeedback(isFr ? 'Cette carte existe déjà.' : 'Card already exists.');
    } else if (res.limitReached) {
      setAddFeedback(isFr ? 'Maximum de 30 flashcards atteint.' : '30-card limit reached.');
    }
  };

  const handleDeleteCurrentCard = () => {
    if (!onRemoveFlashcard || !currentCard || !sheet.flashcards?.length) return;
    const realIdx = sheet.flashcards.findIndex(
      (c) => c.front === currentCard.front && c.back === currentCard.back
    );
    if (realIdx >= 0) {
      setIsFlipped(false);
      onRemoveFlashcard(realIdx);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToSheet}
          className="text-xs font-semibold text-[#66665F] dark:text-[#A3A29B] hover:text-[#1E1E1C] dark:hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>{isFr ? 'Retour à la fiche complète' : 'Back to study sheet'}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {onLaunchLive && (
            <button
              type="button"
              onClick={() => {
                const targetCards = cards.filter((c) => masteredByFront[c.front] !== true).slice(0, 10);
                const list = targetCards.length > 0 ? targetCards : cards.slice(0, 8);
                const dueDays = srsMilestones
                  .filter((m) => m.status === 'due_today' || m.status === 'overdue')
                  .map((m) => `J+${m.day}`);
                const promptSeed = [
                  dueDays.length > 0
                    ? `${isFr ? 'Échéances espacées dues' : 'Due spaced days'}: ${dueDays.join(', ')}`
                    : '',
                  `${isFr ? 'Cartes prioritaires à interroger à l’oral' : 'Priority cards to quiz orally'} (${list.length}) :`,
                  ...list.map((c, idx) => `${idx + 1}. Recto: "${c.front}" | Réponse attendue: "${c.back}"`),
                ]
                  .filter(Boolean)
                  .join('\n');

                onLaunchLive({
                  area: 'flashcards',
                  label: isFr
                    ? `Quiz vocal Flashcards (${list.length} cartes)`
                    : `Live Flashcards Quiz (${list.length} cards)`,
                  promptSeed,
                });
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-[#166534] hover:bg-[#14532D] text-white transition-colors cursor-pointer whitespace-nowrap shadow-xs"
            >
              <Radio className="w-3.5 h-3.5 text-[#FACC15]" />
              <span>
                {isFr
                  ? `Quiz vocal Gemini Live (${reviewCount > 0 ? `${reviewCount} à revoir` : `${totalCards}`})`
                  : `Live Voice Quiz (${reviewCount > 0 ? `${reviewCount} due` : totalCards})`}
              </span>
            </button>
          )}
          {onAddFlashcard && totalCards < 30 && (
            <button
              type="button"
              onClick={() => {
                setShowAddForm((prev) => !prev);
                setAddFeedback(null);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#166534]/10 dark:bg-[#86EFAC]/15 border border-[#166534]/30 text-[#166534] dark:text-[#86EFAC] hover:bg-[#166534]/20 transition-colors cursor-pointer whitespace-nowrap"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>{isFr ? 'Ajouter une carte' : 'Add card'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={shuffleCards}
            className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-xl liquid-glass-btn cursor-pointer whitespace-nowrap"
            title={isFr ? 'Mélanger le paquet' : 'Shuffle deck'}
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>{isFr ? 'Mélanger' : 'Shuffle'}</span>
          </button>
          <button
            type="button"
            onClick={resetDeck}
            className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-xl liquid-glass-btn cursor-pointer whitespace-nowrap"
            title={isFr ? 'Réinitialiser' : 'Reset deck'}
          >
            <RefreshCcw className="w-3.5 h-3.5" />
            <span>{isFr ? 'Réinitialiser' : 'Reset'}</span>
          </button>
        </div>
      </div>

      {/* Inline Add Flashcard Form */}
      {showAddForm && onAddFlashcard && (
        <form
          onSubmit={handleCreateCard}
          className="p-5 rounded-[26px] liquid-glass-card space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#166534] dark:text-[#86EFAC]">
              {isFr
                ? `Nouvelle flashcard (${totalCards} / 30)`
                : `New flashcard (${totalCards} / 30)`}
            </span>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="p-1 text-[#8C8B82] hover:text-[#1E1E1C] dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={newFront}
              onChange={(e) => setNewFront(e.target.value)}
              placeholder={isFr ? 'Recto : Terme, formule ou question...' : 'Front: Term or prompt...'}
              className="w-full px-3 py-2 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] bg-[#FAF9F5] dark:bg-[#1A1A18] text-xs text-[#1E1E1C] dark:text-[#ECEBE6] focus:outline-none focus:ring-1 focus:ring-[#166534]"
            />
            <input
              type="text"
              value={newBack}
              onChange={(e) => setNewBack(e.target.value)}
              placeholder={isFr ? 'Verso : Définition exacte ou réponse...' : 'Back: Exact definition or answer...'}
              className="w-full px-3 py-2 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] bg-[#FAF9F5] dark:bg-[#1A1A18] text-xs text-[#1E1E1C] dark:text-[#ECEBE6] focus:outline-none focus:ring-1 focus:ring-[#166534]"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-amber-700 dark:text-amber-300 font-medium">
              {addFeedback || ''}
            </span>
            <button
              type="submit"
              disabled={!newFront.trim() || !newBack.trim()}
              className="px-4 py-1.5 rounded-lg bg-[#166534] text-white text-xs font-semibold hover:bg-[#14532D] disabled:opacity-50 cursor-pointer"
            >
              {isFr ? 'Enregistrer' : 'Save card'}
            </button>
          </div>
        </form>
      )}

      {/* Spaced Repetition Schedule Bar: Day 1, 3, 7, 14, 30 */}
      <div className="p-4 rounded-[26px] liquid-glass-card space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-sky-900 dark:text-sky-200">
            <Calendar className="w-4 h-4 text-sky-700 dark:text-sky-400" />
            <span>
              {isFr
                ? 'Répétition Espacée · J+1, J+3, J+7, J+14, J+30'
                : 'Spaced Repetition · Day 1, 3, 7, 14, 30'}
            </span>
          </div>
          <span className="font-mono text-[11px] font-bold text-sky-800 dark:text-sky-300 tabular-nums">
            {srsMilestones.filter((m) => m.status === 'completed').length}/5{' '}
            {isFr ? 'paliers validés' : 'done'}
          </span>
        </div>

        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {srsMilestones.map((m) => (
            <button
              key={m.day}
              type="button"
              onClick={() => toggleSpacedDay(m.day)}
              title={
                isFr
                  ? `Cliquer pour valider/annuler la révision du Jour ${m.day} (${m.dateLabel})`
                  : `Toggle Day ${m.day} review (${m.dateLabel})`
              }
              className={`px-2 py-2 rounded-xl border text-center transition-all cursor-pointer backdrop-blur-sm ${
                m.status === 'completed'
                  ? 'bg-emerald-600/90 border-emerald-500 text-white shadow-xs'
                  : m.status === 'due_today'
                  ? 'bg-amber-400/25 border-amber-400/60 text-amber-950 dark:text-amber-200 font-bold'
                  : m.status === 'overdue'
                  ? 'bg-rose-400/20 border-rose-400/50 text-rose-900 dark:text-rose-200'
                  : 'liquid-glass-surface text-[#55554F] dark:text-[#C5C4BD] hover:border-sky-500'
              }`}
            >
              <span className="font-mono text-xs font-bold block">
                {isFr ? `J+${m.day}` : `D${m.day}`}
              </span>
              <span className="text-[10px] opacity-85 block truncate">{m.dateLabel}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Progress, Deck Limit & Mode Filter */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#78776F] dark:text-[#A3A29B]">
          <div className="flex items-center gap-3">
            <span className="tabular-nums font-semibold text-[#1E1E1C] dark:text-[#ECEBE6]">
              {visibleCount > 0
                ? isFr
                  ? `Carte ${currentIndex + 1} sur ${visibleCount}`
                  : `Card ${currentIndex + 1} of ${visibleCount}`
                : isFr
                ? '0 carte à revoir'
                : '0 cards to review'}
            </span>
            <span className="tabular-nums px-2 py-0.5 rounded-md bg-[#F2EFE8] dark:bg-[#22221F] border border-[#E7E5DC] dark:border-[#2D2D29] text-[11px]">
              {totalCards} / 30 max
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center p-0.5 rounded-lg bg-[#F2EFE8] dark:bg-[#22221F] border border-[#E7E5DC] dark:border-[#2D2D29] font-sans">
              <button
                type="button"
                onClick={() => {
                  setFilterMode('all');
                  setCurrentIndex(0);
                  setIsFlipped(false);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                  filterMode === 'all'
                    ? 'bg-white dark:bg-[#1A1A18] text-[#1E1E1C] dark:text-white shadow-xs'
                    : 'text-[#66665F] dark:text-[#A3A29B]'
                }`}
              >
                {isFr ? `Toutes (${totalCards})` : `All (${totalCards})`}
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilterMode('review');
                  setCurrentIndex(0);
                  setIsFlipped(false);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                  filterMode === 'review'
                    ? 'bg-white dark:bg-[#1A1A18] text-amber-800 dark:text-amber-300 shadow-xs'
                    : 'text-[#66665F] dark:text-[#A3A29B]'
                }`}
              >
                {isFr ? `À revoir (${reviewCount})` : `Review (${reviewCount})`}
              </button>
            </div>

            <span className="tabular-nums">
              {isFr
                ? `Maîtrisées : ${masteredCount}/${totalCards} (${progressPercent}%)`
                : `Mastered: ${masteredCount}/${totalCards} (${progressPercent}%)`}
            </span>
          </div>
        </div>

        {/* Minimal progress bar */}
        <div className="w-full h-1.5 bg-[#E7E5DC] dark:bg-[#2D2D29] rounded-full overflow-hidden">
          <div
            className="h-full transition-all duration-300 rounded-full"
            style={{
              width: `${progressPercent}%`,
              backgroundColor: theme.accentColor,
            }}
          />
        </div>
      </div>

      {/* Main Card or Empty Review State */}
      {!currentCard ? (
        <div className="w-full h-72 rounded-[28px] liquid-glass-dynamic p-8 flex flex-col items-center justify-center text-center gap-3">
          <CheckCircle className="w-10 h-10 text-emerald-600 dark:text-emerald-400" />
          <h3 className="font-serif text-xl font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
            {isFr ? 'Toutes les flashcards sont maîtrisées !' : 'All flashcards mastered!'}
          </h3>
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className="px-4 py-2 rounded-xl bg-[#166534] text-white text-xs font-semibold cursor-pointer"
          >
            {isFr ? 'Revoir tout le paquet' : 'Show all cards'}
          </button>
        </div>
      ) : (
        <>
          {/* Interactive 3D Flashcard */}
          <div
            onClick={flipCard}
            className={`w-full min-h-[20rem] sm:min-h-[22rem] rounded-[28px] p-7 sm:p-10 flex flex-col justify-between transition-all duration-300 cursor-pointer relative overflow-hidden select-none group ${
              isFlipped ? 'liquid-glass-dynamic' : 'liquid-glass-card'
            }`}
          >
            {/* Top card indicator */}
            <div className="flex items-center justify-between w-full gap-2">
              <span
                className="text-[11px] font-mono uppercase tracking-wider font-semibold"
                style={{ color: theme.accentColor }}
              >
                {isFlipped
                  ? isFr
                    ? 'VERSO · DÉFINITION / SOLUTION'
                    : 'BACK · DEFINITION / ANSWER'
                  : isFr
                  ? 'RECTO · NOTION / QUESTION'
                  : 'FRONT · CONCEPT / QUESTION'}
              </span>

              <div className="flex items-center gap-2">
                <span className="text-xs text-[#8C8B82] flex items-center gap-1 group-hover:text-[#1E1E1C] dark:group-hover:text-white transition-colors">
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>{isFr ? 'Cliquer pour retourner' : 'Click to flip'}</span>
                </span>
                {onRemoveFlashcard && totalCards > 1 && sheet.flashcards && sheet.flashcards.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteCurrentCard();
                    }}
                    className="p-1.5 rounded-lg text-[#8C8B82] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                    title={isFr ? 'Supprimer cette flashcard' : 'Delete flashcard'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Center Card Content */}
            <div className="my-auto text-center py-4 px-2">
              <p
                className={`font-serif leading-relaxed ${
                  isFlipped
                    ? 'text-base sm:text-lg font-medium text-[#2E2E2A] dark:text-[#E2E1DA]'
                    : 'text-xl sm:text-2xl font-bold text-[#1E1E1C] dark:text-white'
                }`}
              >
                {isFlipped ? currentCard.back : currentCard.front}
              </p>
            </div>

            {/* Bottom card state */}
            <div className="flex items-center justify-between text-xs text-[#8C8B82] pt-4 border-t border-[#F1EFEA] dark:border-[#2D2D29]">
              <span>{sheet.subjectName}</span>
              {masteredByFront[currentCard.front] === true ? (
                <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>{isFr ? 'Notée maîtrisée' : 'Marked mastered'}</span>
                </span>
              ) : masteredByFront[currentCard.front] === false ? (
                <span className="text-amber-700 dark:text-amber-300 font-semibold">
                  {isFr ? 'À revoir' : 'Needs review'}
                </span>
              ) : null}
            </div>
          </div>

          {/* Action Buttons: Prev, Review, Mastered, Next */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={prevCard}
              className="p-3 rounded-2xl liquid-glass-btn text-xs font-semibold text-[#55554F] dark:text-[#D5D3CA] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{isFr ? 'Précédente' : 'Previous'}</span>
            </button>

            <button
              type="button"
              onClick={markReview}
              className="p-3 rounded-2xl border border-amber-400/50 bg-amber-400/15 backdrop-blur-md text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-400/25 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>{isFr ? 'À revoir' : 'Needs review'}</span>
            </button>

            <button
              type="button"
              onClick={markMastered}
              className="p-3 rounded-2xl border border-emerald-400/50 bg-emerald-400/15 backdrop-blur-md text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-400/25 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <CheckCircle className="w-4 h-4" />
              <span>{isFr ? 'Maîtrisé' : 'Mastered'}</span>
            </button>

            <button
              type="button"
              onClick={nextCard}
              className="p-3 rounded-2xl liquid-glass-btn text-xs font-semibold text-[#55554F] dark:text-[#D5D3CA] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>{isFr ? 'Suivante' : 'Next'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </>
      )}

      {/* Compact Quick-Jumper Strip for Decks up to 30 Cards */}
      {visibleCount > 1 && (
        <div className="p-4 rounded-[26px] liquid-glass-card space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono text-[#78776F] dark:text-[#A3A29B]">
            <span>{isFr ? 'Accès rapide aux cartes' : 'Quick card jump'}</span>
            <span className="tabular-nums">{visibleCount} / 30</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {displayedCards.map((c, idx) => {
              const isCurrent = idx === currentIndex;
              const status = masteredByFront[c.front];
              return (
                <button
                  key={`${c.front}-${idx}`}
                  type="button"
                  onClick={() => {
                    setCurrentIndex(idx);
                    setIsFlipped(false);
                  }}
                  title={c.front}
                  className={`w-8 h-8 rounded-lg font-mono text-xs font-bold tabular-nums transition-all cursor-pointer border ${
                    isCurrent
                      ? 'bg-[#166534] text-white border-[#166534] ring-2 ring-[#166534]/25'
                      : status === true
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                      : status === false
                      ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                      : 'bg-[#FAF9F5] dark:bg-[#1A1A18] text-[#55554F] dark:text-[#C5C4BD] border-[#E7E5DC] dark:border-[#2D2D29] hover:border-[#166534]/50'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

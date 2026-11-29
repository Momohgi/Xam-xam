import React, { useEffect, useMemo, useState } from 'react';
import { StudySheet } from '../types/sheet';
import {
  Flame,
  RotateCcw,
  Shuffle,
  Sparkles,
  Timer,
  Trophy,
  X,
  CheckCircle2,
  Eye,
} from 'lucide-react';
import { LionHeadIcon } from './LionHeadIcon';

interface GaindeChallengeCardProps {
  sheet: StudySheet;
  language: 'fr' | 'en';
  accentColor: string;
  onClose?: () => void;
}

interface ChallengePair {
  id: string;
  term: string;
  answer: string;
  sourceLabel: string;
}

interface BestRecord {
  bestSeconds: number;
  xp: number;
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function truncateLabel(str: string, maxLen: number): string {
  const clean = str.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trim()}…`;
}

export const GaindeChallengeCard: React.FC<GaindeChallengeCardProps> = ({
  sheet,
  language,
  accentColor,
  onClose,
}) => {
  const isFr = language === 'fr';
  const [mode, setMode] = useState<'match' | 'roulette'>('match');

  const storageKey = `gainde_challenge_${sheet.id}`;
  const [record, setRecord] = useState<BestRecord>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          bestSeconds: Number(parsed.bestSeconds) || 0,
          xp: Number(parsed.xp) || 0,
        };
      }
    } catch {
      // ignore
    }
    return { bestSeconds: 0, xp: 0 };
  });

  const saveRecord = (next: BestRecord) => {
    setRecord(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  // Build real challenge pool from the active sheet
  const allPairs = useMemo<ChallengePair[]>(() => {
    const pool: ChallengePair[] = [];
    const seenTerms = new Set<string>();

    (sheet.definitions_cahier || []).forEach((d, idx) => {
      if (d?.terme?.trim() && d?.definition?.trim()) {
        const key = d.terme.toLowerCase().trim();
        if (!seenTerms.has(key)) {
          seenTerms.add(key);
          pool.push({
            id: `def-${idx}`,
            term: d.terme.trim(),
            answer: d.definition.trim(),
            sourceLabel: isFr ? 'Définition du cahier' : 'Notebook definition',
          });
        }
      }
    });

    (sheet.flashcards || []).forEach((f, idx) => {
      if (f?.front?.trim() && f?.back?.trim()) {
        const key = f.front.toLowerCase().trim();
        if (!seenTerms.has(key)) {
          seenTerms.add(key);
          pool.push({
            id: `fc-${idx}`,
            term: f.front.trim(),
            answer: f.back.trim(),
            sourceLabel: 'Flashcard',
          });
        }
      }
    });

    (sheet.questions || []).forEach((q, idx) => {
      if (q?.q?.trim() && q?.a?.trim()) {
        const key = q.q.toLowerCase().trim();
        if (!seenTerms.has(key)) {
          seenTerms.add(key);
          pool.push({
            id: `q-${idx}`,
            term: q.q.trim(),
            answer: q.a.trim(),
            sourceLabel: isFr ? 'Question du cours' : 'Course question',
          });
        }
      }
    });

    return pool;
  }, [sheet, isFr]);

  // --- MODE 1: MATCH RUSH STATE ---
  const [roundSeed, setRoundSeed] = useState(0);
  const roundPairs = useMemo(() => {
    return shuffleArray(allPairs).slice(0, Math.min(5, allPairs.length));
  }, [allPairs, roundSeed]);

  const shuffledTerms = useMemo(() => shuffleArray(roundPairs), [roundPairs]);
  const shuffledAnswers = useMemo(() => shuffleArray(roundPairs), [roundPairs]);

  const [selectedTermId, setSelectedTermId] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [wrongPair, setWrongPair] = useState<{ termId: string; ansId: string } | null>(null);
  const [streak, setStreak] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [elapsedTenths, setElapsedTenths] = useState(0);
  const [finishedSeconds, setFinishedSeconds] = useState<number | null>(null);

  useEffect(() => {
    if (startTime === null || finishedSeconds !== null) return;
    const timer = window.setInterval(() => {
      setElapsedTenths(Math.floor((Date.now() - startTime) / 100));
    }, 100);
    return () => window.clearInterval(timer);
  }, [startTime, finishedSeconds]);

  const resetMatchRound = () => {
    setRoundSeed((s) => s + 1);
    setSelectedTermId(null);
    setMatchedIds([]);
    setWrongPair(null);
    setStreak(0);
    setMistakes(0);
    setStartTime(null);
    setElapsedTenths(0);
    setFinishedSeconds(null);
  };

  const handleSelectTerm = (id: string) => {
    if (matchedIds.includes(id) || finishedSeconds !== null) return;
    if (startTime === null) setStartTime(Date.now());
    setSelectedTermId((prev) => (prev === id ? null : id));
  };

  const handleSelectAnswer = (ansId: string) => {
    if (!selectedTermId || matchedIds.includes(ansId) || finishedSeconds !== null) return;
    if (startTime === null) setStartTime(Date.now());

    if (selectedTermId === ansId) {
      const nextMatched = [...matchedIds, ansId];
      const nextStreak = streak + 1;
      setMatchedIds(nextMatched);
      setStreak(nextStreak);
      setSelectedTermId(null);

      if (nextMatched.length === roundPairs.length) {
        const finalSec = Number((((Date.now() - (startTime || Date.now())) / 1000)).toFixed(1));
        setFinishedSeconds(finalSec);
        const bonusXp = Math.max(15, 45 - mistakes * 8 + nextStreak * 5);
        const nextBest =
          record.bestSeconds === 0 ? finalSec : Math.min(record.bestSeconds, finalSec);
        saveRecord({ bestSeconds: nextBest, xp: record.xp + bonusXp });
      }
    } else {
      const currentTerm = selectedTermId;
      setStreak(0);
      setMistakes((m) => m + 1);
      setWrongPair({ termId: currentTerm, ansId });
      setSelectedTermId(null);
      setTimeout(() => {
        setWrongPair(null);
      }, 550);
    }
  };

  // --- MODE 2: ROULETTE DU CAHIER ---
  const roulettePool = useMemo(() => {
    const traps = (sheet.pieges_cours || []).map((t, i) => ({
      id: `trap-${i}`,
      term: t.piege,
      answer: t.pourquoi,
      sourceLabel: isFr ? 'Piège du prof' : 'Exam trap',
    }));
    return [...allPairs, ...traps];
  }, [allPairs, sheet.pieges_cours, isFr]);

  const [rouletteIndex, setRouletteIndex] = useState(0);
  const [rouletteRevealed, setRouletteRevealed] = useState(false);
  const [rouletteSpinning, setRouletteSpinning] = useState(false);
  const [rouletteStreak, setRouletteStreak] = useState(0);

  const activeRouletteCard =
    roulettePool.length > 0 ? roulettePool[rouletteIndex % roulettePool.length] : null;

  const spinRoulette = () => {
    if (roulettePool.length <= 1) return;
    setRouletteSpinning(true);
    setRouletteRevealed(false);
    setTimeout(() => {
      let nextIdx = Math.floor(Math.random() * roulettePool.length);
      if (nextIdx === rouletteIndex) {
        nextIdx = (nextIdx + 1) % roulettePool.length;
      }
      setRouletteIndex(nextIdx);
      setRouletteSpinning(false);
    }, 260);
  };

  const handleRouletteMastered = (known: boolean) => {
    if (known) {
      setRouletteStreak((s) => s + 1);
      saveRecord({ ...record, xp: record.xp + 10 });
    } else {
      setRouletteStreak(0);
    }
    spinRoulette();
  };

  const rankLabel = useMemo(() => {
    if (record.xp >= 200) return isFr ? 'Roi du Xam-Xam' : 'Master Scholar';
    if (record.xp >= 100) return isFr ? 'Gaindé Major de Promo' : 'Top of the Class';
    if (record.xp >= 40) return isFr ? 'Chasseur de Mentions' : 'Honors Hunter';
    return isFr ? 'Lionceau Curieux' : 'Curious Cub';
  }, [record.xp, isFr]);

  if (allPairs.length < 2) return null;

  return (
    <section
      id="gainde-challenge-card"
      className="bg-amber-50/75 dark:bg-[#231F18] rounded-2xl border-2 border-amber-400/80 dark:border-amber-700/70 p-5 sm:p-6 shadow-sm space-y-5 no-print"
    >
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-amber-300/60 dark:border-amber-800/50">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#166534] text-[#FACC15] flex items-center justify-center shrink-0 shadow-xs">
            <LionHeadIcon size={22} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-amber-900 dark:text-amber-300 font-semibold">
              <span>{rankLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums font-bold">{record.xp} XP</span>
              {record.bestSeconds > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {isFr ? `Record : ${record.bestSeconds}s` : `Best: ${record.bestSeconds}s`}
                  </span>
                </>
              )}
            </div>
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
              {isFr ? 'Défi Gaindé · Révision Express' : 'Gaindé Challenge · Fast Recall'}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-white/80 dark:bg-[#1A1814] border border-amber-300/70 dark:border-amber-800/60">
            <button
              type="button"
              onClick={() => setMode('match')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                mode === 'match'
                  ? 'bg-[#166534] text-white shadow-xs'
                  : 'text-[#55554F] dark:text-[#C5C4BD] hover:text-[#1E1E1C]'
              }`}
            >
              {isFr ? 'Chrono Relie-Mots' : 'Speed Match'}
            </button>
            <button
              type="button"
              onClick={() => setMode('roulette')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                mode === 'roulette'
                  ? 'bg-[#166534] text-white shadow-xs'
                  : 'text-[#55554F] dark:text-[#C5C4BD] hover:text-[#1E1E1C]'
              }`}
            >
              {isFr ? 'Pioche Surprise' : 'Surprise Draw'}
            </button>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={isFr ? 'Fermer le défi' : 'Close challenge'}
              className="p-2 rounded-lg text-[#78776F] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {mode === 'match' ? (
        <div className="space-y-4">
          {/* Game Status Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-[#44443F] dark:text-[#D5D3CA]">
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums font-bold text-[#166534] dark:text-[#86EFAC]">
                <Timer className="w-4 h-4" />
                <span>
                  {finishedSeconds !== null
                    ? `${finishedSeconds}s`
                    : `${(elapsedTenths / 10).toFixed(1)}s`}
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums font-bold text-amber-800 dark:text-amber-300">
                <Flame className="w-4 h-4" />
                <span>
                  {isFr ? `Série x${streak}` : `Streak x${streak}`}
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {matchedIds.length}/{roundPairs.length}{' '}
                {isFr ? 'paires trouvées' : 'matched'}
              </span>
            </div>

            <button
              type="button"
              onClick={resetMatchRound}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-[#1A1814] border border-amber-300 dark:border-amber-800 text-[#1E1E1C] dark:text-[#ECEBE6] hover:bg-amber-100/70 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isFr ? 'Nouveau tirage' : 'New round'}</span>
            </button>
          </div>

          {finishedSeconds !== null ? (
            <div className="p-5 rounded-xl bg-emerald-100/90 dark:bg-emerald-950/50 border-2 border-emerald-500 text-center space-y-3">
              <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-emerald-700 text-[#FACC15] mx-auto">
                <Trophy className="w-5 h-5" />
              </div>
              <h3 className="font-serif text-lg font-bold text-emerald-950 dark:text-emerald-100">
                {mistakes === 0
                  ? isFr
                    ? `Sans faute en ${finishedSeconds}s ! Rugissement du Gaindé !`
                    : `Flawless in ${finishedSeconds}s!`
                  : isFr
                  ? `Manche terminée en ${finishedSeconds}s (${mistakes} erreur${mistakes > 1 ? 's' : ''})`
                  : `Finished in ${finishedSeconds}s (${mistakes} miss${mistakes > 1 ? 'es' : ''})`}
              </h3>
              <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                {isFr
                  ? 'Chaque définition du cahier est ancrée en mémoire active.'
                  : 'All selected concepts reinforced in active recall.'}
              </p>
              <button
                type="button"
                onClick={resetMatchRound}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#FACC15]" />
                <span>{isFr ? 'Rejouer avec d’autres notions' : 'Play another round'}</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* Terms column */}
              <div className="space-y-2">
                <p className="text-[11px] font-mono uppercase tracking-wider font-bold text-[#78776F] dark:text-[#A3A29B]">
                  {isFr ? '1. Choisis un terme' : '1. Pick a term'}
                </p>
                {shuffledTerms.map((item) => {
                  const isMatched = matchedIds.includes(item.id);
                  const isSelected = selectedTermId === item.id;
                  const isWrong = wrongPair?.termId === item.id;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={isMatched}
                      onClick={() => handleSelectTerm(item.id)}
                      className={`w-full text-left p-3 rounded-xl border-2 text-xs font-bold transition-all cursor-pointer ${
                        isMatched
                          ? 'bg-emerald-100/80 dark:bg-emerald-950/40 border-emerald-400 text-emerald-800 dark:text-emerald-300 opacity-60 cursor-default'
                          : isWrong
                          ? 'bg-rose-100 dark:bg-rose-950/60 border-rose-500 text-rose-900 dark:text-rose-200'
                          : isSelected
                          ? 'bg-[#166534] border-[#166534] text-white shadow-sm scale-[1.01]'
                          : 'bg-white dark:bg-[#1A1814] border-[#E7E5DC] dark:border-[#34342E] text-[#1E1E1C] dark:text-[#ECEBE6] hover:border-amber-500'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span>{truncateLabel(item.term, 95)}</span>
                        {isMatched && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Definitions column */}
              <div className="space-y-2">
                <p className="text-[11px] font-mono uppercase tracking-wider font-bold text-[#78776F] dark:text-[#A3A29B]">
                  {isFr ? '2. Relie à sa définition exacte' : '2. Match its exact definition'}
                </p>
                {shuffledAnswers.map((item) => {
                  const isMatched = matchedIds.includes(item.id);
                  const isWrong = wrongPair?.ansId === item.id;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={isMatched || !selectedTermId}
                      onClick={() => handleSelectAnswer(item.id)}
                      className={`w-full text-left p-3 rounded-xl border-2 text-xs font-semibold leading-relaxed transition-all ${
                        isMatched
                          ? 'bg-emerald-100/80 dark:bg-emerald-950/40 border-emerald-400 text-emerald-800 dark:text-emerald-300 opacity-60 cursor-default'
                          : isWrong
                          ? 'bg-rose-100 dark:bg-rose-950/60 border-rose-500 text-rose-900 dark:text-rose-200'
                          : selectedTermId
                          ? 'bg-white dark:bg-[#1A1814] border-amber-400 dark:border-amber-600 text-[#1E1E1C] dark:text-[#ECEBE6] hover:bg-amber-100/60 dark:hover:bg-amber-950/40 cursor-pointer'
                          : 'bg-white/70 dark:bg-[#1A1814]/70 border-[#E7E5DC] dark:border-[#34342E] text-[#55554F] dark:text-[#A3A29B] cursor-not-allowed'
                      }`}
                    >
                      {truncateLabel(item.answer, 145)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* MODE 2: ROULETTE SURPRISE */
        activeRouletteCard && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-amber-900 dark:text-amber-300">
                {activeRouletteCard.sourceLabel} ·{' '}
                <span className="font-mono tabular-nums">
                  {isFr ? `Série : ${rouletteStreak}` : `Streak: ${rouletteStreak}`}
                </span>
              </span>
              <button
                type="button"
                onClick={spinRoulette}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold shadow-xs cursor-pointer transition-transform active:scale-95"
              >
                <Shuffle className={`w-3.5 h-3.5 ${rouletteSpinning ? 'animate-spin' : ''}`} />
                <span>{isFr ? 'Tirer une carte surprise' : 'Draw random card'}</span>
              </button>
            </div>

            <div
              className={`p-5 rounded-xl bg-white dark:bg-[#1A1814] border-2 border-amber-300 dark:border-amber-700 space-y-4 transition-opacity ${
                rouletteSpinning ? 'opacity-50' : 'opacity-100'
              }`}
            >
              <div>
                <p className="text-[11px] font-mono uppercase text-[#8C8B82] mb-1">
                  {isFr ? 'À définir / expliquer de mémoire :' : 'Recall from memory:'}
                </p>
                <h3 className="font-serif text-base sm:text-lg font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                  {activeRouletteCard.term}
                </h3>
              </div>

              {!rouletteRevealed ? (
                <button
                  type="button"
                  onClick={() => setRouletteRevealed(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer"
                  style={{ backgroundColor: accentColor }}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{isFr ? 'Révéler la réponse du cahier' : 'Reveal notebook answer'}</span>
                </button>
              ) : (
                <div className="space-y-3 pt-3 border-t border-[#E7E5DC] dark:border-[#2D2D29]">
                  <p className="text-sm font-bold leading-relaxed text-[#166534] dark:text-[#86EFAC]">
                    {activeRouletteCard.answer}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleRouletteMastered(true)}
                      className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                    >
                      {isFr ? 'Je le savais ! (+10 XP)' : 'Got it! (+10 XP)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRouletteMastered(false)}
                      className="px-3.5 py-2 rounded-xl border border-[#D5D3CA] dark:border-[#3E3E38] bg-[#FAF9F5] dark:bg-[#222220] text-[#44443F] dark:text-[#D5D3CA] text-xs font-semibold cursor-pointer"
                    >
                      {isFr ? 'À revoir · Carte suivante' : 'Review again · Next'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )
      )}
    </section>
  );
};

import React, { useState, useMemo } from 'react';
import { StudySheet, ChapterGroup } from '../types/sheet';
import { getSubjectTheme, SUBJECTS } from '../data/subjectThemes';
import { groupSheetsByChapter } from '../utils/storage';
import { getNextDueSpacedMilestone } from '../utils/studyMethods';
import {
  FolderOpen,
  Search,
  PlusCircle,
  FileText,
  Clock,
  Layers,
  Trash2,
  ArrowRight,
  Image as ImageIcon,
  Maximize2,
  X,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Sparkles,
  CheckCircle2,
  Calendar
} from 'lucide-react';

interface ChaptersViewProps {
  sheets: StudySheet[];
  language: 'fr' | 'en';
  onSelectSheet: (sheet: StudySheet) => void;
  onDeleteSheet: (id: string) => void;
  onContinueChapter: (subjectId: number, chapterTitle: string, chapterNumber: number, targetSheetId?: string) => void;
  onNewChapterClick: () => void;
  onClearAllChapters?: () => void;
}

export const ChaptersView: React.FC<ChaptersViewProps> = ({
  sheets,
  language,
  onSelectSheet,
  onDeleteSheet,
  onContinueChapter,
  onNewChapterClick,
  onClearAllChapters,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<number | 'all'>('all');
  const [expandedChapterIds, setExpandedChapterIds] = useState<Record<string, boolean>>({});
  const [lightboxImage, setLightboxImage] = useState<{ src: string; title: string } | null>(null);

  const isFr = language === 'fr';

  const filteredSheets = useMemo(() => {
    return sheets.filter((s) => {
      const matchesSubject = selectedSubjectFilter === 'all' || s.subjectId === selectedSubjectFilter;
      const matchesQuery =
        !searchQuery.trim() ||
        s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.subjectName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (s.chapterTitle && s.chapterTitle.toLowerCase().includes(searchQuery.toLowerCase())) ||
        s.noyau.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesSubject && matchesQuery;
    });
  }, [sheets, selectedSubjectFilter, searchQuery]);

  const chapterGroups = useMemo(() => {
    return groupSheetsByChapter(filteredSheets);
  }, [filteredSheets]);

  const toggleChapter = (chapterId: string) => {
    setExpandedChapterIds((prev) => ({
      ...prev,
      [chapterId]: prev[chapterId] === false ? true : false, // default open
    }));
  };

  const totalImagesCount = useMemo(() => {
    return chapterGroups.reduce((acc, g) => acc + (g.allImages?.length || 0), 0);
  }, [chapterGroups]);

  const dueReviewsCount = useMemo(() => {
    return filteredSheets.filter((s) => {
      const next = getNextDueSpacedMilestone(s, language);
      return next && (next.status === 'due_today' || next.status === 'overdue');
    }).length;
  }, [filteredSheets, language]);

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E7E3D8] dark:border-[#2D2A26] pb-6">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-[#1E1E1C] dark:text-[#ECEBE6]">
            {isFr ? "Mes Chapitres" : "My Chapters"}
          </h1>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto shrink-0">
          {onClearAllChapters && sheets.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const confirmMsg = isFr
                  ? "Êtes-vous sûr de vouloir effacer tous vos chapitres et cours en local ?"
                  : "Are you sure you want to clear all your local chapters?";
                if (window.confirm(confirmMsg)) {
                  onClearAllChapters();
                }
              }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isFr ? "Effacer tous les chapitres" : "Clear all chapters"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onNewChapterClick}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#166534] hover:bg-[#14532D] text-white transition-all shadow-sm active:scale-95 cursor-pointer ring-1 ring-[#166534]/20"
          >
            <PlusCircle className="w-4 h-4 text-[#EAB308]" />
            <span>{isFr ? "Nouveau chapitre ou cours" : "New chapter or course"}</span>
          </button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="liquid-glass-card p-4 rounded-2xl">
          <span className="text-[11px] font-mono text-[#8C8B82] block mb-1">
            {isFr ? "Chapitres organisés" : "Organized chapters"}
          </span>
          <span className="font-serif text-2xl font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
            {chapterGroups.length}
          </span>
        </div>

        <div className="liquid-glass-card p-4 rounded-2xl">
          <span className="text-[11px] font-mono text-[#8C8B82] block mb-1">
            {isFr ? "Fiches traitées" : "Treated sheets"}
          </span>
          <span className="font-serif text-2xl font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
            {filteredSheets.length}
          </span>
        </div>

        <div className="liquid-glass-card p-4 rounded-2xl">
          <span className="text-[11px] font-mono text-[#8C8B82] block mb-1">
            {isFr ? "Photos sauvegardées" : "Saved photos"}
          </span>
          <span className="font-serif text-2xl font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
            {totalImagesCount}
          </span>
        </div>

        <div className="liquid-glass-card p-4 rounded-2xl">
          <span className="text-[11px] font-mono text-[#8C8B82] block mb-1">
            {isFr ? "Révisions J+1..30 dues" : "Due Day 1..30 reviews"}
          </span>
          <span className="font-mono text-sm font-semibold text-sky-700 dark:text-sky-300 flex items-center gap-1.5 mt-1">
            <Calendar className="w-4 h-4" />
            <span>
              {dueReviewsCount > 0
                ? `${dueReviewsCount} ${isFr ? "à réviser" : "due now"}`
                : isFr
                ? "À jour ✓"
                : "Up to date ✓"}
            </span>
          </span>
        </div>
      </div>

      {/* Search and Subject Filters */}
      <div className="liquid-glass-card p-4 rounded-[26px] space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8C8B82]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isFr ? "Rechercher par chapitre, notion, formule, matière..." : "Search chapters, notions, formulas, subjects..."}
            className="w-full pl-9 pr-3 py-2 rounded-xl liquid-glass-surface text-xs text-[#1E1E1C] dark:text-[#ECEBE6] placeholder:text-[#9E9D95] focus:outline-none focus:ring-1 focus:ring-[#2F5D50]"
          />
        </div>

        {/* Subject Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          <button
            type="button"
            onClick={() => setSelectedSubjectFilter('all')}
            className={`px-3 py-1.5 rounded-xl font-medium whitespace-nowrap transition-colors cursor-pointer ${
              selectedSubjectFilter === 'all'
                ? 'bg-[#1E1E1C] text-white dark:bg-white dark:text-black font-semibold'
                : 'liquid-glass-btn text-[#66665F] hover:text-[#1E1E1C]'
            }`}
          >
            {isFr ? "Toutes les matières" : "All subjects"}
          </button>

          {SUBJECTS.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => setSelectedSubjectFilter(sub.id)}
              className={`px-3 py-1.5 rounded-xl font-medium whitespace-nowrap transition-colors cursor-pointer ${
                selectedSubjectFilter === sub.id
                  ? 'text-white font-semibold shadow-sm'
                  : 'liquid-glass-btn text-[#66665F] hover:text-[#1E1E1C]'
              }`}
              style={{
                backgroundColor: selectedSubjectFilter === sub.id ? sub.accentColor : undefined,
              }}
            >
              {isFr ? sub.nameFr : sub.nameEn}
            </button>
          ))}
        </div>
      </div>

      {/* Chapters Accordion List */}
      <div className="space-y-6">
        {chapterGroups.length === 0 ? (
          <div className="text-center py-16 liquid-glass-card rounded-[26px] p-8">
            <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-[#166534]/12 dark:bg-[#86EFAC]/15 flex items-center justify-center text-[#166534] dark:text-[#86EFAC] backdrop-blur-sm">
              <FolderOpen className="w-7 h-7" />
            </div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#166534]/20 text-[#166534] dark:text-[#86EFAC] bg-[#166534]/5 text-xs font-mono font-semibold mb-2">
              <span className="text-[#EAB308]">★</span>
              <span>Teranga Académique</span>
            </div>
            <h3 className="font-serif text-xl font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
              {isFr ? "Dalal ak jàmm ! Votre cahier est prêt." : "Welcome! Your notebook is ready."}
            </h3>
            <p className="text-xs sm:text-sm text-[#78776F] dark:text-[#A3A29B] mt-1 max-w-md mx-auto leading-relaxed">
              {isFr
                ? "Importez les photos de vos cours ou saisissez le texte de votre leçon. L'IA structurera chaque chapitre avec une fidélité absolue et les conservera en local."
                : "Upload your course notes or paste lesson text. AI will organize each chapter with 100% course fidelity and save it locally."}
            </p>
            <button
              type="button"
              onClick={onNewChapterClick}
              className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold bg-[#166534]/95 text-white hover:bg-[#14532D] transition-colors shadow-sm cursor-pointer ring-1 ring-white/20"
            >
              <PlusCircle className="w-4 h-4 text-[#EAB308]" />
              <span>{isFr ? "Créer un chapitre maintenant" : "Create a chapter now"}</span>
            </button>
          </div>
        ) : (
          chapterGroups.map((group) => {
            const isExpanded = expandedChapterIds[group.id] !== false; // default true
            const theme = getSubjectTheme(group.subjectId);
            const updatedDateStr = new Date(group.updatedAt).toLocaleDateString(isFr ? 'fr-FR' : 'en-US', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            });

            return (
              <div
                key={group.id}
                className="liquid-glass-card rounded-[26px] overflow-hidden transition-all"
              >
                {/* Chapter Main Card Header */}
                <div
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white/35 dark:bg-white/[0.04] border-b border-white/40 dark:border-white/10 cursor-pointer hover:bg-white/50 dark:hover:bg-white/[0.07] transition-colors"
                  onClick={() => toggleChapter(group.id)}
                >
                  <div className="flex items-start gap-3.5">
                    <div
                      className="p-2.5 rounded-xl text-white shrink-0 mt-0.5"
                      style={{ backgroundColor: theme.accentColor }}
                    >
                      <FolderOpen className="w-5 h-5" />
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className="font-bold uppercase tracking-wider text-[11px]"
                          style={{ color: theme.accentColor }}
                        >
                          {group.subjectName}
                        </span>
                        <span className="text-[#8C8B82]">·</span>
                        <span className="font-mono font-semibold text-[#1E1E1C] dark:text-[#ECEBE6]">
                          Chapitre {group.chapterNumber}
                        </span>
                        <span className="text-[#8C8B82]">·</span>
                        <span className="text-[#8C8B82] text-[11px] font-mono">
                          {group.sheets.length} {isFr ? "fiche(s)" : "sheet(s)"}
                        </span>
                        {group.allImages && group.allImages.length > 0 && (
                          <>
                            <span className="text-[#8C8B82]">·</span>
                            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#2F5D50] dark:text-[#7FC4AF]">
                              <ImageIcon className="w-3 h-3" />
                              {group.allImages.length} photo(s)
                            </span>
                          </>
                        )}
                      </div>

                      <h2 className="font-serif text-lg font-bold text-[#1E1E1C] dark:text-[#ECEBE6] mt-1">
                        {group.title}
                      </h2>

                      <span className="text-[11px] text-[#8C8B82] block mt-0.5 font-mono">
                        {isFr ? "Dernière mise à jour :" : "Last updated:"} {updatedDateStr}
                      </span>
                    </div>
                  </div>

                  {/* Actions on Chapter Header */}
                  <div className="flex items-center gap-2 self-end sm:self-auto shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => onContinueChapter(group.subjectId, group.title, group.chapterNumber, group.sheets[0]?.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-white transition-all shadow-sm active:scale-95 cursor-pointer ring-1 ring-white/20"
                      style={{ backgroundColor: theme.accentColor }}
                      title={isFr ? "Fusionner de nouvelles photos de cours dans ce chapitre" : "Fuse more course photos into this chapter"}
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>{isFr ? "+ Fusionner des photos" : "+ Fuse photos"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleChapter(group.id)}
                      className="p-2 rounded-xl text-[#8C8B82] hover:bg-[#EFECE4] dark:hover:bg-[#252522] transition-colors cursor-pointer"
                      title={isExpanded ? "Réduire" : "Développer"}
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Chapter Body (Expanded) */}
                {isExpanded && (
                  <div className="p-5 space-y-6">
                    {/* Sub-Section 1: Photos & Scans conservés en local pour ce chapitre */}
                    {group.allImages && group.allImages.length > 0 && (
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-bold text-[#66665F] dark:text-[#A3A29B] flex items-center gap-1.5">
                            <ImageIcon className="w-3.5 h-3.5 text-[#2F5D50] dark:text-[#7FC4AF]" />
                            <span>{isFr ? "Photos & documents de la leçon sauvegardés en local :" : "Locally saved lesson photos:"}</span>
                          </h4>
                          <span className="text-[11px] font-mono text-[#8C8B82]">
                            {group.allImages.length} {isFr ? "photos" : "photos"}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                          {group.allImages.map((img, imgIdx) => {
                            const imgSrc = img.data.startsWith('data:')
                              ? img.data
                              : `data:${img.mimeType || 'image/jpeg'};base64,${img.data}`;

                            return (
                              <div
                                key={imgIdx}
                                onClick={() => setLightboxImage({ src: imgSrc, title: `${group.title} · Photo #${imgIdx + 1}` })}
                                className="relative group h-28 rounded-xl overflow-hidden border border-[#D5D3CA] dark:border-[#3E3E38] bg-black/5 cursor-pointer shadow-xs hover:border-[#2F5D50] dark:hover:border-[#7FC4AF] transition-all"
                              >
                                <img
                                  src={imgSrc}
                                  alt={`Doc ${imgIdx + 1}`}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                />
                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                  <Maximize2 className="w-4 h-4" />
                                </div>
                                <span className="absolute bottom-1 right-1 text-[9px] font-mono bg-black/75 text-white px-1.5 py-0.5 rounded">
                                  #{imgIdx + 1}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Sub-Section 2: Fiches de révision structurées dans ce chapitre */}
                    <div className="space-y-3">
                      <h4 className="text-xs font-bold text-[#66665F] dark:text-[#A3A29B] flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-[#2F5D50] dark:text-[#7FC4AF]" />
                        <span>{isFr ? "Fiches de révision traitées dans ce chapitre :" : "Treated study sheets in this chapter:"}</span>
                      </h4>

                      <div className="grid grid-cols-1 gap-3">
                        {group.sheets.map((sheet) => {
                          const dateStr = new Date(sheet.createdAt).toLocaleDateString(isFr ? 'fr-FR' : 'en-US', {
                            day: 'numeric',
                            month: 'short',
                          });

                          return (
                            <div
                              key={sheet.id}
                              className="p-4 rounded-2xl liquid-glass-surface hover:border-white/75 dark:hover:border-white/25 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                            >
                              <div className="space-y-1.5 flex-1 pr-4">
                                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#78776F] dark:text-[#A3A29B]">
                                  <span className="flex items-center gap-1 font-mono">
                                    <Clock className="w-3 h-3" />
                                    {dateStr}
                                  </span>
                                  <span>·</span>
                                  <span className="flex items-center gap-1 font-mono">
                                    <Layers className="w-3 h-3" />
                                    {sheet.flashcards?.length || 0} flashcards
                                  </span>
                                  {(() => {
                                    const nextM = getNextDueSpacedMilestone(sheet, language);
                                    const openGaps = (sheet.study_mastery?.gaps || []).filter((g) => g.status === 'open').length;
                                    return (
                                      <>
                                        {nextM && (
                                          <span
                                            className={`inline-flex items-center gap-1 font-mono font-bold px-1.5 py-0.5 rounded ${
                                              nextM.status === 'overdue'
                                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
                                                : nextM.status === 'due_today'
                                                ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                                                : 'bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-300'
                                            }`}
                                          >
                                            <Calendar className="w-3 h-3" />
                                            <span>
                                              {isFr ? `J+${nextM.day}` : `Day ${nextM.day}`} · {nextM.dateLabel}
                                            </span>
                                          </span>
                                        )}
                                        {openGaps > 0 && (
                                          <span className="font-mono font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
                                            {openGaps} {isFr ? 'lacune(s)' : 'gap(s)'}
                                          </span>
                                        )}
                                      </>
                                    );
                                  })()}
                                </div>

                                <h3 className="font-serif text-sm font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                                  {sheet.title}
                                </h3>

                                <p className="text-xs text-[#66665F] dark:text-[#A3A29B] line-clamp-2 leading-relaxed">
                                  {sheet.noyau}
                                </p>
                              </div>

                              <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                                <button
                                  type="button"
                                  onClick={() => onDeleteSheet(sheet.id)}
                                  className="p-2 rounded-lg text-[#8C8B82] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                                  title={isFr ? "Supprimer cette fiche" : "Delete sheet"}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => onSelectSheet(sheet)}
                                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-all shadow-sm active:scale-95 cursor-pointer"
                                  style={{ backgroundColor: theme.accentColor }}
                                >
                                  <span>{isFr ? "Ouvrir la fiche" : "Open sheet"}</span>
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Lightbox Modal for Fullscreen Photo Inspection */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 cursor-pointer"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] liquid-glass-card rounded-[26px] overflow-hidden shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3.5 border-b border-white/40 dark:border-white/10 flex items-center justify-between bg-white/40 dark:bg-white/[0.04]">
              <span className="text-xs font-mono font-semibold text-[#1E1E1C] dark:text-[#ECEBE6]">
                {lightboxImage.title}
              </span>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="p-1.5 rounded-lg text-[#78776F] hover:bg-[#EFECE4] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2 overflow-auto max-h-[80vh] flex items-center justify-center bg-black/5">
              <img
                src={lightboxImage.src}
                alt={lightboxImage.title}
                className="max-h-[75vh] w-auto object-contain rounded-lg shadow-sm"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

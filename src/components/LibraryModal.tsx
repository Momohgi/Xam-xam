import React, { useState, useMemo } from 'react';
import { StudySheet, ChapterGroup } from '../types/sheet';
import { getSubjectTheme, SUBJECTS } from '../data/subjectThemes';
import { groupSheetsByChapter } from '../utils/storage';
import {
  BookMarked,
  Search,
  Trash2,
  ArrowRight,
  X,
  Clock,
  Layers,
  FolderOpen,
  ChevronDown,
  ChevronRight,
  PlusCircle,
  FileText
} from 'lucide-react';

interface LibraryModalProps {
  sheets: StudySheet[];
  isOpen: boolean;
  onClose: () => void;
  onSelectSheet: (sheet: StudySheet) => void;
  onDeleteSheet: (id: string) => void;
  onContinueChapter?: (subjectId: number, chapterTitle: string, chapterNumber: number, targetSheetId?: string) => void;
  language: 'fr' | 'en';
}

export const LibraryModal: React.FC<LibraryModalProps> = ({
  sheets,
  isOpen,
  onClose,
  onSelectSheet,
  onDeleteSheet,
  onContinueChapter,
  language,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<number | 'all'>('all');
  const [viewMode, setViewMode] = useState<'chapters' | 'list'>('chapters');
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>({});

  const isFr = language === 'fr';

  // Toggle chapter accordion
  const toggleChapter = (chapterId: string) => {
    setExpandedChapters((prev) => ({
      ...prev,
      [chapterId]: prev[chapterId] === false ? true : false, // default open
    }));
  };

  // Filter sheets by subject and search query
  const filteredSheets = useMemo(() => {
    return sheets.filter((s) => {
      const matchesSubject = selectedSubjectFilter === 'all' || s.subjectId === selectedSubjectFilter;
      const matchesQuery = !searchQuery.trim() ||
        s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.subjectName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (s.chapterTitle && s.chapterTitle.toLowerCase().includes(searchQuery.toLowerCase())) ||
        s.noyau.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesSubject && matchesQuery;
    });
  }, [sheets, selectedSubjectFilter, searchQuery]);

  // Group filtered sheets by chapter
  const chapterGroups = useMemo(() => {
    return groupSheetsByChapter(filteredSheets);
  }, [filteredSheets]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-md flex items-center justify-center p-4">
      <div className="liquid-glass-card w-full max-w-4xl rounded-[28px] overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-5 border-b border-white/40 dark:border-white/10 flex items-center justify-between bg-white/45 dark:bg-white/[0.04]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-[#2F5D50]/10 text-[#2F5D50] dark:bg-[#7FC4AF]/20 dark:text-[#7FC4AF]">
              <BookMarked className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-serif text-lg font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                {isFr ? "Cahier de Révision & Bibliothèque Locale" : "Personal Study Library & Local Notebook"}
              </h2>
              <p className="text-xs text-[#78776F] dark:text-[#A3A29B]">
                {sheets.length} {isFr ? "fiches sauvegardées en local" : "sheets saved locally"} · {chapterGroups.length} {isFr ? "chapitres organisés" : "chapters"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* View Mode Toggle */}
            <div className="flex items-center p-0.5 bg-[#F0EEE6] dark:bg-[#282824] rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setViewMode('chapters')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  viewMode === 'chapters'
                    ? 'bg-white dark:bg-[#1E1E1C] text-[#1E1E1C] dark:text-white shadow-sm'
                    : 'text-[#78776F] hover:text-[#1E1E1C]'
                }`}
              >
                {isFr ? "Par Chapitres" : "By Chapters"}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-white dark:bg-[#1E1E1C] text-[#1E1E1C] dark:text-white shadow-sm'
                    : 'text-[#78776F] hover:text-[#1E1E1C]'
                }`}
              >
                {isFr ? "Toutes les fiches" : "All Sheets"}
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-[#78776F] hover:text-[#1E1E1C] hover:bg-[#EFECE4] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Search & Subject Filters */}
        <div className="p-4 border-b border-white/35 dark:border-white/10 bg-white/25 dark:bg-white/[0.02] space-y-3">
          {/* Search bar */}
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8C8B82]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isFr ? "Rechercher par chapitre, notion, mot-clé ou titre..." : "Search by chapter, concept, keyword or title..."}
              className="w-full pl-9 pr-3 py-2 rounded-xl liquid-glass-surface text-xs text-[#1E1E1C] dark:text-[#ECEBE6] placeholder:text-[#9E9D95] focus:outline-none focus:ring-1 focus:ring-[#2F5D50]"
            />
          </div>

          {/* Subject pills filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
            <button
              type="button"
              onClick={() => setSelectedSubjectFilter('all')}
              className={`px-2.5 py-1 rounded-xl font-medium whitespace-nowrap transition-colors cursor-pointer ${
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
                className={`px-2.5 py-1 rounded-xl font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  selectedSubjectFilter === sub.id
                    ? 'text-white font-semibold shadow-sm'
                    : 'liquid-glass-btn text-[#66665F] hover:text-[#1E1E1C]'
                }`}
                style={{
                  backgroundColor: selectedSubjectFilter === sub.id ? sub.accentColor : undefined,
                }}
              >
                {isFr ? sub.nameFr.split(' ')[0] : sub.nameEn.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>

        {/* Content Area */}
        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          {filteredSheets.length === 0 ? (
            <div className="text-center py-16 text-[#8C8B82]">
              <FolderOpen className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="text-sm font-serif">
                {isFr ? "Aucune fiche ne correspond à votre filtre." : "No saved sheets match your filter."}
              </p>
            </div>
          ) : viewMode === 'chapters' ? (
            /* Chapters Accordion View */
            <div className="space-y-4">
              {chapterGroups.map((group) => {
                const isExpanded = expandedChapters[group.id] !== false; // default true
                const theme = getSubjectTheme(group.subjectId);
                const updatedDateStr = new Date(group.updatedAt).toLocaleDateString(isFr ? 'fr-FR' : 'en-US', {
                  day: 'numeric',
                  month: 'short',
                });

                return (
                  <div
                    key={group.id}
                    className="liquid-glass-surface rounded-2xl overflow-hidden"
                  >
                    {/* Chapter Header */}
                    <div
                      className="p-4 flex items-center justify-between bg-white/35 dark:bg-white/[0.04] cursor-pointer hover:bg-white/55 dark:hover:bg-white/[0.07] transition-colors border-b border-white/35 dark:border-white/10"
                      onClick={() => toggleChapter(group.id)}
                    >
                      <div className="flex items-center gap-3 flex-1 min-w-0 pr-2">
                        <span className="text-[#8C8B82]">
                          {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </span>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-[11px]">
                            <span
                              className="font-bold uppercase tracking-wider"
                              style={{ color: theme.accentColor }}
                            >
                              {group.subjectName}
                            </span>
                            <span className="text-[#8C8B82]">·</span>
                            <span className="font-mono text-[#78776F]">
                              Chapitre n°{group.chapterNumber}
                            </span>
                            <span className="text-[#8C8B82]">·</span>
                            <span className="text-[#8C8B82] font-mono text-[10px]">
                              {group.sheets.length} {isFr ? "fiches" : "sheets"}
                            </span>
                          </div>

                          <h3 className="font-serif text-sm font-bold text-[#1E1E1C] dark:text-[#ECEBE6] truncate mt-0.5">
                            {group.title}
                          </h3>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {onContinueChapter && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onContinueChapter(group.subjectId, group.title, group.chapterNumber, group.sheets[0]?.id);
                              onClose();
                            }}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-white transition-all shadow-sm active:scale-95 cursor-pointer"
                            style={{ backgroundColor: theme.accentColor }}
                            title={isFr ? "Ajouter des notes à ce chapitre" : "Add notes to chapter"}
                          >
                            <PlusCircle className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">{isFr ? "Ajouter" : "Add"}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Chapter Sheets List */}
                    {isExpanded && (
                      <div className="divide-y divide-[#E7E5DC] dark:divide-[#2D2D29]">
                        {group.sheets.map((sheet) => {
                          const dateStr = new Date(sheet.createdAt).toLocaleDateString(isFr ? 'fr-FR' : 'en-US', {
                            day: 'numeric',
                            month: 'short',
                          });

                          return (
                            <div
                              key={sheet.id}
                              className="p-3.5 hover:bg-[#FAF9F5] dark:hover:bg-[#1A1A18] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                            >
                              <div className="space-y-1 flex-1 pr-4">
                                <div className="flex items-center gap-2 text-[11px] text-[#78776F] dark:text-[#A3A29B]">
                                  <span className="flex items-center gap-1 font-mono">
                                    <Clock className="w-3 h-3" />
                                    {dateStr}
                                  </span>
                                  <span>·</span>
                                  <span className="flex items-center gap-1 font-mono">
                                    <Layers className="w-3 h-3" />
                                    {sheet.flashcards?.length || 0} cartes
                                  </span>
                                </div>

                                <h4 className="font-serif text-xs sm:text-sm font-semibold text-[#1E1E1C] dark:text-[#ECEBE6]">
                                  {sheet.title}
                                </h4>

                                <p className="text-xs text-[#66665F] dark:text-[#A3A29B] line-clamp-1">
                                  {sheet.noyau}
                                </p>
                              </div>

                              <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                                <button
                                  type="button"
                                  onClick={() => onDeleteSheet(sheet.id)}
                                  className="p-1.5 rounded-lg text-[#8C8B82] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                                  title={isFr ? "Supprimer de la bibliothèque" : "Delete sheet"}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    onSelectSheet(sheet);
                                    onClose();
                                  }}
                                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#1E1E1C] dark:text-[#ECEBE6] bg-white dark:bg-[#252522] border border-[#D5D3CA] dark:border-[#3E3E38] hover:border-[#1E1E1C] transition-all shadow-sm active:scale-95 cursor-pointer"
                                >
                                  <span>{isFr ? "Consulter" : "Open"}</span>
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            /* Flat List View */
            <div className="space-y-3">
              {filteredSheets.map((item) => {
                const theme = getSubjectTheme(item.subjectId);
                const dateStr = new Date(item.createdAt).toLocaleDateString(isFr ? 'fr-FR' : 'en-US', {
                  day: 'numeric',
                  month: 'short',
                });

                return (
                  <div
                    key={item.id}
                    className="liquid-glass-surface p-4 rounded-2xl hover:border-white/75 dark:hover:border-white/25 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                  >
                    <div className="space-y-1.5 flex-1 pr-4">
                      <div className="flex items-center gap-2 text-[11px] text-[#78776F] dark:text-[#A3A29B]">
                        <span
                          className="font-semibold"
                          style={{ color: theme.accentColor }}
                        >
                          {item.subjectName}
                        </span>
                        {item.chapterTitle && (
                          <>
                            <span>·</span>
                            <span className="font-mono">{item.chapterTitle}</span>
                          </>
                        )}
                        <span>·</span>
                        <span className="flex items-center gap-1 font-mono">
                          <Clock className="w-3 h-3" />
                          {dateStr}
                        </span>
                      </div>

                      <h3 className="font-serif text-sm font-bold text-[#1E1E1C] dark:text-[#ECEBE6] leading-snug">
                        {item.title}
                      </h3>

                      <p className="text-xs text-[#66665F] dark:text-[#A3A29B] line-clamp-1">
                        {item.noyau}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                      <button
                        type="button"
                        onClick={() => onDeleteSheet(item.id)}
                        className="p-2 rounded-lg text-[#8C8B82] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                        title={isFr ? "Supprimer de la bibliothèque" : "Delete sheet"}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onSelectSheet(item);
                          onClose();
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-all shadow-sm active:scale-95 cursor-pointer"
                        style={{ backgroundColor: theme.accentColor }}
                      >
                        <span>{isFr ? "Ouvrir" : "Open"}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

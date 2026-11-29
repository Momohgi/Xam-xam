import React, { useState } from 'react';
import { CourseDefinition, StudySheet } from '../types/sheet';
import { getSubjectTheme } from '../data/subjectThemes';
import {
  Printer,
  BookmarkCheck,
  Share2,
  AlertTriangle,
  HelpCircle,
  CheckCircle,
  FileSpreadsheet,
  ArrowRight,
  Eye,
  EyeOff,
  Layers,
  Award,
  BookOpen,
  FolderOpen,
  Sparkles,
  PlusCircle,
  Calendar,
  Image as ImageIcon,
  Maximize2,
  X,
  FileDown,
  Loader2,
  ChevronDown,
  Check,
  Search,
  Gamepad2,
  Compass,
  Presentation
} from 'lucide-react';
import { exportSheetToPdf, downloadCleanPrintableHtml } from '../utils/pdfExport';
import { parseNotebookLines } from '../utils/courseSectionFormatter';
import { GaindeChallengeCard } from './GaindeChallengeCard';

interface SheetViewerProps {
  sheet: StudySheet;
  language: 'fr' | 'en';
  onSaveToLibrary: () => void;
  isSaved: boolean;
  onGoToFlashcards: () => void;
  onGoToQuiz: () => void;
  onGoToStudyMethods?: () => void;
  onGoToPresentation?: () => void;
  onGoToOcrSearch?: () => void;
  onContinueChapter?: (targetSheetId?: string) => void;
  onViewAllChapters?: () => void;
}

export const SheetViewer: React.FC<SheetViewerProps> = ({
  sheet,
  language,
  onSaveToLibrary,
  isSaved,
  onGoToFlashcards,
  onGoToQuiz,
  onGoToStudyMethods,
  onGoToPresentation,
  onGoToOcrSearch,
  onContinueChapter,
  onViewAllChapters,
}) => {
  const [showCaseSolution, setShowCaseSolution] = useState(false);
  const [revealedQuestions, setRevealedQuestions] = useState<Record<number, boolean>>({});
  const [copiedNotification, setCopiedNotification] = useState(false);
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);

  // Robust PDF & Export State for Mobile & PC
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [exportSuccessMessage, setExportSuccessMessage] = useState<string | null>(null);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showGaindeChallenge, setShowGaindeChallenge] = useState(false);

  const isFr = language === 'fr';
  const theme = getSubjectTheme(sheet.subjectId);

  const toggleQuestion = (index: number) => {
    setRevealedQuestions((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  const handleExportPdf = async () => {
    setIsExportingPdf(true);
    setExportSuccessMessage(null);
    try {
      setShowCaseSolution(true);
      const success = await exportSheetToPdf(sheet, language);
      if (success) {
        setExportSuccessMessage(
          isFr
            ? "Fiche PDF téléchargée avec succès sur votre appareil !"
            : "PDF study sheet successfully downloaded to your device!"
        );
        setTimeout(() => setExportSuccessMessage(null), 5000);
      } else {
        downloadCleanPrintableHtml(sheet, language);
        setExportSuccessMessage(
          isFr
            ? "Fiche de révision téléchargée ! Vous pouvez l'ouvrir et l'imprimer."
            : "Revision sheet downloaded! You can open and print."
        );
        setTimeout(() => setExportSuccessMessage(null), 5000);
      }
    } catch (err) {
      console.warn("PDF export fallback:", err);
      downloadCleanPrintableHtml(sheet, language);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handlePrint = () => {
    setShowCaseSolution(true);
    try {
      window.print();
    } catch {
      handleExportPdf();
    }
  };

  const DEF_CARD_THEMES = [
    {
      container: 'bg-amber-500/12 dark:bg-amber-400/10 backdrop-blur-md border border-amber-500/35 dark:border-amber-400/25',
      badge: 'bg-amber-700/90 text-white dark:bg-amber-500/80',
      body: 'text-amber-950 dark:text-amber-100',
      note: 'text-amber-800 dark:text-amber-300',
    },
    {
      container: 'bg-emerald-500/12 dark:bg-emerald-400/10 backdrop-blur-md border border-emerald-500/35 dark:border-emerald-400/25',
      badge: 'bg-emerald-800/90 text-white dark:bg-emerald-500/80',
      body: 'text-emerald-950 dark:text-emerald-100',
      note: 'text-emerald-800 dark:text-emerald-300',
    },
    {
      container: 'bg-sky-500/12 dark:bg-sky-400/10 backdrop-blur-md border border-sky-500/35 dark:border-sky-400/25',
      badge: 'bg-sky-800/90 text-white dark:bg-sky-500/80',
      body: 'text-sky-950 dark:text-sky-100',
      note: 'text-sky-800 dark:text-sky-300',
    },
    {
      container: 'bg-purple-500/12 dark:bg-purple-400/10 backdrop-blur-md border border-purple-500/35 dark:border-purple-400/25',
      badge: 'bg-purple-800/90 text-white dark:bg-purple-500/80',
      body: 'text-purple-950 dark:text-purple-100',
      note: 'text-purple-800 dark:text-purple-300',
    },
    {
      container: 'bg-rose-500/12 dark:bg-rose-400/10 backdrop-blur-md border border-rose-500/35 dark:border-rose-400/25',
      badge: 'bg-rose-800/90 text-white dark:bg-rose-500/80',
      body: 'text-rose-950 dark:text-rose-100',
      note: 'text-rose-800 dark:text-rose-300',
    },
    {
      container: 'bg-teal-500/12 dark:bg-teal-400/10 backdrop-blur-md border border-teal-500/35 dark:border-teal-400/25',
      badge: 'bg-teal-800/90 text-white dark:bg-teal-500/80',
      body: 'text-teal-950 dark:text-teal-100',
      note: 'text-teal-800 dark:text-teal-300',
    },
  ];

  const displayDefinitions: CourseDefinition[] = (() => {
    if (sheet.definitions_cahier && sheet.definitions_cahier.length > 0) {
      return sheet.definitions_cahier.filter((d) => d && (d.terme?.trim() || d.definition?.trim()));
    }
    const rawNoyau = (sheet.noyau || '').trim();
    if (!rawNoyau) return [];
    const lines = rawNoyau
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length > 1) {
      return lines.map((line, i) => {
        const colonIdx = line.indexOf(':');
        if (colonIdx > 2 && colonIdx < 65) {
          return {
            terme: line.slice(0, colonIdx).replace(/^[-•*\d.)\s]+/, '').trim(),
            definition: line.slice(colonIdx + 1).trim(),
          };
        }
        return {
          terme: isFr ? `Définition clé #${i + 1}` : `Key Definition #${i + 1}`,
          definition: line.replace(/^[-•*\d.)\s]+/, '').trim(),
        };
      });
    }
    return [
      {
        terme: isFr ? 'Définition centrale du cahier' : 'Core Notebook Definition',
        definition: rawNoyau,
      },
    ];
  })();

  const handleShare = () => {
    const defsText = displayDefinitions.length > 0
      ? `## Définitions du cahier\n` +
        displayDefinitions
          .map((d, i) => `**${i + 1}. ${d.terme}** : **${d.definition}**${d.remarque_prof ? ` _(${d.remarque_prof})_` : ''}`)
          .join('\n') +
        '\n\n'
      : '';

    const textToCopy = `# ${sheet.title} (${sheet.subjectName})\n\n` +
      (sheet.chapterTitle ? `Chapitre : ${sheet.chapterTitle}\n\n` : '') +
      `## 1. Tension & Prémisse\n${sheet.tension}\n\n` +
      `## 2. Noyau Conceptuel\n${sheet.noyau}\n\n` +
      defsText +
      (sheet.cours_detaille ? `## Explication Intégrale du Cours\n${sheet.cours_detaille}\n\n` : '') +
      `## 3. Mécanisme & Flux\n${sheet.mecanisme}\n\n` +
      `## 4. Pourquoi & Finalité\n${sheet.finalite}\n\n` +
      `## 5. Cas Pratique\n${sheet.cas_pratique.enonce}\n\nCorrection :\n${sheet.cas_pratique.correction || 'Voir étapes détaillées'}`;
    
    navigator.clipboard.writeText(textToCopy);
    setCopiedNotification(true);
    setTimeout(() => setCopiedNotification(false), 2500);
  };

  const formattedDate = new Date(sheet.createdAt).toLocaleDateString(isFr ? 'fr-FR' : 'en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const displayChapterTitle = sheet.chapterTitle || (sheet.chapterNumber ? `Chapitre ${sheet.chapterNumber} : ${sheet.title}` : `Chapitre 1 : ${sheet.title}`);
  const displayChapterNum = sheet.chapterNumber || 1;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      {/* 1. DEDICATED SECTION CHAPITRE BANNER */}
      <div className="liquid-glass-dynamic p-4 sm:p-5 rounded-[26px] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div
            className="p-2.5 rounded-2xl text-white shrink-0 mt-0.5 shadow-sm ring-1 ring-white/30"
            style={{ backgroundColor: theme.accentColor }}
          >
            <FolderOpen className="w-5 h-5" />
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 font-mono uppercase tracking-widest font-bold text-[#166534] dark:text-[#86EFAC]">
                <span className="text-[#EAB308]">★</span>
                <span>{isFr ? "Section Chapitre (Local) · Xam-Xam" : "Chapter Section (Local) · Xam-Xam"}</span>
              </span>
              <span className="text-[#8C8B82]">·</span>
              <span className="font-semibold" style={{ color: theme.accentColor }}>
                {sheet.subjectName}
              </span>
              <span className="text-[#8C8B82]">·</span>
              <span className="font-mono text-[#6B7280] dark:text-[#9CA3AF]">
                Chapitre n°{displayChapterNum}
              </span>
            </div>

            <h2 className="font-serif text-base sm:text-lg font-bold text-[#181A1F] dark:text-[#F1F3F5] mt-0.5">
              {displayChapterTitle}
            </h2>

            {sheet.savedImages && sheet.savedImages.length > 0 && (
              <div className="flex flex-wrap items-center gap-2.5 mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                <span className="font-mono text-[#4B5563] dark:text-[#CBD5E1] flex items-center gap-1">
                  <ImageIcon className="w-3 h-3 text-[#2F5D50] dark:text-[#7FC4AF]" />
                  {sheet.savedImages.length} {isFr ? "photo(s) enregistrée(s)" : "photo(s) saved"}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto no-print shrink-0">
          {onViewAllChapters && (
            <button
              type="button"
              onClick={onViewAllChapters}
              className="px-3 py-1.5 rounded-xl text-xs font-medium liquid-glass-btn text-[#181A1F] dark:text-[#F1F3F5] cursor-pointer"
            >
              {isFr ? "Voir tous les chapitres" : "Browse all chapters"}
            </button>
          )}

          {onContinueChapter && (
            <button
              type="button"
              onClick={() => onContinueChapter(sheet.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-white transition-all shadow-sm active:scale-95 cursor-pointer ring-1 ring-white/25 backdrop-blur-md"
              style={{ backgroundColor: theme.accentColor }}
              title={isFr ? "Ajouter de nouvelles photos et les fusionner dans cette fiche" : "Add new photos and fuse into this sheet"}
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>{isFr ? "+ Ajouter/Fusionner des photos" : "+ Add/Fuse photos"}</span>
            </button>
          )}
        </div>
      </div>

      {/* OCR Auto-detected Chapter Alert Notification */}
      {sheet.detected_chapter?.has_chapter && (
        <div className="p-3.5 rounded-xl border border-emerald-300 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/20 text-xs text-emerald-900 dark:text-emerald-200 flex items-center justify-between no-print">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span>
              {isFr
                ? `Nouveau chapitre détecté par l'IA dans vos documents : Chapitre ${sheet.detected_chapter.chapter_number || ''} — "${sheet.detected_chapter.chapter_title || sheet.title}"`
                : `New chapter detected from OCR: Chapter ${sheet.detected_chapter.chapter_number || ''} — "${sheet.detected_chapter.chapter_title || sheet.title}"`}
            </span>
          </div>
          <span className="font-mono text-[10px] uppercase font-semibold text-emerald-700 dark:text-emerald-400">
            {isFr ? "Nouveau chapitre ouvert" : "Chapter opened"}
          </span>
        </div>
      )}

      {/* Editorial Sheet Header */}
      <div className="border-b border-[#E7E5DC] dark:border-[#2D2D29] pb-6 space-y-4">
        {/* Unboxed Metadata (Zero-Pill Rule) */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#78776F] dark:text-[#A3A29B]">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="font-semibold text-xs tracking-wide"
              style={{ color: theme.accentColor }}
            >
              {sheet.subjectName}
            </span>
            <span aria-hidden="true">·</span>
            <span className="flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              {formattedDate}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{isFr ? "Fiche 100% fidèle au cours" : "Certified faithful"}</span>
            {sheet.fusedCount && sheet.fusedCount > 1 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1">
                  <span>✨</span>
                  <span>{isFr ? `Fiche fusionnée (${sheet.fusedCount} ajouts)` : `Fused sheet (${sheet.fusedCount} batches)`}</span>
                </span>
              </>
            )}
          </div>

          {/* Action Toolbar */}
          <div className="flex items-center gap-2 no-print relative">
            {/* Primary 'Exporter en PDF' button with direct Mobile & PC PDF download */}
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#166534] hover:bg-[#14532D] text-white text-xs font-semibold shadow-xs transition-all active:scale-95 cursor-pointer ring-1 ring-[#166534]/20 disabled:opacity-75"
              title={isFr ? "Télécharger la fiche en PDF directement sur votre appareil (Téléphone & PC)" : "Download PDF directly to your device (Phone & PC)"}
            >
              {isExportingPdf ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EAB308]" />
                  <span>{isFr ? "Téléchargement..." : "Generating..."}</span>
                </>
              ) : (
                <>
                  <FileDown className="w-3.5 h-3.5 text-[#EAB308]" />
                  <span>{isFr ? "Exporter en PDF" : "Export as PDF"}</span>
                </>
              )}
            </button>

            {/* Quick Export Formats Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowExportMenu(!showExportMenu)}
                className="p-1.5 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] bg-white dark:bg-[#22221F] text-xs font-medium text-[#44443F] dark:text-[#D5D3CA] hover:bg-[#F5F3EC] transition-colors cursor-pointer"
                title={isFr ? "Autres options d'export et impression" : "More export & print options"}
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {showExportMenu && (
                <div className="absolute right-0 top-full mt-1.5 w-60 p-1.5 bg-white dark:bg-[#1E1E1C] rounded-xl shadow-xl border border-[#E7E5DC] dark:border-[#2D2D29] z-50 text-xs space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      handleExportPdf();
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#FAF7F0] dark:hover:bg-[#2A2825] flex items-center gap-2.5 text-[#1E1E1C] dark:text-[#ECEBE6] cursor-pointer"
                  >
                    <FileDown className="w-4 h-4 text-[#166534] dark:text-[#86EFAC] shrink-0" />
                    <div>
                      <span className="font-semibold block">{isFr ? "Télécharger le PDF (.pdf)" : "Download PDF (.pdf)"}</span>
                      <span className="text-[10px] text-[#8C8B82] block">{isFr ? "Fichier PDF complet (Téléphone & PC)" : "Direct PDF file"}</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      downloadCleanPrintableHtml(sheet, language);
                      setExportSuccessMessage(
                        isFr
                          ? "Fiche HTML téléchargée ! Ouvrable dans tout navigateur."
                          : "HTML sheet downloaded! Openable in any browser."
                      );
                      setTimeout(() => setExportSuccessMessage(null), 4000);
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#FAF7F0] dark:hover:bg-[#2A2825] flex items-center gap-2.5 text-[#1E1E1C] dark:text-[#ECEBE6] cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4 text-[#D97706] shrink-0" />
                    <div>
                      <span className="font-semibold block">{isFr ? "Fiche Web autonome (.html)" : "Standalone Web (.html)"}</span>
                      <span className="text-[10px] text-[#8C8B82] block">{isFr ? "Imprimable et partageable" : "Printable & shareable"}</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      handlePrint();
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#FAF7F0] dark:hover:bg-[#2A2825] flex items-center gap-2.5 text-[#1E1E1C] dark:text-[#ECEBE6] cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-[#78776F] shrink-0" />
                    <div>
                      <span className="font-semibold block">{isFr ? "Imprimer via navigateur" : "Print via browser"}</span>
                      <span className="text-[10px] text-[#8C8B82] block">{isFr ? "Idéal sur PC ou imprimante réseau" : "For PC or network printer"}</span>
                    </div>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleShare}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] bg-white dark:bg-[#22221F] text-xs font-medium text-[#44443F] dark:text-[#D5D3CA] hover:bg-[#F5F3EC] transition-colors cursor-pointer"
              title={isFr ? "Copier le texte formaté" : "Copy formatted text"}
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{copiedNotification ? (isFr ? "Copié !" : "Copied!") : (isFr ? "Copier" : "Copy")}</span>
            </button>

            <button
              type="button"
              onClick={onSaveToLibrary}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                isSaved
                  ? 'bg-[#166534] text-white shadow-sm'
                  : 'border border-[#D5D3CA] dark:border-[#3E3E38] bg-white dark:bg-[#22221F] text-[#44443F] dark:text-[#D5D3CA] hover:bg-[#F5F3EC]'
              }`}
            >
              <BookmarkCheck className="w-3.5 h-3.5" />
              <span>{isSaved ? (isFr ? "Enregistrée" : "Saved") : (isFr ? "Enregistrer" : "Save")}</span>
            </button>
          </div>
        </div>

        {/* Export Feedback Toast Banner for Phone & PC */}
        {exportSuccessMessage && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 flex items-center justify-between no-print shadow-xs">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="font-semibold">{exportSuccessMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setExportSuccessMessage(null)}
              className="text-emerald-700 hover:text-emerald-900 dark:text-emerald-300 text-xs font-mono ml-2 cursor-pointer font-bold"
            >
              Fermer
            </button>
          </div>
        )}

        {/* Title */}
        <h1 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#1E1E1C] dark:text-[#ECEBE6] leading-tight text-balance">
          {sheet.title}
        </h1>

        {/* Study Mode Fast Links */}
        <div className="flex flex-wrap items-center gap-3 pt-2 no-print">
          <button
            type="button"
            onClick={onGoToFlashcards}
            className="flex items-center gap-2 px-3.5 py-2 rounded-2xl text-xs font-semibold liquid-glass-btn text-[#181A1F] dark:text-[#F1F3F5] group cursor-pointer"
          >
            <span
              className="w-5 h-5 rounded-md flex items-center justify-center text-white shadow-xs"
              style={{ backgroundColor: theme.accentColor }}
            >
              <Layers className="w-3 h-3" />
            </span>
            <span>{isFr ? `Réviser les ${sheet.flashcards?.length || 0} flashcards` : `Study ${sheet.flashcards?.length || 0} flashcards`}</span>
            <ArrowRight className="w-3 h-3 text-[#6B7280] group-hover:translate-x-0.5 transition-transform" />
          </button>

          <button
            type="button"
            onClick={onGoToQuiz}
            className="flex items-center gap-2 px-3.5 py-2 rounded-2xl text-xs font-semibold liquid-glass-btn text-[#181A1F] dark:text-[#F1F3F5] group cursor-pointer"
          >
            <span
              className="w-5 h-5 rounded-md flex items-center justify-center text-white shadow-xs"
              style={{ backgroundColor: theme.accentColor }}
            >
              <Award className="w-3 h-3" />
            </span>
            <span>{isFr ? `Problèmes & lacunes (${(sheet.questions?.length || 0) + (sheet.cas_pratique?.etapes?.length || 0)})` : `Practice & gaps`}</span>
            <ArrowRight className="w-3 h-3 text-[#6B7280] group-hover:translate-x-0.5 transition-transform" />
          </button>

          {onGoToStudyMethods && (
            <button
              type="button"
              onClick={onGoToStudyMethods}
              className="flex items-center gap-2 px-3.5 py-2 rounded-2xl text-xs font-semibold liquid-glass-btn text-[#181A1F] dark:text-[#F1F3F5] group cursor-pointer"
            >
              <span
                className="w-5 h-5 rounded-md flex items-center justify-center text-white shadow-xs"
                style={{ backgroundColor: theme.accentColor }}
              >
                <Compass className="w-3 h-3" />
              </span>
              <span>{isFr ? 'SQ3R · Bloom · J+1..30' : 'SQ3R · Bloom · Day 1..30'}</span>
              <ArrowRight className="w-3 h-3 text-[#6B7280] group-hover:translate-x-0.5 transition-transform" />
            </button>
          )}

          {onGoToPresentation && (
            <button
              type="button"
              onClick={onGoToPresentation}
              className="flex items-center gap-2 px-3.5 py-2 rounded-2xl text-xs font-semibold liquid-glass-btn text-[#181A1F] dark:text-[#F1F3F5] group cursor-pointer"
            >
              <span
                className="w-5 h-5 rounded-md flex items-center justify-center text-white shadow-xs"
                style={{ backgroundColor: theme.accentColor }}
              >
                <Presentation className="w-3 h-3" />
              </span>
              <span>MaXi-Ai</span>
              <ArrowRight className="w-3 h-3 text-[#6B7280] group-hover:translate-x-0.5 transition-transform" />
            </button>
          )}

          {(sheet.ocr_transcript || (sheet.savedImages && sheet.savedImages.length > 0) || sheet.cours_detaille) && (onGoToOcrSearch || onGoToPresentation) && (
            <button
              type="button"
              onClick={() => {
                if (onGoToOcrSearch) {
                  onGoToOcrSearch();
                } else {
                  onGoToPresentation?.();
                }
              }}
              className="flex items-center gap-2 px-3.5 py-2 rounded-2xl text-xs font-semibold liquid-glass-btn text-[#181A1F] dark:text-[#F1F3F5] group cursor-pointer"
            >
              <span
                className="w-5 h-5 rounded-md flex items-center justify-center text-white shadow-xs"
                style={{ backgroundColor: theme.accentColor }}
              >
                <Search className="w-3 h-3" />
              </span>
              <span>{isFr ? 'Chercher dans l’OCR · MaXi-Ai' : 'Search OCR · MaXi-Ai'}</span>
              <ArrowRight className="w-3 h-3 text-[#6B7280] group-hover:translate-x-0.5 transition-transform" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setShowGaindeChallenge((prev) => {
                const next = !prev;
                if (next) {
                  setTimeout(() => {
                    document.getElementById('gainde-challenge-card')?.scrollIntoView({ behavior: 'smooth' });
                  }, 60);
                }
                return next;
              });
            }}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-2xl text-xs font-bold border shadow-sm transition-all group cursor-pointer backdrop-blur-md ${
              showGaindeChallenge
                ? 'bg-amber-600/90 text-white border-amber-400/50'
                : 'bg-amber-500/14 border-amber-400/40 text-amber-900 dark:text-amber-200 hover:bg-amber-500/22'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            <span>{isFr ? 'Défi Gaindé (Jeu)' : 'Gaindé Challenge'}</span>
          </button>
        </div>
      </div>

      {/* Fun Interactive Gaindé Mini-Game (Speed Match & Surprise Draw from real notebook) */}
      {showGaindeChallenge && (
        <GaindeChallengeCard
          sheet={sheet}
          language={language}
          accentColor={theme.accentColor}
          onClose={() => setShowGaindeChallenge(false)}
        />
      )}

      {/* Local Original Images Gallery if attached to sheet */}
      {sheet.savedImages && sheet.savedImages.length > 0 && (
        <div className="liquid-glass-card p-4 sm:p-5 rounded-[26px] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-[#4B5563] dark:text-[#CBD5E1] flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-[#2F5D50] dark:text-[#7FC4AF]" />
              <span>{isFr ? "Photos originales du cahier de cours (Stockées en local) :" : "Original notebook photos (Stored locally):"}</span>
            </h3>
            <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#9CA3AF]">
              {sheet.savedImages.length} {isFr ? "photos" : "photos"}
            </span>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
            {sheet.savedImages.map((img, idx) => {
              const src = img.data.startsWith('data:')
                ? img.data
                : `data:${img.mimeType || 'image/jpeg'};base64,${img.data}`;

              return (
                <div
                  key={idx}
                  onClick={() => setLightboxImg(src)}
                  className="relative group h-24 rounded-2xl overflow-hidden border border-white/60 dark:border-white/15 bg-black/5 cursor-pointer shadow-xs hover:scale-[1.02] transition-all"
                >
                  <img src={src} alt={`Photo ${idx + 1}`} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                    <Maximize2 className="w-4 h-4" />
                  </div>
                  <span className="absolute bottom-1 right-1 text-[9px] font-mono bg-black/65 backdrop-blur-md text-white px-1.5 py-0.5 rounded-md">
                    #{idx + 1}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Grid of Core Pedagogical Sections */}
      <div className="space-y-6">
        {/* Section 01: Tension et prémisse */}
        <section className="liquid-glass-card rounded-[26px] p-6 print-break-inside-avoid">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-serif text-lg font-bold text-[#181A1F] dark:text-[#F1F3F5] flex items-center gap-2">
              <span className="font-mono text-xs text-[#6B7280] dark:text-[#9CA3AF] font-normal">01.</span>
              <span>{isFr ? "Tension et prémisse" : "Premise and tension"}</span>
            </h2>
            <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#9CA3AF]">
              {isFr ? "Le problème de départ" : "Initial problem"}
            </span>
          </div>
          <p className="text-sm leading-relaxed text-[#374151] dark:text-[#D1D5DB]">
            {sheet.tension}
          </p>
        </section>

        {/* Section 02: Noyau conceptuel (Highlighted & Bold) */}
        <section className="liquid-glass-dynamic rounded-[26px] p-6 print-break-inside-avoid">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-serif text-lg font-bold text-[#181A1F] dark:text-[#F1F3F5] flex items-center gap-2">
              <span className="font-mono text-xs text-amber-700 dark:text-amber-400 font-bold">02.</span>
              <span>{isFr ? "Noyau conceptuel (Mis en valeur · En gras)" : "Core concept (Highlighted · Bold)"}</span>
            </h2>
            <span className="text-[11px] font-mono font-bold text-amber-800 dark:text-amber-300">
              {isFr ? "Définition essentielle du prof" : "Essential teacher definition"}
            </span>
          </div>
          <div className="p-4 rounded-2xl bg-amber-500/12 dark:bg-amber-400/12 backdrop-blur-md border border-amber-500/35 dark:border-amber-400/25 text-sm leading-relaxed font-bold text-amber-950 dark:text-amber-100">
            <p>{sheet.noyau}</p>
          </div>
        </section>

        {/* Section 02-A: Définitions du cahier (Maximum extrait · Couleurs variées · Tout en gras) */}
        {displayDefinitions.length > 0 && (
          <section className="liquid-glass-card rounded-[26px] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/50 dark:border-white/10">
              <h2 className="font-serif text-lg font-bold text-[#1E1E1C] dark:text-[#ECEBE6] flex items-center gap-2">
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-blue-700 text-white font-bold">02-A</span>
                <span>
                  {isFr
                    ? "Définitions du cahier mises en valeur (Tout en gras)"
                    : "Highlighted Notebook Definitions (All Bold)"}
                </span>
              </h2>
              <span className="text-xs font-mono font-bold text-blue-800 dark:text-blue-300">
                {displayDefinitions.length} {isFr ? "définition(s) extraite(s)" : "extracted definition(s)"}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3.5">
              {displayDefinitions.map((def, idx) => {
                const pal = DEF_CARD_THEMES[idx % DEF_CARD_THEMES.length];
                return (
                  <div
                    key={`${def.terme}-${idx}`}
                    className={`p-4 rounded-xl shadow-xs space-y-2 print-break-inside-avoid ${pal.container}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className={`inline-block px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wide ${pal.badge}`}>
                        #{idx + 1} · {def.terme}
                      </span>
                    </div>
                    <p className={`text-sm leading-relaxed font-bold ${pal.body}`}>
                      {def.definition}
                    </p>
                    {def.remarque_prof && (
                      <p className={`text-xs font-bold leading-relaxed pt-1 border-t border-black/10 dark:border-white/10 ${pal.note}`}>
                        {isFr ? "Précision du prof :" : "Professor note:"} {def.remarque_prof}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Dedicated Section: Explication Intégrale & Approfondie du Cours */}
        {sheet.cours_detaille && (
          <section className="liquid-glass-card rounded-[26px] p-6 print-break-inside-avoid space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-white/45 dark:border-white/10">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#2F5D50] dark:text-[#7FC4AF]" />
                <h2 className="font-serif text-lg font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                  {isFr ? "Explication intégrale & approfondie du cours" : "In-depth unabridged course breakdown"}
                </h2>
              </div>
              <span className="text-[11px] font-mono text-[#8C8B82] bg-[#FAF9F5] dark:bg-[#1A1A18] px-2 py-0.5 rounded border border-[#E7E5DC] dark:border-[#2D2D29]">
                {isFr ? "100% fidèle au cahier · Aucun passage omis" : "100% faithful to notes · No omissions"}
              </span>
            </div>

            <div className="text-sm leading-relaxed text-[#33332E] dark:text-[#D5D3CA] space-y-2.5 font-serif">
              {parseNotebookLines(sheet.cours_detaille).map((line, idx) => {
                if (!line.raw.trim()) return <div key={idx} className="h-1" />;
                if (line.kind === 'roman' && line.marker && line.title) {
                  return (
                    <div
                      key={idx}
                      className="mt-4 mb-1.5 p-3 rounded-xl bg-indigo-100/90 dark:bg-indigo-950/55 border-2 border-indigo-400 dark:border-indigo-700 flex flex-wrap items-baseline gap-2.5 font-sans"
                    >
                      <span className="px-2.5 py-0.5 rounded-md bg-indigo-700 dark:bg-indigo-600 text-white font-mono text-xs font-bold shrink-0">
                        {line.marker}
                      </span>
                      <span className="text-sm sm:text-base font-bold text-indigo-950 dark:text-indigo-100">
                        {line.title}
                      </span>
                    </div>
                  );
                }
                if (line.kind === 'arabic' && line.marker && line.title) {
                  return (
                    <div
                      key={idx}
                      className="mt-2.5 mb-1 p-2.5 rounded-xl bg-teal-100/85 dark:bg-teal-950/50 border border-teal-400 dark:border-teal-700 flex flex-wrap items-baseline gap-2 font-sans"
                    >
                      <span className="px-2 py-0.5 rounded-md bg-teal-700 dark:bg-teal-600 text-white font-mono text-xs font-bold shrink-0">
                        {line.marker}
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-teal-950 dark:text-teal-100">
                        {line.title}
                      </span>
                    </div>
                  );
                }
                if (line.kind === 'lot') {
                  return (
                    <div
                      key={idx}
                      className="my-3 py-1.5 px-3 rounded-lg bg-[#FAF7F0] dark:bg-[#1A1A18] border border-[#E7E5DC] dark:border-[#2D2D29] text-[11px] font-mono font-bold uppercase tracking-wider text-[#66665F] dark:text-[#A3A29B]"
                    >
                      {line.title || line.raw}
                    </div>
                  );
                }
                return <p key={idx}>{line.raw}</p>;
              })}
            </div>
          </section>
        )}

        {/* Section 03: Mécanisme & Flux */}
        <section className="liquid-glass-card rounded-[26px] p-6 print-break-inside-avoid">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-serif text-lg font-bold text-[#181A1F] dark:text-[#F1F3F5] flex items-center gap-2">
              <span className="font-mono text-xs text-[#6B7280] dark:text-[#9CA3AF] font-normal">03.</span>
              <span>{isFr ? "Mécanisme & Flux" : "Mechanism & Flow"}</span>
            </h2>
            <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#9CA3AF]">
              {isFr ? "Étapes logiques & calculs" : "Steps and formulas"}
            </span>
          </div>
          <div className="leading-relaxed text-[#374151] dark:text-[#D1D5DB] space-y-2 font-mono text-xs liquid-glass-surface p-4 rounded-2xl">
            {parseNotebookLines(sheet.mecanisme).map((line, idx) => {
              if (!line.raw.trim()) return <div key={idx} className="h-1" />;
              if (line.kind === 'roman' && line.marker && line.title) {
                return (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl bg-indigo-500/12 dark:bg-indigo-400/12 border border-indigo-400/35 flex flex-wrap items-baseline gap-2"
                  >
                    <span className="px-2 py-0.5 rounded bg-indigo-700 text-white font-bold">
                      {line.marker}
                    </span>
                    <span className="font-bold text-indigo-950 dark:text-indigo-100">
                      {line.title}
                    </span>
                  </div>
                );
              }
              if (line.kind === 'arabic' && line.marker && line.title) {
                return (
                  <div
                    key={idx}
                    className="p-2 rounded-xl bg-amber-500/12 dark:bg-amber-400/12 border border-amber-400/35 flex flex-wrap items-baseline gap-2"
                  >
                    <span className="px-2 py-0.5 rounded bg-amber-700 text-white font-bold">
                      {line.marker}
                    </span>
                    <span className="font-bold text-amber-950 dark:text-amber-100">
                      {line.title}
                    </span>
                  </div>
                );
              }
              return <p key={idx}>{line.raw}</p>;
            })}
          </div>
        </section>

        {/* Section 04 & 05 in 2-Column Split */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Section 04: Pourquoi & Finalité */}
          <section className="liquid-glass-card rounded-[26px] p-6 print-break-inside-avoid">
            <h2 className="font-serif text-base font-bold text-[#181A1F] dark:text-[#F1F3F5] flex items-center gap-2 mb-3">
              <span className="font-mono text-xs text-[#6B7280] dark:text-[#9CA3AF] font-normal">04.</span>
              <span>{isFr ? "Pourquoi et finalité" : "Purpose and rationale"}</span>
            </h2>
            <p className="text-sm leading-relaxed text-[#374151] dark:text-[#D1D5DB]">
              {sheet.finalite}
            </p>
          </section>

          {/* Section 05: Limites */}
          <section className="liquid-glass-card rounded-[26px] p-6 print-break-inside-avoid">
            <h2 className="font-serif text-base font-bold text-[#181A1F] dark:text-[#F1F3F5] flex items-center gap-2 mb-3">
              <span className="font-mono text-xs text-[#6B7280] dark:text-[#9CA3AF] font-normal">05.</span>
              <span>{isFr ? "Limites du modèle" : "Model limits"}</span>
            </h2>
            <p className="text-sm leading-relaxed text-[#374151] dark:text-[#D1D5DB]">
              {sheet.limites}
            </p>
          </section>
        </div>

        {/* Section 06: Spécificité matière */}
        {sheet.specifique && sheet.specifique.items?.length > 0 && (
          <section className="liquid-glass-card rounded-[26px] p-6 print-break-inside-avoid">
            <div className="flex items-center gap-2 mb-3">
              <FileSpreadsheet className="w-4 h-4" style={{ color: theme.accentColor }} />
              <h2 className="font-serif text-base font-bold text-[#181A1F] dark:text-[#F1F3F5]">
                <span className="font-mono text-xs text-[#6B7280] dark:text-[#9CA3AF] font-normal mr-2">06.</span>
                <span>{sheet.specifique.label}</span>
              </h2>
            </div>
            <ul className="space-y-2 text-sm text-[#374151] dark:text-[#D1D5DB]">
              {sheet.specifique.items.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="w-1.5 h-1.5 rounded-full mt-2 shrink-0" style={{ backgroundColor: theme.accentColor }} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Section 07 & 08: Pièges d'examen (Cours vs Hors Cours) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Section 07: Pièges du cours */}
          <section className="liquid-glass-card bg-amber-500/8 dark:bg-amber-950/20 rounded-[26px] p-6 print-break-inside-avoid">
            <div className="flex items-center gap-2 mb-3 text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <h2 className="font-serif text-base font-bold">
                {isFr ? "07. Pièges d'examen (tirés du cours)" : "07. Exam traps (from course notes)"}
              </h2>
            </div>
            <div className="space-y-3">
              {sheet.pieges_cours?.map((trap, idx) => (
                <div key={idx} className="liquid-glass-surface p-3.5 rounded-2xl">
                  <p className="text-xs font-bold text-amber-900 dark:text-amber-200 mb-1">
                    ⚠️ {trap.piege}
                  </p>
                  <p className="text-xs text-[#4B5563] dark:text-[#CBD5E1] leading-relaxed">
                    {trap.pourquoi}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Section 08: Pièges hors cours */}
          <section className="liquid-glass-card rounded-[26px] p-6 print-break-inside-avoid">
            <div className="flex items-center gap-2 mb-3 text-[#4B5563] dark:text-[#CBD5E1]">
              <HelpCircle className="w-4 h-4 shrink-0" />
              <h2 className="font-serif text-base font-bold">
                {isFr ? "08. Pièges classiques hors cours" : "08. External pitfalls (verify with teacher)"}
              </h2>
            </div>
            <div className="space-y-3">
              {sheet.pieges_hors_cours?.length ? (
                sheet.pieges_hors_cours.map((trap, idx) => (
                  <div key={idx} className="liquid-glass-surface p-3.5 rounded-2xl">
                    <p className="text-xs font-bold text-[#181A1F] dark:text-[#F1F3F5] mb-1">
                      {trap.piege}
                    </p>
                    <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF] leading-relaxed">
                      {trap.pourquoi}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-[#6B7280] italic">
                  {isFr ? "Aucun piège extérieur majeur identifié pour ce module." : "No external pitfalls identified."}
                </p>
              )}
            </div>
          </section>
        </div>

        {/* Section 09: Cas pratique avec explication étape par étape */}
        {sheet.cas_pratique && (
          <section className="liquid-glass-card rounded-[26px] p-6 print-break-inside-avoid space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-bold text-[#181A1F] dark:text-[#F1F3F5] flex items-center gap-2">
                <span className="font-mono text-xs text-[#6B7280] font-normal">09.</span>
                <span>{isFr ? "Cas pratique d'application (Décortiqué pas à pas)" : "Worked case study (Step-by-step)"}</span>
              </h2>
              <span className="text-[11px] font-mono text-[#6B7280]">
                {isFr ? "Entraînement direct" : "Hands-on exercise"}
              </span>
            </div>

            <div className="p-4 rounded-2xl liquid-glass-surface text-sm text-[#181A1F] dark:text-[#F1F3F5] leading-relaxed">
              <p className="font-semibold text-xs text-[#6B7280] mb-1">
                {isFr ? "ÉNONCÉ :" : "PROBLEM STATEMENT:"}
              </p>
              <p className="whitespace-pre-line">{sheet.cas_pratique.enonce}</p>
            </div>

            <div className="no-print">
              <button
                type="button"
                onClick={() => setShowCaseSolution(!showCaseSolution)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white transition-all shadow-sm active:scale-95 cursor-pointer"
                style={{ backgroundColor: theme.accentColor }}
              >
                {showCaseSolution ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showCaseSolution ? (isFr ? "Masquer la correction" : "Hide solution") : (isFr ? "Voir la correction détaillée" : "Show detailed solution")}</span>
              </button>
            </div>

            {/* Solution Display (always visible in print) */}
            <div className={`space-y-4 transition-all ${
              showCaseSolution ? 'block' : 'hidden print:block'
            }`}>
              {sheet.cas_pratique.etapes && sheet.cas_pratique.etapes.length > 0 ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-emerald-800 dark:text-emerald-300 pb-1 border-b border-emerald-200 dark:border-emerald-900/50">
                    <span className="flex items-center gap-1.5">
                      <CheckCircle className="w-4 h-4" />
                      <span>{isFr ? "CORRECTION DÉTAILLÉE ÉTAPE PAR ÉTAPE (100% CONFORME AU COURS) :" : "DETAILED STEP-BY-STEP SOLUTION (100% COURSE FAITHFUL):"}</span>
                    </span>
                    <span className="font-mono text-[11px] text-[#78776F]">
                      {sheet.cas_pratique.etapes.length} {isFr ? "étapes décortiquées" : "steps detailed"}
                    </span>
                  </div>

                  {sheet.cas_pratique.etapes.map((step, sIdx) => (
                    <div
                      key={sIdx}
                      className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-3"
                    >
                      {/* Step Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
                            style={{ backgroundColor: theme.accentColor }}
                          >
                            {step.numero || sIdx + 1}
                          </span>
                          <h3 className="text-xs sm:text-sm font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                            {step.titre}
                          </h3>
                        </div>
                        {step.resultat && (
                          <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-white dark:bg-black/40 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300">
                            {step.resultat}
                          </span>
                        )}
                      </div>

                      {/* Formula / Rule */}
                      {step.formule_ou_principe && (
                        <div className="p-2.5 rounded-lg bg-white dark:bg-[#1A1A18] border border-[#E7E5DC] dark:border-[#2D2D29] text-xs">
                          <span className="text-[10px] font-mono uppercase text-[#8C8B82] block mb-0.5">
                            {isFr ? "Formule / Règle exacte du prof :" : "Exact teacher formula / rule:"}
                          </span>
                          <p className="font-mono text-xs font-semibold text-[#1E1E1C] dark:text-[#ECEBE6]">
                            {step.formule_ou_principe}
                          </p>
                        </div>
                      )}

                      {/* Explanation of where numbers come from */}
                      {step.d_ou_vient_chaque_chiffre && (
                        <div className="text-xs text-[#55554F] dark:text-[#B5B4AC] leading-relaxed">
                          <strong className="text-emerald-900 dark:text-emerald-200 block mb-0.5">
                            {isFr ? "🔍 D'où vient chaque chiffre dans l'énoncé :" : "🔍 Origin of each figure in the problem:"}
                          </strong>
                          <p>{step.d_ou_vient_chaque_chiffre}</p>
                        </div>
                      )}

                      {/* Detailed calculation */}
                      {step.calcul_detaille && (
                        <div className="p-2.5 rounded-lg bg-[#FAF9F5] dark:bg-black/30 border border-dashed border-emerald-300 dark:border-emerald-900 font-mono text-xs text-[#1E1E1C] dark:text-[#ECEBE6] leading-relaxed">
                          <span className="text-[10px] font-mono uppercase text-[#8C8B82] block mb-0.5">
                            {isFr ? "Calcul posé étape par étape :" : "Step-by-step arithmetic:"}
                          </span>
                          <p className="whitespace-pre-line">{step.calcul_detaille}</p>
                        </div>
                      )}

                      {/* Teacher's expected conclusion / interpretation */}
                      {step.interpretation_du_prof && (
                        <div className="p-2.5 rounded-lg bg-emerald-100/60 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs text-emerald-950 dark:text-emerald-100 leading-relaxed">
                          <strong className="block mb-0.5 font-bold">
                            {isFr ? "✍️ Interprétation exigée par le prof pour le barème :" : "✍️ Interpretation expected by the teacher for full marks:"}
                          </strong>
                          <p>{step.interpretation_du_prof}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 text-sm leading-relaxed">
                  <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold text-xs mb-2">
                    <CheckCircle className="w-4 h-4" />
                    <span>{isFr ? "CORRECTION PAS À PAS :" : "STEP-BY-STEP SOLUTION:"}</span>
                  </div>
                  <p className="text-xs text-[#2A2A26] dark:text-[#E2E1DA] whitespace-pre-line font-mono leading-relaxed">
                    {sheet.cas_pratique.correction}
                  </p>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Section 10: Questions pour te tester */}
        {sheet.questions && sheet.questions.length > 0 && (
          <section className="liquid-glass-card rounded-[26px] p-6 print-break-inside-avoid space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-bold text-[#181A1F] dark:text-[#F1F3F5] flex items-center gap-2">
                <span className="font-mono text-xs text-[#6B7280] font-normal">10.</span>
                <span>{isFr ? "Questions de réflexion active" : "Test yourself questions"}</span>
              </h2>
              <span className="text-[11px] font-mono text-[#6B7280]">
                {sheet.questions.length} {isFr ? "questions" : "questions"}
              </span>
            </div>

            <div className="space-y-3">
              {sheet.questions.map((item, idx) => {
                const isOpen = revealedQuestions[idx] || false;
                return (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl liquid-glass-surface transition-all"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <span className="font-mono text-xs font-bold text-[#6B7280] shrink-0 mt-0.5">
                          Q{idx + 1}.
                        </span>
                        <p className="text-xs font-semibold text-[#181A1F] dark:text-[#F1F3F5]">
                          {item.q}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleQuestion(idx)}
                        className="text-xs font-semibold px-2.5 py-1 rounded-xl liquid-glass-btn shrink-0 no-print cursor-pointer"
                      >
                        {isOpen ? (isFr ? "Masquer" : "Hide") : (isFr ? "Réponse" : "Answer")}
                      </button>
                    </div>

                    <div className={`mt-3 pt-3 border-t border-white/40 dark:border-white/10 text-xs text-[#374151] dark:text-[#D1D5DB] leading-relaxed transition-all ${
                      isOpen ? 'block' : 'hidden print:block'
                    }`}>
                      <strong className="text-emerald-700 dark:text-emerald-400 block mb-1">
                        {isFr ? "Raisonnement attendu :" : "Expected answer:"}
                      </strong>
                      <p>{item.a}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Section 11: Manques / Illisibilité dans les notes */}
        {sheet.manque && sheet.manque.length > 0 && (
          <section className="liquid-glass-card rounded-[26px] p-6 print-break-inside-avoid">
            <h2 className="font-serif text-base font-bold text-[#4B5563] dark:text-[#CBD5E1] flex items-center gap-2 mb-2">
              <span className="font-mono text-xs font-normal">11.</span>
              <span>{isFr ? "Points à vérifier ou illisibles dans tes notes" : "Missing or unreadable parts in your notes"}</span>
            </h2>
            <ul className="space-y-1.5 text-xs text-[#4B5563] dark:text-[#9CA3AF]">
              {sheet.manque.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-amber-500 font-bold shrink-0">?</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

      </div>

      {/* Lightbox for Zooming Course Photo */}
      {lightboxImg && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xl flex items-center justify-center p-4 cursor-pointer"
          onClick={() => setLightboxImg(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] liquid-glass-card rounded-[26px] overflow-hidden shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3 border-b border-white/45 dark:border-white/10 flex items-center justify-between bg-white/40 dark:bg-white/5">
              <span className="text-xs font-mono font-semibold text-[#181A1F] dark:text-[#F1F3F5]">
                {sheet.title} · {isFr ? "Photo originale du cours" : "Original notebook photo"}
              </span>
              <button
                type="button"
                onClick={() => setLightboxImg(null)}
                className="p-1.5 rounded-xl liquid-glass-btn text-[#6B7280] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2 overflow-auto max-h-[80vh] flex items-center justify-center bg-black/5">
              <img src={lightboxImg} alt="Course Photo Zoom" className="max-h-[75vh] w-auto object-contain rounded-xl shadow-sm" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

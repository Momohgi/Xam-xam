import React from 'react';
import { ActiveTab } from '../types/sheet';
import { Sparkles, Layers, CheckCircle2, Globe, FolderOpen, Plus, Sun, Moon, Compass, Presentation } from 'lucide-react';
import { SenegalFlagBadge } from './SenegalFlagBadge';

interface HeaderProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  language: 'fr' | 'en';
  setLanguage: (lang: 'fr' | 'en') => void;
  themeMode: 'light' | 'dark';
  onToggleTheme: () => void;
  savedCount: number;
  onNewSheetClick: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  language,
  setLanguage,
  themeMode,
  onToggleTheme,
  savedCount,
  onNewSheetClick,
}) => {
  const isFr = language === 'fr';

  return (
    <header className="sticky top-0 z-40 liquid-glass-header no-print">
      {/* Authentic Senegalese National Flag Banner (Green, Yellow with Green Star, Red) */}
      <div className="w-full h-2 flex items-stretch relative overflow-hidden shadow-xs">
        <div className="w-1/3 bg-[#166534]" />
        <div className="w-1/3 bg-[#FACC15] flex items-center justify-center relative">
          <svg className="w-3 h-3 text-[#166534]" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
          </svg>
        </div>
        <div className="w-1/3 bg-[#DC2626]" />
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-6">
        {/* Zone 1: Brand Wordmark with Gaindé (Lion of Teranga) & Flag */}
        <button
          onClick={onNewSheetClick}
          className="text-left flex items-center gap-2.5 group whitespace-nowrap shrink-0 focus:outline-none cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl overflow-hidden border border-[#166534]/20 shadow-xs shrink-0 group-hover:scale-105 transition-transform bg-[#AFD0C5]">
            <img src="/gainde-icon-192x192.png" alt="Fiche Intelligente" className="w-full h-full object-cover" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-serif text-lg sm:text-xl font-bold tracking-tight text-[#1E1E1C] dark:text-[#ECEBE6]">
                Fiche Intelligente
              </span>
              <span className="text-[11px] font-mono font-bold tracking-wide px-1.5 py-0.5 rounded bg-[#FACC15]/25 text-[#166534] dark:text-[#FACC15] border border-[#166534]/20 dark:border-[#FACC15]/30">
                M'Sy
              </span>
              <SenegalFlagBadge className="w-4 h-3 hidden sm:inline-block" />
            </div>
            <div className="hidden sm:flex items-center gap-1.5 text-[10px] font-mono text-[#166534] dark:text-[#86EFAC] font-semibold">
              <span className="text-[#EAB308]">★</span>
              <span>Gaindé</span>
              <span>·</span>
              <span>Xam-Xam & Teranga</span>
            </div>
          </div>
        </button>

        {/* Zone 2: Navigation Links (Desktop) */}
        <nav className="hidden md:flex items-center gap-4 text-xs lg:text-sm font-medium">
          <button
            onClick={() => setActiveTab('sheet')}
            className={`flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer ${
              activeTab === 'sheet'
                ? 'text-[#166534] dark:text-[#86EFAC] font-bold border-b-2 border-[#166534] dark:border-[#86EFAC]'
                : 'text-[#66665F] dark:text-[#A3A29B] hover:text-[#1E1E1C] dark:hover:text-[#ECEBE6]'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>{isFr ? "Fiche" : "Sheet"}</span>
          </button>

          <button
            onClick={() => setActiveTab('presentation')}
            className={`flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer ${
              activeTab === 'presentation'
                ? 'text-[#166534] dark:text-[#86EFAC] font-bold border-b-2 border-[#166534] dark:border-[#86EFAC]'
                : 'text-[#66665F] dark:text-[#A3A29B] hover:text-[#1E1E1C] dark:hover:text-[#ECEBE6]'
            }`}
          >
            <Presentation className="w-4 h-4" />
            <span>MaXi-Ai</span>
          </button>

          <button
            onClick={() => setActiveTab('chapters')}
            className={`flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer ${
              activeTab === 'chapters'
                ? 'text-[#166534] dark:text-[#86EFAC] font-bold border-b-2 border-[#166534] dark:border-[#86EFAC]'
                : 'text-[#1E1E1C] dark:text-[#ECEBE6] hover:text-[#166534] font-semibold'
            }`}
          >
            <FolderOpen className="w-4 h-4 text-[#166534] dark:text-[#86EFAC]" />
            <span>{isFr ? "Chapitres" : "Chapters"}</span>
            {savedCount > 0 && (
              <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-[#166534]/10 text-[#166534] dark:bg-[#86EFAC]/20 dark:text-[#86EFAC] font-semibold tabular-nums">
                {savedCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('flashcards')}
            className={`flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer ${
              activeTab === 'flashcards'
                ? 'text-[#166534] dark:text-[#86EFAC] font-bold border-b-2 border-[#166534] dark:border-[#86EFAC]'
                : 'text-[#66665F] dark:text-[#A3A29B] hover:text-[#1E1E1C] dark:hover:text-[#ECEBE6]'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Flashcards</span>
          </button>

          <button
            onClick={() => setActiveTab('study')}
            className={`flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer ${
              activeTab === 'study'
                ? 'text-[#166534] dark:text-[#86EFAC] font-bold border-b-2 border-[#166534] dark:border-[#86EFAC]'
                : 'text-[#66665F] dark:text-[#A3A29B] hover:text-[#1E1E1C] dark:hover:text-[#ECEBE6]'
            }`}
          >
            <Compass className="w-4 h-4" />
            <span>SQ3R · Bloom</span>
          </button>

          <button
            onClick={() => setActiveTab('quiz')}
            className={`flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer ${
              activeTab === 'quiz'
                ? 'text-[#166534] dark:text-[#86EFAC] font-bold border-b-2 border-[#166534] dark:border-[#86EFAC]'
                : 'text-[#66665F] dark:text-[#A3A29B] hover:text-[#1E1E1C] dark:hover:text-[#ECEBE6]'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{isFr ? "Problèmes" : "Practice"}</span>
          </button>
        </nav>

        {/* Zone 3: Primary Action & Controls */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">

          <button
            type="button"
            onClick={onToggleTheme}
            className="flex items-center justify-center p-1.5 sm:px-2.5 sm:py-1.5 text-xs font-semibold rounded-xl liquid-glass-btn text-[#374151] dark:text-[#FACC15] whitespace-nowrap shrink-0 cursor-pointer"
            title={
              themeMode === 'dark'
                ? isFr
                  ? 'Passer en mode clair'
                  : 'Switch to light mode'
                : isFr
                ? 'Passer en mode sombre'
                : 'Switch to dark mode'
            }
            aria-label={
              themeMode === 'dark'
                ? isFr
                  ? 'Passer en mode clair'
                  : 'Switch to light mode'
                : isFr
                ? 'Passer en mode sombre'
                : 'Switch to dark mode'
            }
          >
            {themeMode === 'dark' ? (
              <Sun className="w-4 h-4 text-[#FACC15]" />
            ) : (
              <Moon className="w-4 h-4 text-[#166534]" />
            )}
          </button>

          <button
            onClick={() => setLanguage(language === 'fr' ? 'en' : 'fr')}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-xl liquid-glass-btn text-[#374151] dark:text-[#D1D5DB] whitespace-nowrap shrink-0 cursor-pointer"
            title={isFr ? "Changer la langue (FR/EN)" : "Switch language (FR/EN)"}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{language.toUpperCase()}</span>
          </button>

          <button
            onClick={onNewSheetClick}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-[#166534]/92 hover:bg-[#14532D] text-white transition-all shadow-sm active:scale-95 whitespace-nowrap shrink-0 cursor-pointer ring-1 ring-white/25 backdrop-blur-md"
          >
            <Plus className="w-3.5 h-3.5 text-[#EAB308]" />
            <span>{isFr ? "Nouveau cours" : "New notes"}</span>
          </button>
        </div>
      </div>

      {/* Mobile Horizontal Navigation Bar */}
      <div className="flex md:hidden items-center justify-start gap-2 px-4 py-2 border-t border-white/50 dark:border-white/10 overflow-x-auto text-xs font-medium bg-white/35 dark:bg-black/20 backdrop-blur-md">
        <button
          onClick={() => setActiveTab('sheet')}
          className={`flex items-center gap-1 px-3 py-1 rounded-lg whitespace-nowrap shrink-0 ${
            activeTab === 'sheet'
              ? 'bg-[#166534] text-white font-semibold'
              : 'text-[#66665F] dark:text-[#A3A29B]'
          }`}
        >
          <Sparkles className="w-3 h-3 text-[#EAB308]" />
          <span>{isFr ? "Fiche" : "Sheet"}</span>
        </button>

        <button
          onClick={() => setActiveTab('presentation')}
          className={`flex items-center gap-1 px-3 py-1 rounded-lg whitespace-nowrap shrink-0 ${
            activeTab === 'presentation'
              ? 'bg-[#166534] text-white font-semibold'
              : 'text-[#66665F] dark:text-[#A3A29B]'
          }`}
        >
          <Presentation className="w-3 h-3" />
          <span>MaXi-Ai</span>
        </button>

        <button
          onClick={() => setActiveTab('chapters')}
          className={`flex items-center gap-1 px-3 py-1 rounded-lg whitespace-nowrap shrink-0 ${
            activeTab === 'chapters'
              ? 'bg-[#166534] text-white font-semibold'
              : 'text-[#1E1E1C] dark:text-[#ECEBE6] font-semibold bg-[#166534]/10'
          }`}
        >
          <FolderOpen className="w-3 h-3 text-[#166534] dark:text-[#86EFAC]" />
          <span>{isFr ? "Mes Chapitres" : "Chapters"}</span>
          {savedCount > 0 && <span className="font-mono text-[10px]">({savedCount})</span>}
        </button>

        <button
          onClick={() => setActiveTab('flashcards')}
          className={`flex items-center gap-1 px-3 py-1 rounded-lg whitespace-nowrap shrink-0 ${
            activeTab === 'flashcards'
              ? 'bg-[#166534] text-white font-semibold'
              : 'text-[#66665F] dark:text-[#A3A29B]'
          }`}
        >
          <Layers className="w-3 h-3" />
          <span>Flashcards</span>
        </button>

        <button
          onClick={() => setActiveTab('study')}
          className={`flex items-center gap-1 px-3 py-1 rounded-lg whitespace-nowrap shrink-0 ${
            activeTab === 'study'
              ? 'bg-[#166534] text-white font-semibold'
              : 'text-[#66665F] dark:text-[#A3A29B]'
          }`}
        >
          <Compass className="w-3 h-3" />
          <span>SQ3R · Bloom</span>
        </button>

        <button
          onClick={() => setActiveTab('quiz')}
          className={`flex items-center gap-1 px-3 py-1 rounded-lg whitespace-nowrap shrink-0 ${
            activeTab === 'quiz'
              ? 'bg-[#166534] text-white font-semibold'
              : 'text-[#66665F] dark:text-[#A3A29B]'
          }`}
        >
          <CheckCircle2 className="w-3 h-3" />
          <span>{isFr ? "Problèmes" : "Practice"}</span>
        </button>
      </div>
    </header>
  );
};

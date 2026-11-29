import React from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { WifiOff, Database } from 'lucide-react';

interface OfflineIndicatorProps {
  language?: 'fr' | 'en';
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ language = 'fr' }) => {
  const isOnline = useOnlineStatus();
  const isFr = language === 'fr';

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-md z-50 flex items-center gap-3 rounded-xl bg-[#1C1917]/95 text-white px-4 py-3 shadow-2xl border border-amber-500/40 backdrop-blur-md animate-in fade-in slide-in-from-bottom-3 duration-200"
    >
      <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
        <WifiOff className="w-4 h-4" />
      </div>
      <div className="text-xs flex-1">
        <div className="font-semibold text-amber-300 flex items-center gap-1.5">
          <span>{isFr ? 'Mode Hors Ligne (PWA)' : 'Offline Mode (PWA)'}</span>
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
        </div>
        <p className="text-[11px] text-stone-300 mt-0.5 leading-tight flex items-center gap-1">
          <Database className="w-3 h-3 text-stone-400 shrink-0" />
          <span>
            {isFr
              ? 'Vos fiches, flashcards et quiz enregistrés restent 100% consultables.'
              : 'Your saved study sheets, flashcards, and quizzes remain accessible.'}
          </span>
        </p>
      </div>
    </div>
  );
};

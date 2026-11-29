import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Send,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { GeminiLiveTutorController, LIVE_VOICES } from '../hooks/useGeminiLiveTutor';
import { LiquidWaveCard } from './LiquidWaveCard';

interface GeminiLiveDockProps {
  liveTutor: GeminiLiveTutorController;
  sheetTitle: string;
  language: 'fr' | 'en';
}

export const GeminiLiveDock: React.FC<GeminiLiveDockProps> = ({
  liveTutor,
  sheetTitle,
  language,
}) => {
  const isFr = language === 'fr';
  const [isExpanded, setIsExpanded] = useState(true);
  const [textInput, setTextInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const {
    liveStatus,
    liveError,
    selectedVoice,
    setSelectedVoice,
    isMuted,
    toggleMute,
    liveTranscripts,
    activeFocus,
    isDockOpen,
    setIsDockOpen,
    recentToolActions,
    dismissToolAction,
    startLiveWithFocus,
    stopLiveSession,
    sendTextToLive,
    isLiveRunning,
  } = liveTutor;

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [liveTranscripts, isExpanded]);

  // Automatically expand if a tool action arrives or a specific study zone triggers Live
  useEffect(() => {
    if (isDockOpen) {
      setIsExpanded(true);
    }
  }, [isDockOpen, activeFocus?.area, activeFocus?.label]);

  const shouldRender = isDockOpen || isLiveRunning || recentToolActions.length > 0 || Boolean(liveError);
  if (!shouldRender) return null;

  const handleSubmitText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    if (sendTextToLive(textInput)) {
      setTextInput('');
    }
  };

  const statusBadgeText =
    liveStatus === 'connecting'
      ? isFr
        ? 'Connexion...'
        : 'Connecting...'
      : liveStatus === 'speaking'
      ? isFr
        ? 'Parle en direct'
        : 'Speaking live'
      : liveStatus === 'listening'
      ? isMuted
        ? isFr
          ? 'Micro coupé'
          : 'Muted'
        : isFr
        ? 'À l’écoute'
        : 'Listening'
      : liveStatus === 'error'
      ? isFr
        ? 'Interrompu'
        : 'Interrupted'
      : isFr
      ? 'Prêt'
      : 'Ready';

  return (
    <div className="fixed bottom-3 right-3 left-3 sm:left-auto sm:w-[390px] z-50 no-print">
      <div className="liquid-glass-card rounded-[26px] overflow-hidden">
        {/* Compact Persistent Header Bar (<= 15% mobile height when collapsed) */}
        <div className="px-4 py-2.5 bg-[#166534]/88 dark:bg-[#166534]/75 backdrop-blur-md border-b border-white/20 text-white flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
          >
            <span className="w-7 h-7 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
              {liveStatus === 'connecting' ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#FACC15]" />
              ) : liveStatus === 'speaking' ? (
                <Volume2 className="w-4 h-4 animate-pulse text-[#FACC15]" />
              ) : (
                <Radio className={`w-4 h-4 ${isLiveRunning ? 'animate-pulse text-[#FACC15]' : 'text-white/80'}`} />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold leading-tight">
                <span>Gemini Live</span>
                <span className="text-white/50">·</span>
                <span className="font-mono text-[10px] text-[#FACC15] truncate">
                  {statusBadgeText}
                </span>
              </div>
              <p className="text-[11px] text-white/80 truncate">
                {activeFocus?.label || sheetTitle}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            {isLiveRunning && (
              <>
                <button
                  type="button"
                  onClick={toggleMute}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    isMuted ? 'bg-amber-400 text-stone-950' : 'bg-white/15 hover:bg-white/25 text-white'
                  }`}
                  title={isMuted ? (isFr ? 'Réactiver micro' : 'Unmute') : isFr ? 'Couper micro' : 'Mute'}
                >
                  {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={stopLiveSession}
                  className="p-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                  title={isFr ? 'Terminer Gemini Live' : 'End Gemini Live'}
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              title={isExpanded ? (isFr ? 'Réduire' : 'Minimize') : isFr ? 'Déplier' : 'Expand'}
            >
              {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            </button>

            {!isLiveRunning && (
              <button
                type="button"
                onClick={() => setIsDockOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                title={isFr ? 'Fermer' : 'Close'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Live Tool Action Toasts (Real-time updates from Gemini Live back into app mastery state) */}
        {recentToolActions.length > 0 && (
          <div className="px-3 py-2 bg-emerald-50/90 dark:bg-emerald-950/40 border-b border-emerald-200 dark:border-emerald-900 space-y-1">
            {recentToolActions.slice(0, 2).map((toast) => (
              <div
                key={toast.id}
                className="flex items-center justify-between gap-2 text-[11px] font-semibold text-emerald-900 dark:text-emerald-200"
              >
                <span className="flex items-center gap-1.5 truncate">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="truncate">{toast.summary}</span>
                </span>
                <button
                  type="button"
                  onClick={() => dismissToolAction(toast.id)}
                  className="text-emerald-700/70 hover:text-emerald-950 dark:text-emerald-300 cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Expanded Body */}
        {isExpanded && (
          <div className="p-3.5 space-y-3">
            {liveError && (
              <div className="p-2.5 rounded-2xl bg-rose-500/12 border border-rose-400/35 text-[11px] text-rose-800 dark:text-rose-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{liveError}</span>
              </div>
            )}

            {isLiveRunning && (
              <LiquidWaveCard
                compact
                title="Gemini Live"
                subtitle={statusBadgeText}
                isActive={liveStatus === 'speaking' || liveStatus === 'listening'}
                transcript={
                  liveTranscripts.length > 0
                    ? liveTranscripts[liveTranscripts.length - 1]?.text
                    : undefined
                }
              />
            )}

            {!isLiveRunning && (
              <div className="flex items-center gap-2">
                <select
                  value={selectedVoice}
                  onChange={(e) => setSelectedVoice(e.target.value)}
                  className="flex-1 rounded-xl liquid-glass-surface px-2.5 py-2 text-xs text-[#181A1F] dark:text-[#F1F3F5] cursor-pointer"
                >
                  {LIVE_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => startLiveWithFocus(activeFocus)}
                  className="px-3.5 py-2 rounded-xl bg-[#166534]/90 hover:bg-[#14532D] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 ring-1 ring-white/25"
                >
                  <Mic className="w-3.5 h-3.5 text-[#FACC15]" />
                  <span>{isFr ? 'Parler' : 'Start'}</span>
                </button>
              </div>
            )}

            {liveTranscripts.length > 0 ? (
              <div
                ref={scrollRef}
                className="max-h-36 overflow-y-auto space-y-1.5 rounded-2xl liquid-glass-surface p-2.5"
              >
                {liveTranscripts.slice(-10).map((item) => (
                  <div
                    key={item.id}
                    className={`text-[11px] leading-relaxed ${
                      item.role === 'user'
                        ? 'text-[#166534] dark:text-[#86EFAC] font-semibold'
                        : 'text-[#181A1F] dark:text-[#F1F3F5]'
                    }`}
                  >
                    <span className="font-mono text-[9px] uppercase opacity-70 mr-1">
                      {item.role === 'user' ? (isFr ? 'Vous :' : 'You:') : 'Live :'}
                    </span>
                    <span>{item.text}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-2.5 rounded-2xl liquid-glass-surface text-[11px] text-[#4B5563] dark:text-[#CBD5E1] flex items-start gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[#166534] dark:text-[#86EFAC] shrink-0 mt-0.5" />
                <span>
                  {isFr
                    ? 'Gemini Live peut valider tes étapes SQ3R, paliers Bloom, lacunes, jours J+1..30 et ajouter des flashcards en direct pendant que tu parles.'
                    : 'Gemini Live can validate SQ3R recall, Bloom tiers, gaps, spaced days, and save flashcards live as you speak.'}
                </span>
              </div>
            )}

            {isLiveRunning && (
              <form onSubmit={handleSubmitText} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder={
                    isFr ? 'Envoyer un passage ou chiffre en direct...' : 'Send a passage or number live...'
                  }
                  className="flex-1 rounded-xl liquid-glass-surface px-3 py-1.5 text-xs text-[#181A1F] dark:text-[#F1F3F5] focus:outline-none focus:ring-1 focus:ring-[#166534]"
                />
                <button
                  type="submit"
                  disabled={!textInput.trim()}
                  className="p-2 rounded-xl bg-[#166534] hover:bg-[#14532D] disabled:opacity-50 text-white cursor-pointer shrink-0"
                  title={isFr ? 'Envoyer à Gemini Live' : 'Send to Live'}
                >
                  <Send className="w-3.5 h-3.5 text-[#FACC15]" />
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

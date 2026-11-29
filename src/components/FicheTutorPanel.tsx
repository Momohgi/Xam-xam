import React, { useState, useRef, useEffect, useCallback } from 'react';
import { LiveStudyFocusContext, StudySheet, TutorConversationEntry } from '../types/sheet';
import {
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Sparkles,
  BookOpen,
  Loader2,
  Trash2,
  Radio,
  Volume2,
  AlertCircle,
  FileDown,
  CheckCircle2,
} from 'lucide-react';
import { LionHeadIcon } from './LionHeadIcon';
import {
  GeminiLiveTutorController,
  LIVE_VOICES,
  buildSheetContextPayload,
} from '../hooks/useGeminiLiveTutor';

interface FicheTutorPanelProps {
  sheet: StudySheet;
  language: 'fr' | 'en';
  accentColor: string;
  requestedMode?: { mode: 'chat' | 'live'; nonce: number } | null;
  welcomePhase?: 'idle' | 'speaking' | 'spotlight';
  onDismissSpotlight?: () => void;
  onUpdateConversation?: (entries: TutorConversationEntry[]) => void;
  liveTutor: GeminiLiveTutorController;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}

export const FicheTutorPanel: React.FC<FicheTutorPanelProps> = ({
  sheet,
  language,
  accentColor,
  requestedMode,
  welcomePhase = 'idle',
  onDismissSpotlight,
  onUpdateConversation,
  liveTutor,
}) => {
  const isFr = language === 'fr';
  const [mode, setMode] = useState<'chat' | 'live'>('chat');

  useEffect(() => {
    if (requestedMode) {
      setMode(requestedMode.mode);
    }
  }, [requestedMode]);

  // --- Text Q&A Chat State (initialized from saved sheet conversation) ---
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    (sheet.tutor_conversation || [])
      .filter((e) => e.source === 'chat')
      .map((e) => ({ id: e.id, role: e.role, text: e.text, timestamp: e.timestamp }))
  );
  const [questionInput, setQuestionInput] = useState('');
  const [isStreamingChat, setIsStreamingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  const [liveTextPrompt, setLiveTextPrompt] = useState('');
  const liveScrollRef = useRef<HTMLDivElement>(null);
  const onUpdateConversationRef = useRef(onUpdateConversation);
  onUpdateConversationRef.current = onUpdateConversation;
  const sheetRef = useRef(sheet);
  sheetRef.current = sheet;

  const {
    liveStatus,
    liveError,
    selectedVoice,
    setSelectedVoice,
    isMuted,
    toggleMute,
    liveTranscripts,
    activeFocus,
    recentToolActions,
    startLiveWithFocus,
    stopLiveSession,
    sendTextToLive,
    clearLiveTranscripts,
    isLiveRunning,
  } = liveTutor;

  const persistChatMessages = useCallback((nextChat: ChatMessage[]) => {
    if (!onUpdateConversationRef.current) return;
    const existingLive = (sheetRef.current.tutor_conversation || []).filter(
      (e) => e.source === 'live'
    );
    const chatEntries: TutorConversationEntry[] = nextChat
      .filter((m) => m.text.trim().length > 0)
      .map((m) => ({
        id: m.id,
        role: m.role,
        source: 'chat' as const,
        text: m.text.trim(),
        timestamp: m.timestamp,
      }));
    const combined = [...chatEntries, ...existingLive].sort((a, b) => a.timestamp - b.timestamp);
    onUpdateConversationRef.current(combined);
  }, []);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    if (liveScrollRef.current) {
      liveScrollRef.current.scrollTop = liveScrollRef.current.scrollHeight;
    }
  }, [liveTranscripts]);

  // Reload saved chat conversation when switching to a different sheet ID
  useEffect(() => {
    setMessages(
      (sheet.tutor_conversation || [])
        .filter((e) => e.source === 'chat')
        .map((e) => ({ id: e.id, role: e.role, text: e.text, timestamp: e.timestamp }))
    );
    setChatError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet.id]);

  const handleStartPanelLive = () => {
    onDismissSpotlight?.();
    const sheetFocus: LiveStudyFocusContext = {
      area: 'sheet',
      label: isFr ? `Fiche · ${sheet.title}` : `Sheet · ${sheet.title}`,
    };
    startLiveWithFocus(sheetFocus, false);
  };

  const handleSendLiveText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveTextPrompt.trim()) return;
    if (sendTextToLive(liveTextPrompt)) {
      setLiveTextPrompt('');
    }
  };

  const handleAskQuestion = async (customQuestion?: string) => {
    const q = (customQuestion ?? questionInput).trim();
    if (!q || isStreamingChat) return;

    setChatError(null);
    setQuestionInput('');

    const now = Date.now();
    const userMsg: ChatMessage = {
      id: `user-${now}`,
      role: 'user',
      text: q,
      timestamp: now,
    };
    const modelMsgId = `model-${now + 1}`;
    const placeholderModelMsg: ChatMessage = {
      id: modelMsgId,
      role: 'model',
      text: '',
      timestamp: now + 1,
    };

    const historyPayload = messages.map((m) => ({
      role: m.role,
      text: m.text,
    }));

    const baseMessages = [...messages];
    const nextInitial = [...baseMessages, userMsg, placeholderModelMsg];
    setMessages(nextInitial);
    setIsStreamingChat(true);

    try {
      const response = await fetch('/api/ask-fiche', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          history: historyPayload,
          sheetContext: buildSheetContextPayload(sheet),
          language,
        }),
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.error || (isFr ? 'Erreur serveur.' : 'Server error.'));
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error(isFr ? 'Flux de réponse indisponible.' : 'Response stream unavailable.');
      }

      const decoder = new TextDecoder();
      let buffer = '';
      let accumulatedAnswer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const evt of events) {
          const line = evt.trim();
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          try {
            const parsed = JSON.parse(jsonStr);
            if (parsed.error) {
              throw new Error(parsed.error);
            }
            if (parsed.text) {
              accumulatedAnswer += parsed.text;
              setMessages((prev) =>
                prev.map((m) => (m.id === modelMsgId ? { ...m, text: m.text + parsed.text } : m))
              );
            }
          } catch (innerErr: any) {
            if (innerErr?.message && !jsonStr.startsWith('{')) continue;
            if (innerErr?.message) throw innerErr;
          }
        }
      }

      const finalMessages: ChatMessage[] = [
        ...baseMessages,
        userMsg,
        { ...placeholderModelMsg, text: accumulatedAnswer },
      ];
      setMessages(finalMessages);
      persistChatMessages(finalMessages);
    } catch (err: any) {
      setChatError(err?.message || (isFr ? 'Erreur de communication avec l’IA.' : 'AI communication error.'));
      setMessages((prev) => prev.filter((m) => m.id !== modelMsgId || m.text.length > 0));
    } finally {
      setIsStreamingChat(false);
    }
  };

  return (
    <section
      id="fiche-tutor-space"
      className="bg-white dark:bg-[#222220] rounded-2xl border-2 border-[#166534]/30 dark:border-[#86EFAC]/30 p-5 sm:p-6 shadow-md space-y-5 no-print"
    >
      {/* Header + Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E7E5DC] dark:border-[#2D2D29]">
        <div className="flex items-start gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center text-[#FACC15] shrink-0 shadow-sm"
            style={{ backgroundColor: accentColor || '#166534' }}
          >
            <LionHeadIcon size={22} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif text-lg sm:text-xl font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                {isFr ? 'Espace Tuteur IA & Gemini Live' : 'AI Fiche Tutor & Gemini Live'}
              </h2>
              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-[#166534]/10 dark:bg-[#86EFAC]/15 text-[#166534] dark:text-[#86EFAC] font-bold">
                {isFr ? 'Direct sur la fiche' : 'Sheet-grounded'}
              </span>
            </div>
            <p className="text-xs text-[#66665F] dark:text-[#A3A29B] mt-0.5">
              {isFr
                ? `Posez vos questions par écrit ou discutez à voix haute en direct sur « ${sheet.title} ».`
                : `Ask written questions or talk live in real time about "${sheet.title}".`}
            </p>
          </div>
        </div>

        {/* Mode Toggle */}
        <div className="flex rounded-xl bg-[#FAF9F5] dark:bg-[#1A1A18] p-1 border border-[#E7E5DC] dark:border-[#2D2D29] shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setMode('chat')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              mode === 'chat'
                ? 'bg-white dark:bg-[#2A2825] text-[#166534] dark:text-[#86EFAC] shadow-xs'
                : 'text-[#66665F] dark:text-[#A3A29B] hover:text-[#1E1E1C]'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>{isFr ? 'Poser une question' : 'Ask AI'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onDismissSpotlight?.();
              setMode('live');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer border ${
              mode === 'live'
                ? 'bg-[#166534] text-white border-[#166534] shadow-xs'
                : 'border-transparent text-[#66665F] dark:text-[#A3A29B] hover:text-[#1E1E1C]'
            } ${welcomePhase === 'spotlight' && !isLiveRunning ? 'gemini-live-spotlight bg-[#166534] text-white' : ''}`}
          >
            <Radio className={`w-3.5 h-3.5 ${isLiveRunning || welcomePhase !== 'idle' ? 'animate-pulse text-[#FACC15]' : ''}`} />
            <span>Gemini Live</span>
          </button>
        </div>
      </div>

      {/* Required Pedagogical Reading Instruction + Auto PDF Save Callout */}
      <div className="p-4 rounded-xl bg-amber-50/90 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-800/70 space-y-2">
        <div className="flex items-start gap-3">
          <BookOpen className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-xs sm:text-sm font-semibold text-amber-950 dark:text-amber-100 leading-relaxed">
              « Veuillez d'abord lire votre cahier de cours au moins 2 fois, et me citer les passages que vous voulez éclaircir et comprendre. »
            </p>
            {!isFr && (
              <p className="text-xs text-amber-800 dark:text-amber-300">
                Please read your course notebook at least twice first, then quote the passages you want to clarify and understand.
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 pt-1.5 border-t border-amber-200/80 dark:border-amber-800/50 text-[11px] text-[#166534] dark:text-[#86EFAC] font-medium">
          <FileDown className="w-3.5 h-3.5 shrink-0" />
          <span>
            {isFr
              ? `L'explication complète de l'IA et toute notre conversation (${messages.length + liveTranscripts.length} échange(s)) seront ajoutées dans une section entière dédiée de votre PDF.`
              : `The AI's full course explanation and our entire conversation (${messages.length + liveTranscripts.length} message(s)) will be added as a dedicated section in your PDF.`}
          </span>
        </div>
      </div>

      {/* MODE 1: DIRECT QUESTION & CONVERSATION */}
      {mode === 'chat' && (
        <div className="space-y-4">
          {/* Conversation Thread */}
          <div
            ref={chatScrollRef}
            className="max-h-80 overflow-y-auto space-y-3 rounded-xl border border-[#E7E5DC] dark:border-[#2D2D29] bg-[#FAF9F5]/60 dark:bg-[#1A1A18]/60 p-3.5"
          >
            {messages.length === 0 ? (
              <div className="py-4 text-center space-y-3">
                <p className="text-xs text-[#66665F] dark:text-[#A3A29B]">
                  {isFr
                    ? 'Posez directement une question sur n’importe quel passage, formule ou étape de cette fiche :'
                    : 'Ask anything directly about any passage, formula, or step in this study sheet:'}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {(isFr
                    ? [
                        'Éclaircis ce passage avec un exemple simple',
                        "Explique-moi d'où vient chaque chiffre du cas pratique",
                        'Quels sont les pièges à éviter le jour de l’examen ?',
                      ]
                    : [
                        'Clarify this passage with a simple example',
                        'Explain where each figure in the case study comes from',
                        'What exam traps should I watch out for?',
                      ]
                  ).map((suggestion, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleAskQuestion(suggestion)}
                      className="px-3 py-1.5 rounded-lg border border-[#D5D3CA] dark:border-[#383733] bg-white dark:bg-[#222220] hover:border-[#166534] text-xs font-medium text-[#1E1E1C] dark:text-[#ECEBE6] transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3 inline mr-1.5 text-[#166534] dark:text-[#86EFAC]" />
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed space-y-1.5 ${
                      m.role === 'user'
                        ? 'bg-[#166534] text-white'
                        : 'bg-white dark:bg-[#252420] border border-[#E7E5DC] dark:border-[#383733] text-[#1E1E1C] dark:text-[#ECEBE6]'
                    }`}
                  >
                    <div className="whitespace-pre-line">
                      {m.text || (
                        <span className="inline-flex items-center gap-1.5 text-[#78776F]">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          {isFr ? 'Le tuteur réfléchit...' : 'Tutor is thinking...'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {chatError && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{chatError}</span>
            </div>
          )}

          {/* Question Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAskQuestion();
            }}
            className="flex items-end gap-2"
          >
            <textarea
              value={questionInput}
              onChange={(e) => setQuestionInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleAskQuestion();
                }
              }}
              rows={2}
              placeholder={
                isFr
                  ? 'Posez directement votre question sur la fiche... (Entrée pour envoyer)'
                  : 'Ask your question directly about the sheet... (Enter to send)'
              }
              className="flex-1 rounded-xl border border-[#D5D3CA] dark:border-[#383733] bg-[#FAF9F5] dark:bg-[#1A1A18] px-3.5 py-2.5 text-xs text-[#1E1E1C] dark:text-[#ECEBE6] placeholder:text-[#8C8B82] focus:outline-none focus:ring-2 focus:ring-[#166534]/40 resize-none"
            />
            <div className="flex flex-col gap-1.5 shrink-0">
              <button
                type="submit"
                disabled={!questionInput.trim() || isStreamingChat}
                className="px-4 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              >
                {isStreamingChat ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4 text-[#FACC15]" />
                )}
                <span>{isFr ? 'Envoyer' : 'Send'}</span>
              </button>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    persistChatMessages([]);
                  }}
                  className="px-2 py-1 rounded-lg text-[10px] text-[#78776F] hover:text-red-600 flex items-center justify-center gap-1 cursor-pointer"
                  title={isFr ? 'Effacer la discussion' : 'Clear chat'}
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{isFr ? 'Vider' : 'Clear'}</span>
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* MODE 2: GEMINI LIVE REAL-TIME VOICE TUTOR */}
      {mode === 'live' && (
        <div className="space-y-4">
          {/* Live Control Stage */}
          <div className="rounded-2xl border border-[#166534]/25 dark:border-[#86EFAC]/25 bg-gradient-to-br from-[#166534]/8 via-[#FAF9F5] to-[#FACC15]/10 dark:from-[#166534]/20 dark:via-[#1A1A18] dark:to-[#166534]/10 p-5 flex flex-col items-center text-center space-y-4">
            {/* Voice Avatar / Status Orb */}
            <div className="relative flex items-center justify-center">
              {isLiveRunning && (
                <span
                  className={`absolute w-20 h-20 rounded-full animate-ping opacity-25 ${
                    liveStatus === 'speaking' ? 'bg-[#FACC15]' : 'bg-[#166534]'
                  }`}
                />
              )}
              <div
                className={`relative w-16 h-16 rounded-full flex items-center justify-center shadow-lg transition-all ${
                  liveStatus === 'speaking'
                    ? 'bg-[#FACC15] text-[#14532D] scale-105'
                    : liveStatus === 'listening'
                    ? 'bg-[#166534] text-white'
                    : liveStatus === 'connecting'
                    ? 'bg-amber-600 text-white'
                    : 'bg-[#1E1E1C] dark:bg-[#2D2C28] text-[#FACC15]'
                }`}
              >
                {liveStatus === 'connecting' ? (
                  <Loader2 className="w-7 h-7 animate-spin" />
                ) : liveStatus === 'speaking' ? (
                  <Volume2 className="w-7 h-7 animate-pulse" />
                ) : (
                  <Mic className="w-7 h-7" />
                )}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-sm font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                {liveStatus === 'idle' &&
                  (isFr ? 'Session vocale Gemini Live prête' : 'Gemini Live Voice Session Ready')}
                {liveStatus === 'connecting' &&
                  (isFr ? 'Connexion au tuteur vocal en direct...' : 'Connecting to live voice tutor...')}
                {liveStatus === 'listening' &&
                  (isMuted
                    ? isFr
                      ? 'Micro coupé — Appuyez pour réactiver'
                      : 'Microphone muted — Tap to unmute'
                    : isFr
                    ? 'À l’écoute — Citez votre passage ou posez votre question à voix haute'
                    : 'Listening — Speak freely or read your passage aloud')}
                {liveStatus === 'speaking' &&
                  (isFr ? 'Le tuteur IA explique en direct...' : 'AI tutor is speaking live...')}
                {liveStatus === 'error' &&
                  (isFr ? 'Session interrompue' : 'Session interrupted')}
              </div>
              {activeFocus && isLiveRunning && (
                <div className="text-[11px] font-mono text-[#166534] dark:text-[#86EFAC] font-semibold">
                  {isFr ? 'Focus actif :' : 'Active focus:'} {activeFocus.label}
                </div>
              )}
              <p className="text-xs text-[#66665F] dark:text-[#A3A29B] max-w-md">
                {isFr
                  ? 'Discutez naturellement en temps réel dans toute l’application : Gemini Live peut valider vos paliers SQ3R, Bloom, Lacunes, J+1..30 et ajouter des flashcards en direct.'
                  : 'Speak naturally across all study tools: Gemini Live can validate SQ3R, Bloom tiers, gaps, spaced days, and add flashcards live.'}
              </p>
            </div>

            {/* Voice Selection + Start / Stop Controls */}
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {!isLiveRunning ? (
                <>
                  <select
                    value={selectedVoice}
                    onChange={(e) => setSelectedVoice(e.target.value)}
                    aria-label={isFr ? 'Voix du tuteur' : 'Tutor voice'}
                    className="rounded-xl border border-[#D5D3CA] dark:border-[#383733] bg-white dark:bg-[#222220] px-3 py-2 text-xs font-medium text-[#1E1E1C] dark:text-[#ECEBE6] cursor-pointer"
                  >
                    {LIVE_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleStartPanelLive}
                    className={`px-5 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-bold flex items-center gap-2 shadow-md border border-[#166534] transition-all active:scale-95 cursor-pointer ${
                      welcomePhase === 'spotlight' ? 'gemini-live-spotlight' : ''
                    }`}
                  >
                    <Mic className="w-4 h-4 text-[#FACC15]" />
                    <span>{isFr ? 'Démarrer Gemini Live' : 'Start Gemini Live'}</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={toggleMute}
                    className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 border transition-all cursor-pointer ${
                      isMuted
                        ? 'bg-amber-100 border-amber-300 text-amber-900 dark:bg-amber-950/50 dark:border-amber-800 dark:text-amber-200'
                        : 'bg-white dark:bg-[#222220] border-[#D5D3CA] dark:border-[#383733] text-[#1E1E1C] dark:text-[#ECEBE6]'
                    }`}
                  >
                    {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#166534]" />}
                    <span>{isMuted ? (isFr ? 'Réactiver micro' : 'Unmute') : isFr ? 'Couper micro' : 'Mute'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={stopLiveSession}
                    className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-2 shadow-sm transition-all cursor-pointer"
                  >
                    <PhoneOff className="w-4 h-4" />
                    <span>{isFr ? 'Arrêter la session' : 'End session'}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {recentToolActions.length > 0 && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-1">
              {recentToolActions.slice(0, 3).map((t) => (
                <div key={t.id} className="flex items-center gap-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{t.summary}</span>
                </div>
              ))}
            </div>
          )}

          {liveError && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{liveError}</span>
            </div>
          )}

          {/* Send a written/cited passage directly into the ongoing Live voice call */}
          {isLiveRunning && (
            <form onSubmit={handleSendLiveText} className="flex items-center gap-2">
              <input
                type="text"
                value={liveTextPrompt}
                onChange={(e) => setLiveTextPrompt(e.target.value)}
                placeholder={
                  isFr
                    ? 'Collez un passage du cahier à faire expliquer à voix haute en direct...'
                    : 'Paste a notebook passage to have Gemini Live explain aloud...'
                }
                className="flex-1 rounded-xl border border-[#D5D3CA] dark:border-[#383733] bg-[#FAF9F5] dark:bg-[#1A1A18] px-3.5 py-2 text-xs text-[#1E1E1C] dark:text-[#ECEBE6] placeholder:text-[#8C8B82] focus:outline-none focus:ring-2 focus:ring-[#166534]/40"
              />
              <button
                type="submit"
                disabled={!liveTextPrompt.trim()}
                className="px-3.5 py-2 rounded-xl bg-[#166534] hover:bg-[#14532D] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5 text-[#FACC15]" />
                <span>{isFr ? 'Citer en direct' : 'Send to Live'}</span>
              </button>
            </form>
          )}

          {/* Live Transcript Log */}
          {liveTranscripts.length > 0 && (
            <div
              ref={liveScrollRef}
              className="max-h-56 overflow-y-auto space-y-2 rounded-xl border border-[#E7E5DC] dark:border-[#2D2D29] bg-[#FAF9F5] dark:bg-[#1A1A18] p-3.5"
            >
              <div className="flex items-center justify-between text-[10px] font-mono uppercase text-[#8C8B82] pb-1 border-b border-[#E7E5DC] dark:border-[#2D2D29]">
                <span>{isFr ? 'Transcription en direct' : 'Live transcript'}</span>
                <button
                  type="button"
                  onClick={clearLiveTranscripts}
                  className="hover:text-red-600 cursor-pointer"
                >
                  {isFr ? 'Effacer' : 'Clear'}
                </button>
              </div>
              {liveTranscripts.map((item) => (
                <div
                  key={item.id}
                  className={`text-xs leading-relaxed ${
                    item.role === 'user'
                      ? 'text-[#166534] dark:text-[#86EFAC] font-medium'
                      : 'text-[#1E1E1C] dark:text-[#ECEBE6]'
                  }`}
                >
                  <span className="font-mono text-[10px] uppercase mr-1.5 opacity-75">
                    {item.role === 'user' ? (isFr ? 'Vous :' : 'You:') : 'Gaindé Live :'}
                  </span>
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};


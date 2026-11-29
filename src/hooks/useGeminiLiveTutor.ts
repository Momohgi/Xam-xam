import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BloomHigherLevel,
  Flashcard,
  LiveStudyFocusContext,
  PracticeGapItem,
  StudyMasteryState,
  StudySheet,
  TutorConversationEntry,
} from '../types/sheet';
import {
  SPACED_REPETITION_DAYS,
  buildDefaultBloomChallenges,
  buildLiveStudyMasteryPayload,
  getDefaultSQ3R,
  getDefaultSpacedRepetition,
} from '../utils/studyMethods';

export type LiveStatus = 'idle' | 'connecting' | 'listening' | 'speaking' | 'error';

export interface LiveTranscriptItem {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}

export interface LiveToolActionToast {
  id: string;
  action: string;
  summary: string;
  timestamp: number;
}

export const LIVE_VOICES = [
  { id: 'Zephyr', label: 'Zephyr (Claire & posée)' },
  { id: 'Kore', label: 'Kore (Pédagogue)' },
  { id: 'Puck', label: 'Puck (Dynamique)' },
  { id: 'Charon', label: 'Charon (Grave)' },
  { id: 'Fenrir', label: 'Fenrir (Énergique)' },
];

function float32ToBase64Pcm16(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...Array.from(bytes.subarray(i, i + chunkSize)));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

export function buildSheetContextPayload(sheet: StudySheet) {
  return {
    title: sheet.title,
    subjectId: sheet.subjectId,
    subjectName: sheet.subjectName,
    chapterTitle: sheet.chapterTitle,
    chapterNumber: sheet.chapterNumber,
    tension: sheet.tension,
    noyau: sheet.noyau,
    cours_detaille: sheet.cours_detaille,
    mecanisme: sheet.mecanisme,
    finalite: sheet.finalite,
    limites: sheet.limites,
    specifique: sheet.specifique,
    pieges_cours: sheet.pieges_cours,
    cas_pratique: sheet.cas_pratique,
    definitions_cahier: sheet.definitions_cahier,
  };
}

interface UseGeminiLiveTutorParams {
  sheet: StudySheet | null;
  language: 'fr' | 'en';
  onUpdateConversation: (sheetId: string, entries: TutorConversationEntry[]) => void;
  onUpdateStudyMastery: (
    sheetId: string,
    updater: (prev: StudyMasteryState | undefined) => StudyMasteryState
  ) => void;
  onAddFlashcard: (
    sheetId: string,
    card: Flashcard
  ) => { added: boolean; duplicate?: boolean; limitReached?: boolean; total: number };
}

export function useGeminiLiveTutor({
  sheet,
  language,
  onUpdateConversation,
  onUpdateStudyMastery,
  onAddFlashcard,
}: UseGeminiLiveTutorParams) {
  const [liveStatus, setLiveStatus] = useState<LiveStatus>('idle');
  const [liveError, setLiveError] = useState<string | null>(null);
  const [selectedVoice, setSelectedVoice] = useState<string>('Zephyr');
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [liveTranscripts, setLiveTranscripts] = useState<LiveTranscriptItem[]>(() =>
    (sheet?.tutor_conversation || [])
      .filter((e) => e.source === 'live')
      .map((e) => ({ id: e.id, role: e.role, text: e.text, timestamp: e.timestamp }))
  );
  const [activeFocus, setActiveFocus] = useState<LiveStudyFocusContext | null>(null);
  const [isDockOpen, setIsDockOpen] = useState<boolean>(false);
  const [recentToolActions, setRecentToolActions] = useState<LiveToolActionToast[]>([]);

  // Mutable refs for WebSocket & WebAudio callbacks
  const sheetRef = useRef<StudySheet | null>(sheet);
  sheetRef.current = sheet;
  const languageRef = useRef<'fr' | 'en'>(language);
  languageRef.current = language;
  const selectedVoiceRef = useRef<string>(selectedVoice);
  selectedVoiceRef.current = selectedVoice;
  const isMutedRef = useRef<boolean>(isMuted);
  isMutedRef.current = isMuted;
  const liveStatusRef = useRef<LiveStatus>(liveStatus);
  liveStatusRef.current = liveStatus;
  const activeFocusRef = useRef<LiveStudyFocusContext | null>(activeFocus);
  activeFocusRef.current = activeFocus;
  const liveTranscriptsRef = useRef<LiveTranscriptItem[]>(liveTranscripts);
  liveTranscriptsRef.current = liveTranscripts;

  const onUpdateConversationRef = useRef(onUpdateConversation);
  onUpdateConversationRef.current = onUpdateConversation;
  const onUpdateStudyMasteryRef = useRef(onUpdateStudyMastery);
  onUpdateStudyMasteryRef.current = onUpdateStudyMastery;
  const onAddFlashcardRef = useRef(onAddFlashcard);
  onAddFlashcardRef.current = onAddFlashcard;

  const wsRef = useRef<WebSocket | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const isLiveReadyRef = useRef<boolean>(false);

  const pushToolToast = useCallback((action: string, summary: string) => {
    const item: LiveToolActionToast = {
      id: `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      action,
      summary,
      timestamp: Date.now(),
    };
    setRecentToolActions((prev) => [item, ...prev].slice(0, 5));
  }, []);

  const dismissToolAction = useCallback((id: string) => {
    setRecentToolActions((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const persistLiveTranscripts = useCallback((nextLive: LiveTranscriptItem[]) => {
    const currentSheet = sheetRef.current;
    if (!currentSheet) return;
    const existingChat: TutorConversationEntry[] = (currentSheet.tutor_conversation || []).filter(
      (e) => e.source === 'chat'
    );
    const liveEntries: TutorConversationEntry[] = nextLive
      .filter((m) => m.text.trim().length > 0)
      .map((m) => ({
        id: m.id,
        role: m.role,
        source: 'live' as const,
        text: m.text.trim(),
        timestamp: m.timestamp,
      }));

    const combined = [...existingChat, ...liveEntries].sort((a, b) => a.timestamp - b.timestamp);
    onUpdateConversationRef.current(currentSheet.id, combined);
  }, []);

  const stopAllOutputAudio = useCallback(() => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // ignore already stopped
      }
    });
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  }, []);

  const playPcm24kChunk = useCallback((base64Pcm: string) => {
    const ctx = outputAudioCtxRef.current;
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const floatData = base64Pcm16ToFloat32(base64Pcm);
    const buffer = ctx.createBuffer(1, floatData.length, 24000);
    buffer.getChannelData(0).set(floatData);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    if (nextStartTimeRef.current < now) {
      nextStartTimeRef.current = now + 0.02;
    }

    source.start(nextStartTimeRef.current);
    nextStartTimeRef.current += buffer.duration;
    activeSourcesRef.current.add(source);
    setLiveStatus('speaking');

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0 && isLiveReadyRef.current) {
        setLiveStatus('listening');
      }
    };
  }, []);

  const stopLiveSession = useCallback(() => {
    isLiveReadyRef.current = false;
    stopAllOutputAudio();

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    if (inputAudioCtxRef.current) {
      inputAudioCtxRef.current.close().catch(() => {});
      inputAudioCtxRef.current = null;
    }

    if (outputAudioCtxRef.current) {
      outputAudioCtxRef.current.close().catch(() => {});
      outputAudioCtxRef.current = null;
    }

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    setLiveStatus('idle');
    setIsMuted(false);
  }, [stopAllOutputAudio]);

  const handleServerToolAction = useCallback(
    (action: string, args: Record<string, any>) => {
      const targetSheet = sheetRef.current;
      const isFr = languageRef.current === 'fr';
      if (!targetSheet) return;

      if (action === 'record_sq3r_recite') {
        const score = Math.max(0, Math.min(100, Math.round(Number(args.estimatedCoveragePercent) || 0)));
        const summaryText = String(args.reciteSummary || '').trim();
        const markComplete = Boolean(args.markComplete);

        onUpdateStudyMasteryRef.current(targetSheet.id, (prev) => {
          const currentSq3r = prev?.sq3r || getDefaultSQ3R(targetSheet);
          const nextNotes = summaryText
            ? currentSq3r.reciteNotes.trim()
              ? `${currentSq3r.reciteNotes.trim()}\n[Gemini Live] ${summaryText}`
              : summaryText
            : currentSq3r.reciteNotes;
          return {
            ...prev,
            sq3r: {
              ...currentSq3r,
              reciteNotes: nextNotes,
              reciteMatchScore: score,
              reciteDone: markComplete || currentSq3r.reciteDone,
            },
          };
        });

        pushToolToast(
          action,
          isFr ? `SQ3R · Récitation enregistrée (${score}%)` : `SQ3R · Recall logged (${score}%)`
        );
        return;
      }

      if (action === 'mark_bloom_tier_mastered') {
        const level = args.level as BloomHigherLevel;
        if (!['apply', 'analyze', 'evaluate', 'create'].includes(level)) return;
        const oralFeedback = String(args.oralFeedback || '').trim();
        const studentOralSummary = String(args.studentOralSummary || '').trim();

        onUpdateStudyMasteryRef.current(targetSheet.id, (prev) => {
          const currentBloom = prev?.bloom?.challenges?.length
            ? prev.bloom
            : { challenges: buildDefaultBloomChallenges(targetSheet, languageRef.current) };
          return {
            ...prev,
            bloom: {
              ...currentBloom,
              challenges: currentBloom.challenges.map((c) =>
                c.level === level
                  ? {
                      ...c,
                      completed: true,
                      aiFeedback: oralFeedback || c.aiFeedback,
                      userAnswer: studentOralSummary
                        ? c.userAnswer?.trim()
                          ? c.userAnswer
                          : `[Live] ${studentOralSummary}`
                        : c.userAnswer,
                    }
                  : c
              ),
            },
          };
        });

        pushToolToast(
          action,
          isFr ? `Bloom · Palier « ${level} » validé ✓` : `Bloom · Tier "${level}" mastered ✓`
        );
        return;
      }

      if (action === 'mark_gap_fixed') {
        const keyword = String(args.gapKeyword || '').toLowerCase().trim();
        const resolution = String(args.resolutionSummary || '').trim();

        onUpdateStudyMasteryRef.current(targetSheet.id, (prev) => {
          const gaps = prev?.gaps || [];
          const openGaps = gaps.filter((g) => g.status === 'open');
          if (openGaps.length === 0) return prev || {};

          let matchId: string | null = null;
          if (keyword) {
            const matched = openGaps.find(
              (g) =>
                g.sourceQuestion.toLowerCase().includes(keyword) ||
                g.relatedConcept.toLowerCase().includes(keyword)
            );
            if (matched) matchId = matched.id;
          }
          if (!matchId && activeFocusRef.current?.gapId) {
            matchId = activeFocusRef.current.gapId;
          }
          if (!matchId) {
            matchId = openGaps[0].id;
          }

          const updatedGaps: PracticeGapItem[] = gaps.map((g) =>
            g.id === matchId
              ? {
                  ...g,
                  status: 'fixed',
                  fixedAt: Date.now(),
                  remedialExercise: g.remedialExercise
                    ? {
                        ...g.remedialExercise,
                        aiFeedback: resolution || g.remedialExercise.aiFeedback,
                      }
                    : undefined,
                }
              : g
          );

          return {
            ...prev,
            gaps: updatedGaps,
          };
        });

        pushToolToast(
          action,
          isFr ? `Lacune corrigée en direct ✓` : `Gap marked fixed live ✓`
        );
        return;
      }

      if (action === 'add_study_flashcard') {
        const front = String(args.front || '').trim();
        const back = String(args.back || '').trim();
        if (!front || !back) return;

        const res = onAddFlashcardRef.current(targetSheet.id, { front, back });
        if (res.added) {
          pushToolToast(
            action,
            isFr
              ? `Flashcard ajoutée (${res.total}/30) : ${front.slice(0, 32)}`
              : `Flashcard added (${res.total}/30): ${front.slice(0, 32)}`
          );
        } else if (res.duplicate) {
          pushToolToast(
            action,
            isFr ? `Flashcard déjà présente dans le paquet.` : `Flashcard already in deck.`
          );
        } else if (res.limitReached) {
          pushToolToast(
            action,
            isFr ? `Limite de 30 flashcards atteinte.` : `30-flashcard limit reached.`
          );
        }
        return;
      }

      if (action === 'complete_spaced_day') {
        const day = Number(args.day);
        if (!SPACED_REPETITION_DAYS.includes(day as (typeof SPACED_REPETITION_DAYS)[number])) return;

        onUpdateStudyMasteryRef.current(targetSheet.id, (prev) => {
          const currentSrs = prev?.spacedRepetition || getDefaultSpacedRepetition(targetSheet);
          const nextDays = Array.from(new Set([...currentSrs.completedDays, day])).sort((a, b) => a - b);
          const nextSq3r = prev?.sq3r || getDefaultSQ3R(targetSheet);
          return {
            ...prev,
            spacedRepetition: {
              ...currentSrs,
              completedDays: nextDays,
              reviewedTimestamps: {
                ...currentSrs.reviewedTimestamps,
                [day]: Date.now(),
              },
            },
            sq3r: {
              ...nextSq3r,
              reviewDone: true,
            },
          };
        });

        pushToolToast(
          action,
          isFr ? `Répétition J+${day} validée ✓` : `Day ${day} review completed ✓`
        );
        return;
      }

      if (action === 'save_live_insight') {
        const title = String(args.title || (isFr ? 'Mémo Live' : 'Live Note')).trim();
        const takeaway = String(args.takeaway || '').trim();
        if (!takeaway) return;

        const entry: LiveTranscriptItem = {
          id: `insight-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role: 'model',
          text: `[Mémo · ${title}] ${takeaway}`,
          timestamp: Date.now(),
        };
        const nextLive = [...liveTranscriptsRef.current, entry];
        setLiveTranscripts(nextLive);
        persistLiveTranscripts(nextLive);

        pushToolToast(
          action,
          isFr ? `Mémo sauvegardé pour le PDF : ${title}` : `Saved to PDF notes: ${title}`
        );
      }
    },
    [persistLiveTranscripts, pushToolToast]
  );

  // Stop active session & reload transcripts ONLY when switching sheet ID
  useEffect(() => {
    stopLiveSession();
    setLiveError(null);
    setRecentToolActions([]);
    setActiveFocus(null);
    setIsDockOpen(false);
    setLiveTranscripts(
      (sheet?.tutor_conversation || [])
        .filter((e) => e.source === 'live')
        .map((e) => ({ id: e.id, role: e.role, text: e.text, timestamp: e.timestamp }))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet?.id]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopLiveSession();
    };
  }, [stopLiveSession]);

  const sendContextUpdate = useCallback((focus: LiveStudyFocusContext) => {
    setActiveFocus(focus);
    activeFocusRef.current = focus;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && isLiveReadyRef.current) {
      wsRef.current.send(
        JSON.stringify({
          type: 'context_update',
          focusContext: focus,
        })
      );
    }
  }, []);

  const startLiveWithFocus = useCallback(
    async (focus?: LiveStudyFocusContext | null, openDock: boolean = true) => {
      const currentSheet = sheetRef.current;
      const lang = languageRef.current;
      const isFr = lang === 'fr';
      if (!currentSheet) return;

      if (focus) {
        setActiveFocus(focus);
        activeFocusRef.current = focus;
      }
      if (openDock) {
        setIsDockOpen(true);
      }

      const statusNow = liveStatusRef.current;
      if (statusNow === 'connecting' || statusNow === 'listening' || statusNow === 'speaking') {
        if (focus && wsRef.current && wsRef.current.readyState === WebSocket.OPEN && isLiveReadyRef.current) {
          wsRef.current.send(
            JSON.stringify({
              type: 'context_update',
              focusContext: focus,
            })
          );
        }
        return;
      }

      setLiveError(null);
      setLiveStatus('connecting');

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        mediaStreamRef.current = stream;

        const inputCtx = new AudioContext({ sampleRate: 16000 });
        const outputCtx = new AudioContext({ sampleRate: 24000 });
        inputAudioCtxRef.current = inputCtx;
        outputAudioCtxRef.current = outputCtx;
        nextStartTimeRef.current = 0;

        const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${wsProtocol}//${window.location.host}/api/live-tutor`);
        wsRef.current = ws;

        ws.onopen = () => {
          const latestSheet = sheetRef.current || currentSheet;
          ws.send(
            JSON.stringify({
              type: 'init',
              language: lang,
              voiceName: selectedVoiceRef.current,
              sheetContext: buildSheetContextPayload(latestSheet),
              studyMastery: buildLiveStudyMasteryPayload(latestSheet, lang),
              focusContext: focus || activeFocusRef.current || undefined,
            })
          );
        };

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);

            if (msg.type === 'ready') {
              isLiveReadyRef.current = true;
              setLiveStatus('listening');

              // Start streaming 16kHz PCM mic audio
              const source = inputCtx.createMediaStreamSource(stream);
              const processor = inputCtx.createScriptProcessor(4096, 1, 1);
              processorRef.current = processor;

              processor.onaudioprocess = (e) => {
                if (!isLiveReadyRef.current || isMutedRef.current) return;
                if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
                const channel = e.inputBuffer.getChannelData(0);
                const base64 = float32ToBase64Pcm16(channel);
                wsRef.current.send(JSON.stringify({ type: 'audio', data: base64 }));
              };

              source.connect(processor);
              processor.connect(inputCtx.destination);

              // If launched from a specific study workshop button, prompt Gemini Live to kick off the coaching dialogue
              const launchFocus = focus || activeFocusRef.current;
              if (launchFocus && launchFocus.area !== 'sheet') {
                const kickOffText = isFr
                  ? `[Atelier lancé : ${launchFocus.label}] Salue-moi brièvement et lance immédiatement la première micro-question ou consigne pour cet atelier.`
                  : `[Activity started: ${launchFocus.label}] Greet me briefly and start right away with the first prompt or micro-question for this activity.`;
                ws.send(JSON.stringify({ type: 'text', text: kickOffText }));
              }
              return;
            }

            if (msg.type === 'audio' && msg.data) {
              playPcm24kChunk(msg.data);
              return;
            }

            if (msg.type === 'interrupted') {
              stopAllOutputAudio();
              if (isLiveReadyRef.current) setLiveStatus('listening');
              return;
            }

            if (msg.type === 'turnComplete') {
              if (activeSourcesRef.current.size === 0 && isLiveReadyRef.current) {
                setLiveStatus('listening');
              }
              return;
            }

            if (msg.type === 'toolAction' && msg.action) {
              handleServerToolAction(String(msg.action), msg.args || {});
              return;
            }

            if (msg.type === 'inputTranscript' && msg.text) {
              const prev = liveTranscriptsRef.current;
              const last = prev[prev.length - 1];
              const next: LiveTranscriptItem[] =
                last && last.role === 'user'
                  ? [...prev.slice(0, -1), { ...last, text: `${last.text} ${msg.text}`.trim() }]
                  : [
                      ...prev,
                      {
                        id: `u-${Date.now()}-${Math.random()}`,
                        role: 'user' as const,
                        text: msg.text,
                        timestamp: Date.now(),
                      },
                    ];
              liveTranscriptsRef.current = next;
              setLiveTranscripts(next);
              persistLiveTranscripts(next);
              return;
            }

            if (msg.type === 'outputTranscript' && msg.text) {
              const prev = liveTranscriptsRef.current;
              const last = prev[prev.length - 1];
              const next: LiveTranscriptItem[] =
                last && last.role === 'model'
                  ? [...prev.slice(0, -1), { ...last, text: `${last.text}${msg.text}` }]
                  : [
                      ...prev,
                      {
                        id: `m-${Date.now()}-${Math.random()}`,
                        role: 'model' as const,
                        text: msg.text,
                        timestamp: Date.now(),
                      },
                    ];
              liveTranscriptsRef.current = next;
              setLiveTranscripts(next);
              persistLiveTranscripts(next);
              return;
            }

            if (msg.type === 'error') {
              setLiveError(msg.message || (isFr ? 'Erreur Gemini Live.' : 'Gemini Live error.'));
              stopLiveSession();
              setLiveStatus('error');
              return;
            }

            if (msg.type === 'closed') {
              stopLiveSession();
            }
          } catch {
            // ignore malformed WS frames
          }
        };

        ws.onerror = () => {
          setLiveError(
            isFr
              ? 'Impossible de joindre le serveur Gemini Live. Vérifiez votre connexion.'
              : 'Unable to connect to Gemini Live server.'
          );
          stopLiveSession();
          setLiveStatus('error');
        };

        ws.onclose = () => {
          if (isLiveReadyRef.current) {
            stopLiveSession();
          }
        };
      } catch (err: any) {
        console.error('[Gemini Live] Mic/Init error:', err);
        setLiveError(
          err?.name === 'NotAllowedError'
            ? isFr
              ? 'Accès au microphone refusé. Autorisez le micro dans votre navigateur pour parler avec Gemini Live.'
              : 'Microphone permission denied. Please allow mic access in your browser.'
            : err?.message || (isFr ? 'Erreur lors du démarrage de Gemini Live.' : 'Error starting Gemini Live.')
        );
        stopLiveSession();
        setLiveStatus('error');
      }
    },
    [
      handleServerToolAction,
      persistLiveTranscripts,
      playPcm24kChunk,
      stopAllOutputAudio,
      stopLiveSession,
    ]
  );

  const sendTextToLive = useCallback(
    (text: string) => {
      const txt = text.trim();
      if (!txt || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return false;
      wsRef.current.send(JSON.stringify({ type: 'text', text: txt }));
      const nextLive: LiveTranscriptItem[] = [
        ...liveTranscriptsRef.current,
        { id: `u-txt-${Date.now()}`, role: 'user', text: txt, timestamp: Date.now() },
      ];
      setLiveTranscripts(nextLive);
      persistLiveTranscripts(nextLive);
      return true;
    },
    [persistLiveTranscripts]
  );

  const clearLiveTranscripts = useCallback(() => {
    setLiveTranscripts([]);
    persistLiveTranscripts([]);
  }, [persistLiveTranscripts]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const isLiveRunning =
    liveStatus === 'connecting' || liveStatus === 'listening' || liveStatus === 'speaking';

  return {
    liveStatus,
    liveError,
    selectedVoice,
    setSelectedVoice,
    isMuted,
    setIsMuted,
    toggleMute,
    liveTranscripts,
    activeFocus,
    setActiveFocus,
    sendContextUpdate,
    isDockOpen,
    setIsDockOpen,
    recentToolActions,
    dismissToolAction,
    startLiveWithFocus,
    stopLiveSession,
    sendTextToLive,
    clearLiveTranscripts,
    isLiveRunning,
  };
}

export type GeminiLiveTutorController = ReturnType<typeof useGeminiLiveTutor>;

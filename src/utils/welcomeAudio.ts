import { StudySheet } from '../types/sheet';

let sharedLiveOutputCtx: AudioContext | null = null;
let activeLiveWs: WebSocket | null = null;
let activeSources: Set<AudioBufferSourceNode> = new Set();
let nextStartTime = 0;
let activeRunId = 0;

export function getWelcomeMessageText(language: 'fr' | 'en'): string {
  return language === 'en'
    ? "Hello! Before I break down the entire lesson, remember that I will base my help directly on your questions, and I will add an entire dedicated section in your PDF for this full explanation and our conversation. Let's dissect the entire course together..."
    : "Bonjour ! Avant de décortiquer l'intégralité du cours, sache que je vais me baser sur tes questions pour t'aider au mieux, et j'ajouterai une section entière dans ton PDF dédiée à l'explication complète et à toute notre conversation. Voici le décorticage intégral de ton cours...";
}

export function unlockWelcomeAudio(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedLiveOutputCtx || sharedLiveOutputCtx.state === 'closed') {
      sharedLiveOutputCtx = new AudioCtx({ sampleRate: 24000 });
    }
    if (sharedLiveOutputCtx.state === 'suspended') {
      sharedLiveOutputCtx.resume().catch(() => {});
    }
  } catch {
    // Ignore if AudioContext cannot be created yet
  }
}

function clearActiveLivePlayback(): void {
  activeSources.forEach((src) => {
    try {
      src.onended = null;
      src.stop();
    } catch {
      // ignore
    }
  });
  activeSources.clear();
  nextStartTime = 0;

  if (activeLiveWs) {
    try {
      activeLiveWs.close();
    } catch {
      // ignore
    }
    activeLiveWs = null;
  }
}

export function stopWelcomeGreeting(): void {
  activeRunId++;
  clearActiveLivePlayback();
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

function ensure24kOutputContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedLiveOutputCtx || sharedLiveOutputCtx.state === 'closed') {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    sharedLiveOutputCtx = new AudioCtx({ sampleRate: 24000 });
  }
  if (sharedLiveOutputCtx.state === 'suspended') {
    sharedLiveOutputCtx.resume().catch(() => {});
  }
  return sharedLiveOutputCtx;
}

export interface OralBreakdownCallbacks {
  onSegmentStart: (info: {
    text: string;
    partIndex: number;
    totalParts: number;
  }) => void;
  onFullExplanationReady?: (fullExplanation: string) => void;
  onEnd: () => void;
}

export async function playCourseOralBreakdown(
  sheet: StudySheet,
  language: 'fr' | 'en',
  callbacks: OralBreakdownCallbacks
): Promise<void> {
  clearActiveLivePlayback();
  const runId = ++activeRunId;
  const introText = getWelcomeMessageText(language);

  callbacks.onSegmentStart({
    text: introText,
    partIndex: 1,
    totalParts: 1,
  });

  const sheetPayload = {
    title: sheet.title,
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
  };

  // Generate thorough written explanation for the dedicated PDF section in parallel
  let savedWrittenExplanation = Boolean(sheet.ai_course_explanation);
  fetch('/api/course-oral-breakdown', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ language, sheetContext: sheetPayload }),
  })
    .then((res) => res.json().catch(() => null))
    .then((data) => {
      if (runId !== activeRunId) return;
      if (data?.success && data?.fullExplanation) {
        savedWrittenExplanation = true;
        callbacks.onFullExplanationReady?.(String(data.fullExplanation));
      }
    })
    .catch(() => {
      // Live transcript fallback handled below if needed
    });

  // Connect directly to Gemini Live (gemini-3.8-live) via WebSocket — zero speech synthesis
  const ctx = ensure24kOutputContext();
  const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(`${wsProtocol}//${window.location.host}/api/live-tutor`);
  activeLiveWs = ws;

  let turnCompleteReceived = false;
  let hasFinished = false;
  let transcriptBuffer = '';

  const finishSession = () => {
    if (hasFinished || runId !== activeRunId) return;
    hasFinished = true;
    if (!savedWrittenExplanation && transcriptBuffer.trim().length > 40) {
      callbacks.onFullExplanationReady?.(transcriptBuffer.trim());
    }
    clearActiveLivePlayback();
    callbacks.onEnd();
  };

  const checkDoneAfterAudio = () => {
    if (turnCompleteReceived && activeSources.size === 0) {
      finishSession();
    }
  };

  ws.onopen = () => {
    if (runId !== activeRunId) {
      ws.close();
      return;
    }
    ws.send(
      JSON.stringify({
        type: 'init',
        mode: 'explain',
        language,
        voiceName: 'Zephyr',
        sheetContext: sheetPayload,
      })
    );
  };

  ws.onmessage = (event) => {
    if (runId !== activeRunId) return;
    try {
      const msg = JSON.parse(event.data);

      if (msg.type === 'ready') {
        const triggerPrompt =
          language === 'en'
            ? "Start now: first state clearly that you will base your help on my questions and add an entire dedicated section in my PDF for the explanation and our conversation, then break down the entire lesson step by step."
            : "Commence maintenant : dis d'abord clairement à l'élève que tu vas te baser sur ses questions et que tu ajouteras une section entière dans son PDF dédiée à l'explication et à toute notre conversation, puis décortique immédiatement l'intégralité du cours étape par étape.";
        ws.send(JSON.stringify({ type: 'text', text: triggerPrompt }));
        return;
      }

      if (msg.type === 'outputTranscript' && msg.text) {
        transcriptBuffer += msg.text;
        callbacks.onSegmentStart({
          text: transcriptBuffer.trim(),
          partIndex: 1,
          totalParts: 1,
        });
        return;
      }

      if (msg.type === 'audio' && msg.data && ctx) {
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const floatData = base64Pcm16ToFloat32(msg.data);
        const buffer = ctx.createBuffer(1, floatData.length, 24000);
        buffer.getChannelData(0).set(floatData);

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);

        const now = ctx.currentTime;
        if (nextStartTime < now) {
          nextStartTime = now + 0.02;
        }
        source.start(nextStartTime);
        nextStartTime += buffer.duration;
        activeSources.add(source);

        source.onended = () => {
          activeSources.delete(source);
          checkDoneAfterAudio();
        };
        return;
      }

      if (msg.type === 'turnComplete') {
        turnCompleteReceived = true;
        checkDoneAfterAudio();
        return;
      }

      if (msg.type === 'error' || msg.type === 'closed') {
        if (activeSources.size === 0) {
          finishSession();
        } else {
          turnCompleteReceived = true;
        }
      }
    } catch {
      // Ignore malformed frame
    }
  };

  ws.onerror = () => {
    finishSession();
  };

  ws.onclose = () => {
    if (activeSources.size === 0) {
      finishSession();
    } else {
      turnCompleteReceived = true;
    }
  };
}

export interface PartReadingCallbacks {
  onTranscriptUpdate?: (text: string) => void;
  onEnd: () => void;
}

/**
 * Connects to Gemini Live and instructs it to read ONLY the exact OCR part
 * (from the marker line down to the last line of that same part), without
 * spilling into other parts or inventing extra content.
 */
export async function playPartVerbatimAudio(
  sheet: StudySheet,
  partTitle: string,
  exactPartText: string,
  language: 'fr' | 'en',
  callbacks: PartReadingCallbacks
): Promise<void> {
  clearActiveLivePlayback();
  const runId = ++activeRunId;
  unlockWelcomeAudio();

  const ctx = ensure24kOutputContext();
  const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(`${wsProtocol}//${window.location.host}/api/live-tutor`);
  activeLiveWs = ws;

  let turnCompleteReceived = false;
  let hasFinished = false;
  let transcriptBuffer = '';

  const finishSession = () => {
    if (hasFinished || runId !== activeRunId) return;
    hasFinished = true;
    clearActiveLivePlayback();
    callbacks.onEnd();
  };

  const checkDoneAfterAudio = () => {
    if (turnCompleteReceived && activeSources.size === 0) {
      finishSession();
    }
  };

  ws.onopen = () => {
    if (runId !== activeRunId) {
      ws.close();
      return;
    }
    ws.send(
      JSON.stringify({
        type: 'init',
        mode: 'part_explain',
        language,
        voiceName: 'Zephyr',
        partLabel: partTitle,
        exactPartText,
        sheetContext: {
          title: sheet.title,
          subjectName: sheet.subjectName,
          chapterTitle: sheet.chapterTitle,
          chapterNumber: sheet.chapterNumber,
          partLabel: partTitle,
          ocr_transcript: exactPartText,
        },
      })
    );
  };

  ws.onmessage = (event) => {
    if (runId !== activeRunId) return;
    try {
      const msg = JSON.parse(event.data);

      if (msg.type === 'ready') {
        const triggerPrompt =
          language === 'en'
            ? `Focus strictly and ONLY on this exact passage ("${partTitle}"). Read its key content and explain it faithfully according to the text itself, without mentioning any other part of the course:\n\n${exactPartText}`
            : `Cible UNIQUEMENT ce passage exact (« ${partTitle} »). Lis d'abord fidèlement ce passage puis explique-le en restant aussi fidèle que le texte lui-même, sans jamais sortir du passage :\n\n${exactPartText}`;
        ws.send(JSON.stringify({ type: 'text', text: triggerPrompt }));
        return;
      }

      if (msg.type === 'outputTranscript' && msg.text) {
        transcriptBuffer += msg.text;
        callbacks.onTranscriptUpdate?.(transcriptBuffer.trim());
        return;
      }

      if (msg.type === 'audio' && msg.data && ctx) {
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const floatData = base64Pcm16ToFloat32(msg.data);
        const buffer = ctx.createBuffer(1, floatData.length, 24000);
        buffer.getChannelData(0).set(floatData);

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);

        const now = ctx.currentTime;
        if (nextStartTime < now) {
          nextStartTime = now + 0.02;
        }
        source.start(nextStartTime);
        nextStartTime += buffer.duration;
        activeSources.add(source);

        source.onended = () => {
          activeSources.delete(source);
          checkDoneAfterAudio();
        };
        return;
      }

      if (msg.type === 'turnComplete') {
        turnCompleteReceived = true;
        checkDoneAfterAudio();
        return;
      }

      if (msg.type === 'error' || msg.type === 'closed') {
        if (activeSources.size === 0) {
          finishSession();
        } else {
          turnCompleteReceived = true;
        }
      }
    } catch {
      // Ignore malformed frame
    }
  };

  ws.onerror = () => {
    finishSession();
  };

  ws.onclose = () => {
    if (activeSources.size === 0) {
      finishSession();
    } else {
      turnCompleteReceived = true;
    }
  };
}

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { getSubjectTheme } from '../data/subjectThemes';
import { SubjectSelector } from './SubjectSelector';
import { getChaptersForSubject } from '../utils/storage';
import {
  Camera,
  Upload,
  Trash2,
  FileText,
  ArrowRight,
  Loader2,
  Sparkles,
  AlertCircle,
  FolderOpen,
  PlusCircle,
  CheckCircle2,
  Layers,
  Info,
  ScanText,
  Lock,
  RotateCcw,
} from 'lucide-react';
import { LionHeadIcon } from './LionHeadIcon';
import { SenegalFlagBadge } from './SenegalFlagBadge';
import { unlockWelcomeAudio } from '../utils/welcomeAudio';

export interface UploadedImage {
  file: File;
  preview: string;
  base64: string;
  mimeType: string;
}

export interface StagedOcrBatch {
  batchNumber: number;
  verbatimText: string;
  images: UploadedImage[];
  unreadableNotes: string[];
}

interface InputWorkspaceProps {
  onGenerate: (data: {
    subjectId: number;
    subjectName: string;
    textContent: string;
    ocrTranscript?: string;
    images: Array<{ mimeType: string; data: string }>;
    chapterTitle?: string;
    chapterNumber?: number;
    pageRange?: string;
    targetSheetId?: string;
    isFuseWithExisting?: boolean;
    isContinuation?: boolean;
  }) => Promise<void>;
  isLoading: boolean;
  loadingStep: string;
  error: string | null;
  language: 'fr' | 'en';
  onLoadSample?: (sampleIndex: number) => void;
  initialSubjectId?: number;
  initialChapterTitle?: string;
  initialChapterNumber?: number;
  initialImages?: UploadedImage[];
  initialTargetSheetId?: string;
  initialTextContent?: string;
}

export const InputWorkspace: React.FC<InputWorkspaceProps> = ({
  onGenerate,
  isLoading,
  loadingStep,
  error,
  language,
  initialSubjectId = 0,
  initialChapterTitle = '',
  initialChapterNumber = 1,
  initialImages = [],
  initialTargetSheetId = '',
  initialTextContent = '',
}) => {
  const [selectedSubjectId, setSelectedSubjectId] = useState<number>(initialSubjectId);
  const [textContent, setTextContent] = useState<string>(initialTextContent);
  const [images, setImages] = useState<UploadedImage[]>(initialImages);

  // Two-stage OCR staging state (OCR all lots of the SAME chapter BEFORE generating sheet)
  const [stagedBatches, setStagedBatches] = useState<StagedOcrBatch[]>([]);
  const [isOcrLoading, setIsOcrLoading] = useState<boolean>(false);
  const [ocrProgress, setOcrProgress] = useState<string>('');
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [detectedChapterLock, setDetectedChapterLock] = useState<{
    title?: string;
    number?: number;
  } | null>(null);

  // Chapter Organization State
  const [chapterMode, setChapterMode] = useState<'auto' | 'existing' | 'new'>(
    initialChapterTitle ? 'existing' : 'auto'
  );
  const [selectedExistingChapter, setSelectedExistingChapter] = useState<string>(initialChapterTitle);
  const [newChapterNumber, setNewChapterNumber] = useState<number>(initialChapterNumber);
  const [newChapterTitle, setNewChapterTitle] = useState<string>(initialChapterTitle);

  // Focus Mode / Batching State (e.g., Photos 1 to 4)
  const [batchPreset, setBatchPreset] = useState<'batch1' | 'batch2' | 'all' | 'custom'>('batch1');
  const [batchStart, setBatchStart] = useState<number>(1);
  const [batchEnd, setBatchEnd] = useState<number>(4);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const isFr = language === 'fr';
  const currentTheme = getSubjectTheme(selectedSubjectId);

  // Load existing chapters for this subject
  const existingChapters = useMemo(() => {
    return getChaptersForSubject(selectedSubjectId);
  }, [selectedSubjectId]);

  // If initial subject changes or has existing chapters
  useEffect(() => {
    if (existingChapters.length > 0 && chapterMode === 'existing' && !selectedExistingChapter) {
      setSelectedExistingChapter(existingChapters[0].title);
    }
  }, [existingChapters, chapterMode, selectedExistingChapter]);

  // Adjust batch preset when images change
  useEffect(() => {
    if (images.length <= 4) {
      setBatchPreset('all');
      setBatchStart(1);
      setBatchEnd(Math.max(1, images.length));
    } else {
      if (batchPreset === 'batch1') {
        setBatchStart(1);
        setBatchEnd(4);
      } else if (batchPreset === 'batch2') {
        setBatchStart(5);
        setBatchEnd(images.length);
      } else if (batchPreset === 'all') {
        setBatchStart(1);
        setBatchEnd(images.length);
      }
    }
  }, [images.length, batchPreset]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const newImgs: UploadedImage[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const hasImageExt = /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(file.name || '');
      if (!file.type.startsWith('image/') && !hasImageExt) continue;

      const preview = URL.createObjectURL(file);
      try {
        const base64 = await optimizeAndConvertToBase64(file);
        newImgs.push({
          file,
          preview,
          base64,
          mimeType: 'image/jpeg',
        });
      } catch (err) {
        console.warn("Image optimization fallback:", err);
        const fallbackBase64 = await fileToBase64(file);
        newImgs.push({
          file,
          preview,
          base64: fallbackBase64,
          mimeType: file.type || 'image/jpeg',
        });
      }
    }

    setImages((prev) => {
      const combined = [...prev, ...newImgs].slice(0, 12);
      return combined;
    });
  };

  const optimizeAndConvertToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);

      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        const maxDimension = 1600;
        let width = img.width;
        let height = img.height;

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error("Unable to create canvas context"));
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
        const commaIdx = dataUrl.indexOf(',');
        resolve(commaIdx >= 0 ? dataUrl.substring(commaIdx + 1) : dataUrl);
      };

      img.onerror = (e) => {
        URL.revokeObjectURL(objectUrl);
        reject(e);
      };

      img.src = objectUrl;
    });
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        const commaIdx = result.indexOf(',');
        resolve(commaIdx >= 0 ? result.substring(commaIdx + 1) : result);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const removeImage = (index: number) => {
    setImages((prev) => {
      const target = prev[index];
      if (target?.preview?.startsWith('blob:')) {
        URL.revokeObjectURL(target.preview);
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  // Determine which images are included in the active focus batch
  const activeBatchImages = useMemo(() => {
    if (images.length === 0) return [];
    if (batchPreset === 'all' || images.length <= 4) {
      return images;
    }
    const start = Math.max(1, batchStart);
    const end = Math.min(images.length, batchEnd);
    return images.slice(start - 1, end);
  }, [images, batchPreset, batchStart, batchEnd]);

  // Resolve locked chapter metadata across all staged batches
  const resolveChapterMetadata = () => {
    let chapTitle: string | undefined = undefined;
    let chapNum: number | undefined = undefined;
    let targetSheetId: string | undefined = initialTargetSheetId || undefined;
    let isFuseWithExisting = false;

    if (chapterMode === 'existing' && selectedExistingChapter) {
      chapTitle = selectedExistingChapter;
      const found = existingChapters.find((c) => c.title === selectedExistingChapter);
      chapNum = found?.chapterNumber || 1;
      targetSheetId = targetSheetId || found?.primarySheetId;
      isFuseWithExisting = true;
    } else if (chapterMode === 'new' && newChapterTitle.trim()) {
      chapTitle = newChapterTitle.trim();
      chapNum = newChapterNumber || 1;
    } else if (detectedChapterLock?.title || detectedChapterLock?.number) {
      chapTitle = detectedChapterLock.title;
      chapNum = detectedChapterLock.number;
    }

    return { chapTitle, chapNum, targetSheetId, isFuseWithExisting };
  };

  // Stage 1 / Continuation: Run verbatim OCR ONLY (no explanations/tension/premise yet)
  const handleRunOcrBatch = async () => {
    if (activeBatchImages.length === 0 && !textContent.trim()) {
      return;
    }

    setIsOcrLoading(true);
    setOcrError(null);
    setOcrProgress('');

    const nextBatchNumber = stagedBatches.length + 1;
    const isContinuationLot =
      stagedBatches.length > 0 || chapterMode === 'existing' || Boolean(initialTargetSheetId);
    const basePageOffset = stagedBatches.reduce((sum, b) => sum + b.images.length, 0) + 1;

    const callOcrApiChunk = async (
      chunkImgs: UploadedImage[],
      chunkIdx: number,
      includeText: boolean
    ) => {
      const payload = JSON.stringify({
        images: chunkImgs.map((img) => ({
          mimeType: img.mimeType,
          data: img.base64,
        })),
        textContent: includeText ? textContent.trim() : '',
        subjectName: isFr ? currentTheme.nameFr : currentTheme.nameEn,
        batchNumber: nextBatchNumber,
        isContinuation: isContinuationLot || chunkIdx > 0,
        pageOffset: basePageOffset + chunkIdx * 3,
        language,
      });

      const doFetch = async () => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 55000);
        try {
          const resp = await fetch('/api/ocr-batch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
            signal: controller.signal,
          });
          const ct = resp.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            return { ok: resp.ok, json: await resp.json() };
          }
          await resp.text();
          return {
            ok: false,
            json: {
              success: false,
              retryable: true,
              error: isFr
                ? "Les serveurs OCR sont momentanément occupés. Veuillez réessayer dans un instant."
                : "OCR servers are temporarily busy. Please try again shortly.",
            },
          };
        } catch (err: any) {
          const isAbort = err?.name === 'AbortError';
          return {
            ok: false,
            json: {
              success: false,
              retryable: true,
              error: isAbort
                ? isFr
                  ? "Le délai de réponse OCR a expiré. Nouvelle tentative..."
                  : "OCR request timed out."
                : err?.message || (isFr ? "Erreur réseau OCR." : "OCR network error."),
            },
          };
        } finally {
          clearTimeout(timeoutId);
        }
      };

      let attemptRes = await doFetch();
      if ((!attemptRes.ok || !attemptRes.json?.success) && attemptRes.json?.retryable && !attemptRes.json?.quotaExceeded) {
        setOcrProgress(
          isFr ? 'Nouvelle tentative OCR automatique...' : 'Retrying OCR automatically...'
        );
        await new Promise((resolve) => setTimeout(resolve, 1500));
        attemptRes = await doFetch();
      }
      return attemptRes;
    };

    try {
      const CLIENT_CHUNK_SIZE = 3;
      const chunks: UploadedImage[][] = [];
      if (activeBatchImages.length === 0) {
        chunks.push([]);
      } else {
        for (let i = 0; i < activeBatchImages.length; i += CLIENT_CHUNK_SIZE) {
          chunks.push(activeBatchImages.slice(i, i + CLIENT_CHUNK_SIZE));
        }
      }

      const verbatimParts: string[] = [];
      const collectedUnreadable: string[] = [];
      let detectedTitle: string | undefined;
      let detectedNumber: number | undefined;

      for (let i = 0; i < chunks.length; i++) {
        if (chunks[i].length > 0 && chunks.length > 1) {
          setOcrProgress(
            isFr
              ? `Lecture OCR (${i + 1} / ${chunks.length})...`
              : `Scanning OCR (${i + 1} / ${chunks.length})...`
          );
        } else {
          setOcrProgress(
            isFr
              ? "Lecture OCR de la leçon en cours..."
              : "Running lesson OCR..."
          );
        }

        const { ok, json: result } = await callOcrApiChunk(chunks[i], i, i === 0);

        if (!ok || !result?.success) {
          const friendlyErr =
            result?.error || (isFr ? "Erreur lors de la transcription OCR." : "OCR failed.");
          setOcrError(friendlyErr);
          return;
        }

        const chunkText = String(result.verbatimText || '').trim();
        if (chunkText) verbatimParts.push(chunkText);
        if (Array.isArray(result.unreadableNotes)) {
          collectedUnreadable.push(...result.unreadableNotes);
        }
        if (i === 0) {
          detectedTitle = result.detectedChapterTitle || undefined;
          detectedNumber = result.detectedChapterNumber || undefined;
        }
      }

      const verbatim = verbatimParts.join('\n\n').trim();
      if (!verbatim) {
        setOcrError(
          isFr
            ? "Aucun texte exploitable n'a pu être extrait."
            : "No readable text could be extracted."
        );
        return;
      }

      setStagedBatches((prev) => [
        ...prev,
        {
          batchNumber: nextBatchNumber,
          verbatimText: verbatim,
          images: activeBatchImages,
          unreadableNotes: Array.from(new Set(collectedUnreadable)),
        },
      ]);

      // Lock chapter metadata from Lot 1 if auto mode detected a chapter
      if (
        nextBatchNumber === 1 &&
        chapterMode === 'auto' &&
        (detectedTitle || detectedNumber)
      ) {
        setDetectedChapterLock({
          title: detectedTitle,
          number: detectedNumber,
        });
      }

      // Remove scanned images from pending queue (keeping any remaining un-scanned photos ready as next lot)
      const scannedSet = new Set(activeBatchImages);
      setImages((prev) => prev.filter((img) => !scannedSet.has(img)));
      setTextContent('');
      setBatchPreset('batch1');
    } catch (err: any) {
      console.warn('OCR batch error:', err?.message || err);
      setOcrError(
        err?.message || (isFr ? "Impossible de transcrire ce lot." : "Failed to transcribe this batch.")
      );
    } finally {
      setIsOcrLoading(false);
      setOcrProgress('');
    }
  };

  const handleUpdateStagedBatchText = (batchNumber: number, newText: string) => {
    setStagedBatches((prev) =>
      prev.map((b) => (b.batchNumber === batchNumber ? { ...b, verbatimText: newText } : b))
    );
  };

  const handleRemoveStagedBatch = (batchNumber: number) => {
    setStagedBatches((prev) =>
      prev
        .filter((b) => b.batchNumber !== batchNumber)
        .map((b, idx) => ({ ...b, batchNumber: idx + 1 }))
    );
  };

  const handleResetStagedOcr = () => {
    setStagedBatches([]);
    setDetectedChapterLock(null);
    setOcrError(null);
  };

  // Stage 2: User confirmed there are no more continuation lots -> Generate the full sheet without omissions or summaries
  const handleFinalizeAndGenerate = () => {
    if (stagedBatches.length === 0 || isLoading || isOcrLoading) return;

    unlockWelcomeAudio();

    const { chapTitle, chapNum, targetSheetId, isFuseWithExisting } = resolveChapterMetadata();

    // Combine all staged segments seamlessly as one continuous lesson
    const combinedVerbatimText = stagedBatches
      .map((b) => b.verbatimText.trim())
      .filter(Boolean)
      .join('\n\n');

    // Collect all unique images across all uploads so every photo is saved on the lesson
    const allStagedImages: UploadedImage[] = [];
    const seenData = new Set<string>();
    for (const batch of stagedBatches) {
      for (const img of batch.images) {
        if (!seenData.has(img.base64)) {
          seenData.add(img.base64);
          allStagedImages.push(img);
        }
      }
    }

    onGenerate({
      subjectId: selectedSubjectId,
      subjectName: isFr ? currentTheme.nameFr : currentTheme.nameEn,
      textContent: combinedVerbatimText,
      ocrTranscript: combinedVerbatimText,
      images: allStagedImages.map((img) => ({
        mimeType: img.mimeType,
        data: img.base64,
      })),
      chapterTitle: chapTitle,
      chapterNumber: chapNum,
      pageRange: undefined,
      targetSheetId,
      isFuseWithExisting,
      isContinuation: isFuseWithExisting || Boolean(targetSheetId),
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (stagedBatches.length === 0) {
      handleRunOcrBatch();
    } else {
      handleFinalizeAndGenerate();
    }
  };

  const { chapTitle: resolvedChapTitle, chapNum: resolvedChapNum } = resolveChapterMetadata();
  const totalStagedPhotos = stagedBatches.reduce((sum, b) => sum + b.images.length, 0);

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      {/* Editorial Header Banner */}
      <div className="mb-8 text-center sm:text-left">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#166534]/25 dark:border-[#86EFAC]/30 bg-white dark:bg-[#1E1E1C] text-[#166534] dark:text-[#86EFAC] text-xs font-mono font-semibold uppercase tracking-wider mb-3 shadow-xs">
          <LionHeadIcon size={18} className="text-[#166534] dark:text-[#FACC15]" />
          <span>{isFr ? "Atelier Jang & Révision d'Excellence · Teranga Académique" : "Jang Studio & Academic Excellence · Senegalese Teranga"}</span>
          <SenegalFlagBadge className="w-5 h-3.5 ml-0.5" />
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-[#1E1E1C] dark:text-[#ECEBE6] mb-3">
          {isFr ? "Transforme ton cours en fiche d'excellence" : "Turn your course notes into a master study sheet"}
        </h1>
        <p className="text-sm sm:text-base text-[#5A5952] dark:text-[#A3A29B] max-w-3xl leading-relaxed">
          {isFr
            ? "100% fidèle au cahier : définitions exactes du professeur, formules certifiées et résolution pas à pas sans omission. Conçu pour les élèves et étudiants sénégalais (Baccalauréat Séries L, S, G/STEG, Universités UCAD, UGB, BTS & Concours). Vos chapitres et photos restent enregistrés en local."
            : "100% faithful to class notes: exact definitions, teacher formulas, and step-by-step resolution without shortcuts. Tailored for Senegalese academic standards (Baccalaureat L/S/G, UCAD, UGB, BTS & Grand Competitions). Organized locally."}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Step 1: Subject Selection */}
        <div className="liquid-glass-card p-5 sm:p-6 rounded-[26px]">
          <SubjectSelector
            selectedId={selectedSubjectId}
            onSelect={setSelectedSubjectId}
            language={language}
          />
        </div>

        {/* Step 2: Chapter Management & Sectioning */}
        <div className="liquid-glass-card p-5 sm:p-6 rounded-[26px] space-y-4">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-[#66665F] dark:text-[#A3A29B] flex items-center gap-1.5">
              <FolderOpen className="w-4 h-4 text-[#2F5D50] dark:text-[#7FC4AF]" />
              <span>{isFr ? "2. Organisation par chapitre (Stockage local) :" : "2. Chapter organization (Local storage):"}</span>
            </label>
            <span className="text-[11px] font-mono text-[#8C8B82]">
              {existingChapters.length} {isFr ? "chapitres enregistrés" : "existing chapters"}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Auto-detect Mode */}
            <button
              type="button"
              onClick={() => setChapterMode('auto')}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                chapterMode === 'auto'
                  ? 'border-[#2F5D50] dark:border-[#7FC4AF] bg-[#2F5D50]/10 dark:bg-[#7FC4AF]/15 ring-1 ring-[#2F5D50] backdrop-blur-md'
                  : 'liquid-glass-surface hover:border-white/60 dark:hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                  {isFr ? "✨ Détection automatique" : "✨ Auto detection"}
                </span>
                {chapterMode === 'auto' && <CheckCircle2 className="w-3.5 h-3.5 text-[#2F5D50] dark:text-[#7FC4AF]" />}
              </div>
              <p className="text-[11px] text-[#66665F] dark:text-[#A3A29B] leading-tight">
                {isFr
                  ? "L'IA détecte 'Chapitre...' dans l'OCR ou l'intègre au chapitre courant."
                  : "AI detects 'Chapter...' from OCR or links to active course."}
              </p>
            </button>

            {/* Existing Chapter / Same-Chapter Continuation Mode */}
            <button
              type="button"
              onClick={() => setChapterMode('existing')}
              disabled={existingChapters.length === 0 || stagedBatches.length > 0}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                chapterMode === 'existing'
                  ? 'border-[#166534] dark:border-[#86EFAC] bg-[#166534]/10 dark:bg-[#86EFAC]/15 ring-1 ring-[#166534] backdrop-blur-md'
                  : 'liquid-glass-surface hover:border-white/60 dark:hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                  {isFr ? "📁 Compléter la même leçon" : "📁 Continue same lesson"}
                </span>
                {chapterMode === 'existing' && <CheckCircle2 className="w-3.5 h-3.5 text-[#166534] dark:text-[#86EFAC]" />}
              </div>
              <p className="text-[11px] text-[#66665F] dark:text-[#A3A29B] leading-tight">
                {isFr
                  ? "Ajouter d'autres documents à une leçon existante dans une continuité unique."
                  : "Add more notes to an existing lesson continuously."}
              </p>
            </button>

            {/* Explicit New Chapter Mode */}
            <button
              type="button"
              onClick={() => setChapterMode('new')}
              disabled={stagedBatches.length > 0}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                chapterMode === 'new'
                  ? 'border-[#166534] dark:border-[#86EFAC] bg-[#166534]/10 dark:bg-[#86EFAC]/15 ring-1 ring-[#166534] backdrop-blur-md'
                  : 'liquid-glass-surface hover:border-white/60 dark:hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                  {isFr ? "➕ Nouveau chapitre" : "➕ New chapter"}
                </span>
                {chapterMode === 'new' && <CheckCircle2 className="w-3.5 h-3.5 text-[#166534] dark:text-[#86EFAC]" />}
              </div>
              <p className="text-[11px] text-[#66665F] dark:text-[#A3A29B] leading-tight">
                {isFr
                  ? "Créer une nouvelle fiche dédiée avec un nouveau numéro de chapitre."
                  : "Create a distinct new sheet and chapter."}
              </p>
            </button>
          </div>

          {/* Conditional Input based on mode */}
          {chapterMode === 'existing' && (
            <div className="p-3 liquid-glass-surface rounded-2xl">
              <label className="text-[11px] font-mono text-[#78776F] dark:text-[#A3A29B] block mb-1.5">
                {isFr ? "Chapitre existant à poursuivre (la suite sera fusionnée dans la même fiche) :" : "Existing chapter to continue (fused into the same sheet):"}
              </label>
              <select
                value={selectedExistingChapter}
                onChange={(e) => setSelectedExistingChapter(e.target.value)}
                disabled={stagedBatches.length > 0}
                className="w-full p-2.5 rounded-xl border border-white/50 dark:border-white/15 bg-white/75 dark:bg-[#22221F]/80 backdrop-blur-sm text-xs font-medium text-[#1E1E1C] dark:text-[#ECEBE6] focus:outline-none focus:ring-1 focus:ring-[#166534] disabled:opacity-60"
              >
                {existingChapters.map((chap) => (
                  <option key={chap.id} value={chap.title}>
                    Chapitre {chap.chapterNumber} : {chap.title} ({chap.count} {chap.count > 1 ? 'fiches fusionnées' : 'fiche'})
                  </option>
                ))}
              </select>
            </div>
          )}

          {chapterMode === 'new' && (
            <div className="p-3 liquid-glass-surface rounded-2xl grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-1">
                <label className="text-[11px] font-mono text-[#78776F] dark:text-[#A3A29B] block mb-1">
                  {isFr ? "N° Chapitre :" : "Chapter #:"}
                </label>
                <input
                  type="number"
                  min="1"
                  value={newChapterNumber}
                  onChange={(e) => setNewChapterNumber(parseInt(e.target.value) || 1)}
                  disabled={stagedBatches.length > 0}
                  className="w-full p-2.5 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] bg-white dark:bg-[#22221F] text-xs font-medium text-[#1E1E1C] dark:text-[#ECEBE6] disabled:opacity-60"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="text-[11px] font-mono text-[#78776F] dark:text-[#A3A29B] block mb-1">
                  {isFr ? "Titre complet du chapitre :" : "Chapter title:"}
                </label>
                <input
                  type="text"
                  value={newChapterTitle}
                  onChange={(e) => setNewChapterTitle(e.target.value)}
                  disabled={stagedBatches.length > 0}
                  placeholder={isFr ? "Ex: Les mécanismes de la politique monétaire" : "Ex: Macroeconomic policy"}
                  className="w-full p-2.5 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] bg-white dark:bg-[#22221F] text-xs font-medium text-[#1E1E1C] dark:text-[#ECEBE6] disabled:opacity-60"
                />
              </div>
            </div>
          )}

          {/* Chapter Continuity Lock Indicator once Lot 1 OCR is done */}
          {stagedBatches.length > 0 && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 flex items-center justify-between gap-2 text-xs text-emerald-900 dark:text-emerald-200">
              <div className="flex items-center gap-2">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isFr
                    ? `Leçon unique verrouillée${
                        resolvedChapTitle
                          ? ` : ${resolvedChapTitle}`
                          : ''
                      }.`
                    : `Single continuous lesson locked${
                        resolvedChapTitle
                          ? `: ${resolvedChapTitle}`
                          : ''
                      }.`}
                </span>
              </div>
              <button
                type="button"
                onClick={handleResetStagedOcr}
                disabled={isLoading || isOcrLoading}
                className="text-[11px] font-medium underline hover:opacity-80 flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-40"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{isFr ? "Tout réinitialiser" : "Reset"}</span>
              </button>
            </div>
          )}
        </div>

        {/* POST-OCR STAGING & CONTINUOUS LESSON PANEL */}
        {stagedBatches.length > 0 && (
          <div className="liquid-glass-dynamic p-5 sm:p-6 rounded-[26px] space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-black/10 dark:border-white/10 pb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider font-bold text-[#166534] dark:text-[#86EFAC] mb-1">
                  <ScanText className="w-3.5 h-3.5" />
                  <span>
                    {isFr
                      ? `OCR prêt · ${totalStagedPhotos} photo(s) · Une seule leçon continue`
                      : `OCR ready · ${totalStagedPhotos} photo(s) · Single continuous lesson`}
                  </span>
                </div>
                <h2 className="font-serif text-lg sm:text-xl font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                  {isFr
                    ? "Vérifie l'OCR & ajoute d'autres photos de la leçon si besoin"
                    : "Review OCR & add more photos of this lesson if needed"}
                </h2>
                <p className="text-xs text-[#5A5952] dark:text-[#A3A29B] mt-1 leading-relaxed">
                  {isFr
                    ? "Tout est transcrit mot à mot en une seule leçon continue, sans omission ni résumé. S'il reste des photos à ajouter pour cette même leçon, importe-les ci-dessous ; sinon, clique sur le bouton vert pour finaliser."
                    : "Everything is transcribed verbatim as one continuous lesson. Upload any additional photos for this same lesson below, or finalize now."}
                </p>
              </div>
              <span className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-xl liquid-glass-surface text-[#2F5D50] dark:text-[#7FC4AF] text-xs font-semibold">
                <Layers className="w-3.5 h-3.5" />
                <span>{isFr ? "Leçon unique continue" : "Single continuous lesson"}</span>
              </span>
            </div>

            {/* Staged Verbatim Previews */}
            <div className="space-y-4">
              {stagedBatches.map((batch, idx) => (
                <div
                  key={batch.batchNumber}
                  className="p-4 rounded-2xl liquid-glass-surface space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#2F5D50] text-white text-[11px] font-mono font-bold">
                        {isFr ? `Extrait ${idx + 1}` : `Part ${idx + 1}`}
                      </span>
                      <span className="text-xs font-semibold text-[#1E1E1C] dark:text-[#ECEBE6]">
                        {isFr ? "Continuité directe de la leçon" : "Continuous lesson transcript"}
                      </span>
                      <span className="text-[11px] font-mono text-[#78776F] dark:text-[#A3A29B]">
                        · {batch.images.length} {isFr ? "photo(s)" : "photo(s)"}
                      </span>
                    </div>

                    {stagedBatches.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveStagedBatch(batch.batchNumber)}
                        disabled={isLoading || isOcrLoading}
                        className="text-[11px] text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{isFr ? "Retirer" : "Remove"}</span>
                      </button>
                    )}
                  </div>

                  {batch.images.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {batch.images.map((img, imgIdx) => (
                        <img
                          key={imgIdx}
                          src={img.preview}
                          alt={`Doc ${idx + 1} - ${imgIdx + 1}`}
                          className="w-12 h-12 rounded-lg object-cover border border-[#D5D3CA] dark:border-[#3E3E38]"
                        />
                      ))}
                    </div>
                  )}

                  <textarea
                    rows={5}
                    value={batch.verbatimText}
                    onChange={(e) => handleUpdateStagedBatchText(batch.batchNumber, e.target.value)}
                    className="w-full p-3 rounded-lg border border-[#D5D3CA] dark:border-[#3E3E38] bg-white dark:bg-[#22221F] text-xs font-mono leading-relaxed text-[#1E1E1C] dark:text-[#ECEBE6] focus:outline-none focus:ring-1 focus:ring-[#2F5D50] resize-y"
                  />

                  {batch.unreadableNotes.length > 0 && (
                    <div className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-lg px-3 py-2">
                      <strong>{isFr ? "Passages flous signalés :" : "Unclear passages noted:"}</strong>{' '}
                      {batch.unreadableNotes.join(' · ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Step 3: Upload Course Notes */}
        <div className="liquid-glass-card p-5 sm:p-6 rounded-[26px] space-y-5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold text-[#66665F] dark:text-[#A3A29B] flex items-center gap-1.5">
              {stagedBatches.length > 0 && <PlusCircle className="w-4 h-4 text-[#166534] dark:text-[#86EFAC]" />}
              <span>
                {stagedBatches.length > 0
                  ? isFr
                    ? "Ajouter d'autres photos à cette même leçon :"
                    : "Add more photos to this same lesson:"
                  : isFr
                  ? "3. Photos de ton cours (Fiches, polycopiés, cahier d'exercices) :"
                  : "3. Photos of your course notes (Handouts, exercise book):"}
              </span>
            </label>
            <span className="text-xs font-mono text-[#8C8B82]">
              {images.length} {isFr ? "en attente d'OCR" : "pending OCR"}
            </span>
          </div>

          {/* Hidden inputs */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => handleFiles(e.target.files)}
            accept="image/*"
            multiple
            className="hidden"
          />
          <input
            type="file"
            ref={cameraInputRef}
            onChange={(e) => handleFiles(e.target.files)}
            accept="image/*"
            capture="environment"
            className="hidden"
          />

          {/* Action buttons for upload and camera */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isOcrLoading || isLoading}
              className="p-4 border-2 border-dashed border-[#2F5D50]/35 dark:border-[#7FC4AF]/30 hover:border-[#2F5D50] dark:hover:border-[#7FC4AF] rounded-2xl flex items-center justify-center gap-3 liquid-glass-surface transition-all group cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-5 h-5 text-[#66665F] group-hover:text-[#2F5D50] transition-colors" />
              <div className="text-left">
                <span className="text-xs font-semibold text-[#1E1E1C] dark:text-[#ECEBE6] block">
                  {stagedBatches.length > 0
                    ? isFr
                      ? "Importer d'autres photos de la leçon"
                      : "Upload more lesson photos"
                    : isFr
                    ? "Importer des photos ou scans"
                    : "Upload photos or scans"}
                </span>
                <span className="text-[11px] text-[#8C8B82] block">
                  {isFr ? "JPG, PNG, HEIC (jusqu'à 12 photos par envoi)" : "JPG, PNG, HEIC (up to 12 photos)"}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              disabled={isOcrLoading || isLoading}
              className="p-4 border-2 border-dashed border-[#2F5D50]/35 dark:border-[#7FC4AF]/30 hover:border-[#2F5D50] dark:hover:border-[#7FC4AF] rounded-2xl flex items-center justify-center gap-3 liquid-glass-surface transition-all group cursor-pointer disabled:opacity-50"
            >
              <Camera className="w-5 h-5 text-[#66665F] group-hover:text-[#2F5D50] transition-colors" />
              <div className="text-left">
                <span className="text-xs font-semibold text-[#1E1E1C] dark:text-[#ECEBE6] block">
                  {stagedBatches.length > 0
                    ? isFr
                      ? "Prendre une autre photo de la leçon"
                      : "Capture another lesson photo"
                    : isFr
                    ? "Prendre une photo directe"
                    : "Take live photo"}
                </span>
                <span className="text-[11px] text-[#8C8B82] block">
                  {isFr ? "Depuis ton smartphone ou tablette" : "From mobile camera"}
                </span>
              </div>
            </button>
          </div>

          {/* Smart Split Hint when photos > 4 */}
          {images.length > 4 && (
            <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 space-y-3">
              <div className="flex items-start gap-2.5">
                <Info className="w-4 h-4 text-amber-800 dark:text-amber-300 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-bold text-amber-900 dark:text-amber-200">
                    {isFr
                      ? "Lecture OCR progressive recommandée"
                      : "Progressive OCR scan recommended"}
                  </h4>
                  <p className="text-xs text-amber-800/90 dark:text-amber-300/80 mt-0.5 leading-relaxed">
                    {isFr
                      ? `Vous avez ${images.length} photos en attente. Pour garantir une transcription OCR fidèle sans omission, scannez d'abord les premières puis ajoutez les suivantes dans la même leçon.`
                      : `You have ${images.length} pending photos. Scan a few first then append the remaining ones into the same continuous lesson.`}
                  </p>
                </div>
              </div>

              {/* Selection Chips */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setBatchPreset('batch1');
                    setBatchStart(1);
                    setBatchEnd(Math.min(4, images.length));
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    batchPreset === 'batch1'
                      ? 'bg-amber-800 text-white shadow-sm'
                      : 'bg-white dark:bg-[#1E1E1C] text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-900'
                  }`}
                >
                  {isFr ? `🎯 4 premières photos d'abord (Recommandé)` : `🎯 First 4 photos first`}
                </button>

                {images.length > 4 && (
                  <button
                    type="button"
                    onClick={() => {
                      setBatchPreset('batch2');
                      setBatchStart(5);
                      setBatchEnd(images.length);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      batchPreset === 'batch2'
                        ? 'bg-amber-800 text-white shadow-sm'
                        : 'bg-white dark:bg-[#1E1E1C] text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-900'
                    }`}
                  >
                    {isFr ? `Photos suivantes (à partir de #5)` : `Remaining photos (from #5)`}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setBatchPreset('all');
                    setBatchStart(1);
                    setBatchEnd(images.length);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                    batchPreset === 'all'
                      ? 'bg-stone-800 text-white dark:bg-stone-200 dark:text-black'
                      : 'bg-white dark:bg-[#1E1E1C] text-[#66665F] border border-[#D5D3CA]'
                  }`}
                >
                  {isFr ? `Scanner les ${images.length} photos d'un coup` : `Scan all ${images.length} at once`}
                </button>
              </div>
            </div>
          )}

          {/* Thumbnails Gallery */}
          {images.length > 0 && (
            <div className="pt-2">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-mono text-[#8C8B82]">
                  {isFr
                    ? `Photos en attente d'OCR (${activeBatchImages.length} sélectionnées) :`
                    : `Pending photos (${activeBatchImages.length} selected for OCR):`}
                </span>
                {images.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      images.forEach((img) => {
                        if (img.preview?.startsWith('blob:')) URL.revokeObjectURL(img.preview);
                      });
                      setImages([]);
                    }}
                    className="text-[11px] text-[#8C8B82] hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    {isFr ? "Tout effacer" : "Clear all"}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                {images.map((img, idx) => {
                  const photoNum = idx + 1;
                  const isInBatch =
                    batchPreset === 'all' ||
                    images.length <= 4 ||
                    (photoNum >= batchStart && photoNum <= batchEnd);

                  return (
                    <div
                      key={idx}
                      className={`relative group h-28 rounded-xl overflow-hidden border-2 transition-all ${
                        isInBatch
                          ? 'border-[#2F5D50] dark:border-[#7FC4AF] shadow-md ring-2 ring-[#2F5D50]/20'
                          : 'border-dashed border-[#D5D3CA] dark:border-[#3E3E38] opacity-50 grayscale hover:grayscale-0'
                      }`}
                    >
                      <img
                        src={img.preview}
                        alt={`Note ${photoNum}`}
                        className="w-full h-full object-cover"
                      />

                      {/* Status chip */}
                      <span
                        className={`absolute top-1 left-1 text-[9px] font-mono px-1.5 py-0.5 rounded shadow-sm ${
                          isInBatch
                            ? 'bg-[#2F5D50] text-white'
                            : 'bg-black/70 text-white'
                        }`}
                      >
                        #{photoNum} {isInBatch ? '✓' : 'En attente'}
                      </span>

                      {/* Delete button */}
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <button
                          type="button"
                          onClick={() => removeImage(idx)}
                          className="p-1.5 bg-red-600 text-white rounded-full hover:bg-red-700 transition-colors shadow-sm cursor-pointer"
                          title={isFr ? "Supprimer cette photo" : "Delete photo"}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Step 4: Text Paste Area */}
          <div className="pt-2 border-t border-[#E7E5DC] dark:border-[#2D2D29]">
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="course-text" className="text-xs font-semibold text-[#66665F] dark:text-[#A3A29B] flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                <span>
                  {stagedBatches.length > 0
                    ? isFr
                      ? "Ou colle du texte complémentaire pour cette leçon :"
                      : "Or paste additional text for this lesson:"
                    : isFr
                    ? "4. Ou colle le texte brut de ton cours :"
                    : "4. Or paste raw course text:"}
                </span>
              </label>
              {textContent && (
                <button
                  type="button"
                  onClick={() => setTextContent('')}
                  className="text-[11px] text-[#8C8B82] hover:text-red-600 transition-colors cursor-pointer"
                >
                  {isFr ? "Effacer" : "Clear"}
                </button>
              )}
            </div>

            <textarea
              id="course-text"
              rows={stagedBatches.length > 0 ? 3 : 4}
              value={textContent}
              onChange={(e) => setTextContent(e.target.value)}
              placeholder={
                stagedBatches.length > 0
                  ? isFr
                    ? "Colle ici le reste du cours pour cette même leçon..."
                    : "Paste additional course text for this same lesson here..."
                  : isFr
                  ? "Colle ici des extraits de cours, définitions, formules ou notes prises en classe..."
                  : "Paste excerpts, formulas, definitions, or notes taken during class here..."
              }
              className="w-full p-3.5 rounded-2xl liquid-glass-surface text-sm text-[#1E1E1C] dark:text-[#ECEBE6] placeholder:text-[#9E9D95] focus:outline-none focus:ring-2 focus:ring-[#2F5D50] dark:focus:ring-[#7FC4AF] transition-all resize-y"
            />
          </div>

          {/* Inside staging mode: dedicated button to OCR additional documents */}
          {stagedBatches.length > 0 && (
            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-[11px] text-[#66665F] dark:text-[#A3A29B]">
                {images.length === 0 && !textContent.trim()
                  ? isFr
                    ? "Importe d'autres photos ci-dessus pour les ajouter directement à cette même leçon."
                    : "Upload additional photos above to append directly to this same lesson."
                  : isFr
                  ? `${activeBatchImages.length} photo(s) prêtes à être ajoutées dans cette même leçon.`
                  : `${activeBatchImages.length} photo(s) ready to append to this lesson.`}
              </p>
              <button
                type="button"
                onClick={handleRunOcrBatch}
                disabled={isOcrLoading || isLoading || (images.length === 0 && !textContent.trim())}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 bg-[#2F5D50] hover:bg-[#23473d] dark:bg-[#2E6F5E] text-white transition-all shadow-sm cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {isOcrLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{ocrProgress || (isFr ? "Lecture OCR en cours..." : "Running OCR...")}</span>
                  </>
                ) : (
                  <>
                    <ScanText className="w-3.5 h-3.5" />
                    <span>
                      {isFr
                        ? "Ajouter à l'OCR de cette leçon"
                        : "Append to this lesson's OCR"}
                    </span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Error message callout (OCR or Generation) */}
        {(ocrError || error) && (
          <div className="p-4 rounded-xl border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-xs flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {ocrError
                    ? isFr
                      ? "Erreur lors de l'OCR :"
                      : "OCR failed:"
                    : isFr
                    ? "Impossible de générer la leçon :"
                    : "Generation failed:"}
                </p>
                <p className="mt-0.5">{ocrError || error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => (ocrError ? handleRunOcrBatch() : handleFinalizeAndGenerate())}
              disabled={isOcrLoading || isLoading}
              className="shrink-0 px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {isFr ? "Réessayer" : "Retry"}
            </button>
          </div>
        )}

        {/* Reminder if user has unscanned photos waiting while staged extracts exist */}
        {stagedBatches.length > 0 && (images.length > 0 || textContent.trim().length > 0) && (
          <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-xs flex items-center gap-2.5">
            <Info className="w-4 h-4 shrink-0" />
            <span>
              {isFr
                ? `Tu as encore ${images.length} photo(s) / texte en attente ci-dessus : clique sur « Ajouter à l'OCR de cette leçon » pour les inclure avant de finaliser.`
                : `You still have ${images.length} photo(s) / text pending above: click "Append to this lesson's OCR" before finalizing.`}
            </span>
          </div>
        )}

        {/* Submit Button & Status Indicator */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
          <div className="text-xs text-[#78776F] dark:text-[#A3A29B] flex items-center gap-2">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: currentTheme.accentColor }} />
            <span>
              {stagedBatches.length === 0
                ? isFr
                  ? `Étape 1/2 (OCR) · ${currentTheme.nameFr} · ${activeBatchImages.length} photo(s)`
                  : `Step 1/2 (OCR) · ${currentTheme.nameEn} · ${activeBatchImages.length} photo(s)`
                : isFr
                ? `Prêt · ${totalStagedPhotos} photo(s) réunies dans une seule leçon`
                : `Ready · ${totalStagedPhotos} photo(s) combined in one lesson`}
            </span>
          </div>

          {stagedBatches.length === 0 ? (
            <button
              type="submit"
              disabled={isOcrLoading || isLoading || (images.length === 0 && !textContent.trim())}
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2.5 transition-all shadow-md active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed text-white cursor-pointer"
              style={{
                backgroundColor: currentTheme.accentColor,
              }}
            >
              {isOcrLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{ocrProgress || (isFr ? "Lecture OCR en cours..." : "Running OCR...")}</span>
                </>
              ) : (
                <>
                  <ScanText className="w-4 h-4" />
                  <span>
                    {isFr
                      ? `1. Lancer l'OCR (${activeBatchImages.length > 0 ? `${activeBatchImages.length} photos` : 'Texte'})`
                      : `1. Run OCR (${activeBatchImages.length > 0 ? `${activeBatchImages.length} photos` : 'Text'})`}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          ) : (
            <button
              type="submit"
              disabled={isLoading || isOcrLoading}
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2.5 transition-all shadow-md active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed text-white cursor-pointer"
              style={{
                backgroundColor: '#166534',
              }}
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{loadingStep || (isFr ? "Génération complète de la leçon..." : "Generating complete lesson...")}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {isFr
                      ? `Finaliser la leçon (${totalStagedPhotos} photo${totalStagedPhotos > 1 ? 's' : ''})`
                      : `Finalize lesson (${totalStagedPhotos} photo${totalStagedPhotos > 1 ? 's' : ''})`}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          )}
        </div>
      </form>
    </div>
  );
};

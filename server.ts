import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, type FunctionDeclaration, type LiveServerMessage, Modality, ThinkingLevel, Type } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolvePort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    } else if (args[i].startsWith('--port=')) {
      const parsed = Number(args[i].slice('--port='.length));
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }
  if (process.env.NODE_ENV === 'production') {
    const envPort = Number(process.env.PORT);
    if (Number.isFinite(envPort) && envPort > 0) return envPort;
  }
  return 3000;
}

const app = express();
const PORT = resolvePort();

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function parseRetryDelaySeconds(message: string): number | null {
  const match = message.match(/retryDelay["']?\s*[:=]\s*["']?(\d+(?:\.\d+)?)s/i) ||
    message.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(\d+(?:\.\d+)?)s/i);
  if (!match) return null;
  if (match.length === 2) {
    return Number(match[1]) || 0;
  }
  const hours = Number(match[1] || 0);
  const mins = Number(match[2] || 0);
  const secs = Number(match[3] || 0);
  return hours * 3600 + mins * 60 + secs;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`TIMEOUT (${ms}ms) during ${label}`));
    }, ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function safeParseJsonObject(rawText: string): any {
  let cleaned = (rawText || '').trim();
  if (!cleaned) throw new Error('Empty JSON response');
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  }
  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Malformed JSON response');
  }
}

function safeParseOcrJson(rawText: string): {
  verbatim_text: string;
  detected_chapter_number?: number;
  detected_chapter_title?: string;
  unreadable_notes?: string[];
} {
  try {
    const parsed = safeParseJsonObject(rawText);
    if (parsed && typeof parsed.verbatim_text === 'string' && parsed.verbatim_text.trim()) {
      return parsed;
    }
  } catch {
    // Fall through to resilient recovery if JSON truncated mid-stream on dense pages
  }

  let cleaned = (rawText || '').trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  }

  // Attempt partial extraction of "verbatim_text": "..."
  const verbatimKeyMatch = cleaned.match(/"verbatim_text"\s*:\s*"([\s\S]*)$/);
  if (verbatimKeyMatch && verbatimKeyMatch[1]) {
    let rawBody = verbatimKeyMatch[1];
    // Trim trailing partial JSON fields if present
    const nextFieldMatch = rawBody.match(/",\s*"(?:detected_chapter_number|detected_chapter_title|unreadable_notes)"\s*:/);
    if (nextFieldMatch && typeof nextFieldMatch.index === 'number') {
      rawBody = rawBody.slice(0, nextFieldMatch.index);
    } else {
      rawBody = rawBody.replace(/"\s*\}\s*$/, '').replace(/"\s*$/, '');
    }
    const unescaped = rawBody
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '')
      .replace(/\\t/g, '\t')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\')
      .trim();

    if (unescaped.length > 0) {
      const chapNumMatch = cleaned.match(/"detected_chapter_number"\s*:\s*(\d+)/);
      const chapTitleMatch = cleaned.match(/"detected_chapter_title"\s*:\s*"([^"]*)"/);
      return {
        verbatim_text: unescaped,
        detected_chapter_number: chapNumMatch ? Number(chapNumMatch[1]) : undefined,
        detected_chapter_title: chapTitleMatch ? chapTitleMatch[1] : undefined,
        unreadable_notes: [],
      };
    }
  }

  // If the model returned plain non-JSON text directly, keep it rather than discarding OCR work
  if (cleaned && !cleaned.startsWith('{')) {
    return { verbatim_text: cleaned, unreadable_notes: [] };
  }

  throw new Error('Malformed OCR JSON response');
}

function classifyGeminiError(err: any): {
  isQuotaExceeded: boolean;
  isDailyQuota: boolean;
  isRateLimit: boolean;
  isTransient503: boolean;
  message: string;
} {
  const message = String(err?.message || err || '');
  const lower = message.toLowerCase();
  const has429 = message.includes('429') || message.includes('RESOURCE_EXHAUSTED');
  const retryDelaySec = parseRetryDelaySeconds(message);
  const hasPerMinute =
    lower.includes('perminute') ||
    lower.includes('per_minute') ||
    lower.includes('tokens per minute') ||
    lower.includes('requests per minute');
  const hasPerDay =
    lower.includes('perday') ||
    lower.includes('per_day') ||
    lower.includes('requests per day') ||
    (retryDelaySec !== null && retryDelaySec > 180) ||
    (lower.includes('"quotavalue":"0"') || lower.includes('limit: 0'));

  const isDailyQuota = has429 && hasPerDay && !hasPerMinute;
  const isRateLimit = has429 && !isDailyQuota;
  const isQuotaExceeded = isDailyQuota;
  const isTransient503 =
    !has429 &&
    (message.includes('503') ||
      message.includes('504') ||
      message.includes('408') ||
      lower.includes('overloaded') ||
      lower.includes('high demand') ||
      lower.includes('timeout') ||
      lower.includes('timed out') ||
      lower.includes('malformed ocr json') ||
      lower.includes('empty ocr response') ||
      lower.includes('econnreset') ||
      lower.includes('fetch failed') ||
      message.includes('UNAVAILABLE'));
  return { isQuotaExceeded, isDailyQuota, isRateLimit, isTransient503, message };
}

function buildFriendlyGeminiErrorMessage(
  classified: { isQuotaExceeded: boolean; isDailyQuota?: boolean; isRateLimit?: boolean; isTransient503: boolean; message: string },
  language: 'fr' | 'en',
  fallbackFr: string,
  fallbackEn: string
): { error: string; retryable: boolean; quotaExceeded: boolean } {
  const isFr = language === 'fr';
  if (classified.isRateLimit && !classified.isDailyQuota) {
    return {
      retryable: true,
      quotaExceeded: false,
      error: isFr
        ? "Limite momentanée de requêtes atteinte (trop de photos ou requêtes envoyées en quelques secondes). Patientez 10 à 20 secondes puis cliquez sur Réessayer."
        : "Temporary per-minute rate limit reached. Please wait 10–20 seconds and click Retry.",
    };
  }
  if (classified.isQuotaExceeded) {
    return {
      retryable: false,
      quotaExceeded: true,
      error: isFr
        ? "Quota gratuit de l'API Gemini dépassé pour aujourd'hui. Ajoutez une clé API avec facturation activée dans Settings > Secrets pour continuer immédiatement, ou réessayez après réinitialisation."
        : "Gemini API Free Tier daily quota exceeded. Select a billing-enabled API key in Settings > Secrets to continue immediately, or try again after quota reset.",
    };
  }
  if (classified.isTransient503) {
    return {
      retryable: true,
      quotaExceeded: false,
      error: isFr
        ? "Les serveurs de reconnaissance visuelle (OCR) sont momentanément surchargés. Veuillez réessayer dans quelques instants."
        : "The OCR vision servers are temporarily experiencing high demand. Please try again in a few moments.",
    };
  }
  return {
    retryable: false,
    quotaExceeded: false,
    error: classified.message || (isFr ? fallbackFr : fallbackEn),
  };
}

const SUBJECT_METHODOLOGY: Record<number, string> = {
  0: "Comptabilité Analytique : Charges fixes vs variables, coûts complets par centres d'analyse (clés de répartition primaire et secondaire), Marge sur Coût Variable (MSCV), Seuil de Rentabilité (SR en valeur et en volume), Point Mort en jours (année commerciale 360 jours), méthode ABC, coût marginal.",
  1: "Analyse Financière : Bilan fonctionnel (Emplois/Ressources stables, Actif/Passif circulant, FRNG, BFR, Trésorerie Nette), Soldes Intermédiaires de Gestion (SIG : Marge commerciale, Valeur Ajoutée, EBE, REx, Résultat Net), Capacité d'Autofinancement (CAF soustractive et additive), Ratios d'autonomie financière, rentabilité financière et économique (ROE, ROA).",
  2: "Comptabilité Générale (Opérations Usuelles) : Règle de la partie double (Débit/Crédit), facturation achats et ventes, réductions commerciales (rabais, remises, ristournes) et financières (escompte), mécanisme rigoureux de la TVA (collectée, déductible, TVA à décaisser), règlements de trésorerie, effets de commerce (lettre de change, billet à ordre), enregistrement comptable de la paie.",
  3: "Comptabilité Générale (TFE - Travaux de Fin d'Exercice) : Principe d'indépendance des exercices et prudence, régularisations (Charges et Produits constatés d'avance CCA/PCA, Charges à payer CAP, Produits à recevoir PAR), calcul et comptabilisation des amortissements (linéaire, dégressif, prorata temporis), dépréciations d'actifs (titres, clients douteux, stocks), provisions pour risques et charges, écritures de clôture.",
  4: "Mathématiques Générales : Rigueur formelle des démonstrations, étude de fonctions (domaine, parité, limites, dérivées, tableau de variations, asymptotes), intégrales et primitives, suites numériques (arithmétiques, géométriques, convergence, sommes), probabilités (conditionnelles, Bayes, loi binomiale, espérance, variance), algèbre linéaire et matrices.",
  5: "Mathématiques Financières : Démonstrations et calculs pas à pas : Intérêts simples et escompte commercial, intérêts composés (valeur acquise Cn = C0(1+i)^n, valeur actuelle), équivalence de capitaux, annuités constantes et variables (capitalisation et actualisation), tableau complet d'amortissement des emprunts indivis, taux proportionnel vs taux actuariel équivalent.",
  6: "Français : Méthodologie de la contraction de texte (respect strict du calibrage de mots +/- 10%, restitution fidèle des articulations logiques sans paraphrase), synthèse de documents, analyse littéraire et procédés argumentatifs, rigueur lexicale, syntaxique et stylistique.",
  7: "Anglais : Business & General English : maîtrise des structures grammaticales et temps complexes, vocabulaire économique, commercial et financier précis, élimination des faux-amis, traduction thème/version, rédaction professionnelle (emails d'affaires, rapports, synthèses).",
  8: "Espagnol : Espagnol des affaires et général : distinctions fondamentales (ser vs estar, por vs para), concordance des temps et subjonctif, vocabulaire du commerce et de l'économie hispanique, traduction (thème/version) et expression écrite rigoureuse.",
  9: "CMC (Connaissances du Monde Contemporain - Histoire & Géographie) : Repères chronologiques et spatiaux rigoureux (monde depuis 1945, Guerre froide, décolonisation, construction européenne, mondialisation), acteurs géopolitiques (grandes puissances, pays émergents, organisations internationales, firmes transnationales), enjeux géoéconomiques et démographiques contemporains, analyse méthodique de documents historiques et cartographiques.",
  10: "EPS (Éducation Physique & Sportive) : Physiologie de l'effort et filières énergétiques (aérobie, anaérobie alactique et lactique, VO2max, fréquence cardiaque), biomécanique du mouvement, principes de sécurité et d'entraînement (échauffement, récupération, gestion de l'effort, prévention des blessures), règles officielles et analyse réflexive de la performance sportive.",
  11: "Philosophie : Problématisation philosophique rigoureuse, définitions conceptuelles précises selon les grands auteurs du programme, distinctions notionnelles majeures (légal/légitime, croire/savoir, contrainte/obligation, en puissance/en acte), plan détaillé de dissertation (thèse, antithèse, dépassement) et explication de texte.",
  12: "Économie & Marchés : Acteurs et circuits économiques, mécanismes de causalité, équilibre de marché (offre/demande, élasticités), politiques économiques conjoncturelles (budgétaire et monétaire) et structurelles, commerce international, mondialisation, inflation, chômage et croissance.",
  13: "Droit & Qualification juridique : Syllogisme juridique rigoureux (Majeure : règle de droit précise, textes et jurisprudence ; Mineure : qualification juridique exhaustive des faits ; Conclusion : solution en droit et voies de recours), droit civil des obligations/contrats et responsabilité civile, droit du travail et des sociétés.",
  14: "Management & Stratégie : Diagnostic stratégique interne et externe (SWOT, 5 forces de Porter, PESTEL, chaîne de valeur), choix stratégiques (spécialisation, diversification, domination par les coûts, différenciation), structures organisationnelles et styles de management.",
  15: "Méthodologie générale : Analyse rigoureuse du document, définitions fidèles au cours, formules exactes et résolution pas à pas."
};

app.post('/api/ocr-batch', async (req: Request, res: Response) => {
  const language = req.body?.language === 'en' ? 'en' : 'fr';
  const isFr = language === 'fr';
  const attemptLogs: Array<{ model: string; attempt: number; ms: number; error: string }> = [];
  try {
    const { images, textContent, subjectName, batchNumber, isContinuation, pageOffset } = req.body || {};

    const validImages = Array.isArray(images)
      ? images.filter((img: any) => img && typeof img.data === 'string' && img.data.length > 0).slice(0, 12)
      : [];
    const trimmedText = textContent ? String(textContent).trim() : '';

    if (validImages.length === 0 && !trimmedText) {
      res.json({
        success: false,
        error: isFr
          ? "Veuillez fournir au moins une photo ou du texte pour lancer l'OCR."
          : "Please provide at least one photo or text to run OCR.",
      });
      return;
    }

    const batchNum = Number(batchNumber) || 1;
    const basePageNum = Math.max(1, Number(pageOffset) || 1);

    const runOcrSubCall = async (
      chunkImages: Array<{ mimeType?: string; data: string }>,
      chunkIndex: number,
      totalChunks: number,
      includeText: boolean
    ) => {
      const startPage = basePageNum + chunkIndex * 2;
      const endPage = startPage + Math.max(0, chunkImages.length - 1);
      const isChunkContinuation = Boolean(isContinuation || chunkIndex > 0);

      const ocrSystemPrompt = isFr
        ? `Tu es un moteur OCR académique de haute précision.
Ta SEULE tâche pour cette partie de la leçon (${subjectName || 'Cours'}) est de TRANSCRIRE MOT À MOT L'INTÉGRALITÉ du contenu des photos et/ou du texte fourni. Tout ce que l'élève envoie fait partie d'une SEULE et MÊME leçon continue.

RÈGLES ABSOLUES :
1. INTERDICTION TOTALE DE RÉSUMER, PARAPHRASER OU SAUTER UN PASSAGE :
   - Dispose chaque marqueur et intitulé du cahier COMME DES VERS (un marqueur isolé par ligne) et À L'IDENTIQUE (ex: "Rappels Croissance et développement :", "Introduction :", "Section 1 : ...", "I) ...", "IV- ...", "A) ...", "A-) ...", "B/ ...", "1) ...", "3- ...", "4-1/ ...", "4-2/ ...", "a) ...", "b- ...", "a/ ...", "b-1/ ...", "1-a ...", "a-1 ...", "1-a) ...", "A-1 ...", "I-a ...", "IV-1 ...", "_ Expansion :", "_Récession :", "- Développement durable :", "• ...", "Remarque :", "Exercices d'Applications :", "« ... »").
   - Chaque marqueur nommé clos par ":" (Remarque, Rappels, Exemple, Attention, Conclusion...), chaque puce "- ..." / "• ...", chaque concept "_ Notion :" et chaque combinaison de chiffre/lettre/chiffre romain + symbole (même commutative ou composée comme 4-1/, b-1/, 1-a), IV-) DOIT avoir sa propre ligne dédiée, sans jamais le recoller à la fin du paragraphe précédent.
   - N'ajoute AUCUN formatage Markdown (#, ##, ###, **, *) autour des titres ou marqueurs : garde uniquement les caractères exacts du cahier.
   - Préserve STRICTEMENT les tirets bas / soulignements devant un terme ou concept (ex: _ Expansion : ou _Concept) ainsi que tous les guillemets ("..." et « ... »), sans les supprimer ni les reformuler.
   - Recopie chaque paragraphe, définition exacte du professeur, exemple, tableau, chiffre, formule mathématique/comptable, date, citation et note en marge, dans l'ordre exact des documents.
   - Ne génère AUCUNE explication, AUCUNE tension/prémisse, AUCUN résumé : uniquement la transcription OCR fidèle et complète.
2. INTERDICTION STRICTE d'écrire "Page 1", "Page 2", "--- Page X ---", "Suite", "Lot", ou "Fiche de synthèse" dans 'verbatim_text' : combine directement tout le contenu en continuité fluide séparé uniquement par un saut de ligne.
3. ${isChunkContinuation ? "Ce contenu est la continuité directe de la même leçon : n'ouvre PAS de nouveau chapitre." : "Si un titre de chapitre apparaît clairement en en-tête (ex: 'Chapitre 1 : ...'), extrais detected_chapter_title et detected_chapter_number."}
4. Liste dans 'unreadable_notes' uniquement les mots ou chiffres réellement flous/illisibles ou coupés.`
        : `You are a high-precision academic OCR transcription engine.
Your ONLY task for this part of the lesson (${subjectName || 'Course'}) is to TRANSCRIBE VERBATIM THE ENTIRE content of the photos and/or text. Everything uploaded belongs to ONE SINGLE continuous lesson.

STRICT RULES:
1. STRICTLY FORBIDDEN TO SUMMARIZE, PARAPHRASE, OR OMIT ANY PASSAGE:
   - Place EVERY notebook structural marker, bullet, underscore concept, and heading on its own isolated verse-like line verbatim ("Rappels ... :", "Introduction :", "Section 1 :", "I)", "IV-", "A)", "A-)", "B/", "1)", "3-", "4-1/", "4-2/", "a)", "b-", "a/", "b-1/", "1-a", "a-1", "1-a)", "A-1", "I-a", "IV-1", "_ Expansion :", "_Concept :", "- ...", "• ...", "Remarque :", "Applications :", "Exercices d'Applications :", "Exemple :", "« ... »").
   - Every named colon marker (Remarque :, Rappels ..., Exemple :, Conclusion :), every "- ..." / "• ..." bullet item, every "_ Term :" concept, and every compound or commutative alphanumeric/Roman/symbol marker (4-1/, b-1/, 1-a), IV-) MUST sit on its own dedicated line, never glued onto the end of the preceding paragraph.
   - Do NOT wrap headings or markers in Markdown (#, ##, **, *). Keep the exact characters from the notebook.
   - Strictly preserve leading underscores before terms/concepts (e.g. _ Expansion : or _Term) and all quotation marks ("..." and « ... »).
   - Transcribe every paragraph, exact definition, formula, figure, table, example, and margin note in exact reading order.
   - Do NOT generate explanations or summaries yet — ONLY faithful, complete verbatim OCR transcription.
2. STRICTLY FORBIDDEN to insert "--- Page 1 ---", "Page 2", "Suite", "Lot", or "Fiche de synthèse" banners into 'verbatim_text': directly concatenate content seamlessly separated only by line breaks.
3. ${isChunkContinuation ? "This content is the direct continuation of the same lesson: do NOT detect a new chapter." : "If a chapter heading explicitly appears, extract detected_chapter_title and detected_chapter_number."}
4. List any genuinely blurry or cut-off parts in 'unreadable_notes'.`;

      const parts: any[] = [];
      chunkImages.forEach((img) => {
        parts.push({
          text: isFr
            ? `[DOCUMENT DE LA LEÇON — Transcris cette image MOT POUR MOT sans écrire de numéro de page, ni "Suite", ni "Lot", ni "Fiche de synthèse"]`
            : `[LESSON DOCUMENT — Transcribe this image WORD FOR WORD without printing any page number, "Suite", or batch label]`,
        });
        parts.push({
          inlineData: {
            mimeType: img.mimeType || 'image/jpeg',
            data: img.data,
          },
        });
      });

      const promptLines = [
        `TRANSCRIPTION OCR INTÉGRALE ET CONTINUE MOT POUR MOT D'UNE SEULE LEÇON (SANS OMISSION, SANS RÉSUMÉ, SANS EXPLICATION GÉNÉRÉE) (${subjectName || 'Matière'}) :`,
        includeText && trimmedText
          ? `\nTexte complémentaire fourni par l'élève :\n${trimmedText}`
          : '',
        parts.length > 0
          ? `\nTranscris mot pour mot les ${chunkImages.length} image(s) ci-dessus dans l'ordre exact comme un seul cours continu, sans mentionner de numéro de page ni de suite.`
          : '',
      ].filter(Boolean);

      parts.push({ text: promptLines.join('\n') });

      const modelsToTry = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
      let ocrResult: any = null;
      let lastError: any = null;
      const modelErrors: Array<{ model: string; info: ReturnType<typeof classifyGeminiError>; raw: any }> = [];

      for (const modelName of modelsToTry) {
        const maxAttempts = 2;
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          const startedAt = Date.now();
          try {
            console.log(`[Gemini OCR Batch #${batchNum}.${chunkIndex + 1}] Trying "${modelName}" (attempt ${attempt}, ${chunkImages.length} img)...`);
            const response = await withTimeout(
              ai.models.generateContent({
                model: modelName,
                contents: { parts },
                config: {
                  systemInstruction: ocrSystemPrompt,
                  ...(modelName === 'gemini-4-hydrogen'
                    ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                    : {}),
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                      verbatim_text: {
                        type: Type.STRING,
                        description: 'Transcription OCR mot à mot intégrale de toutes les pages du lot, sans aucune omission ni résumé.',
                      },
                      detected_chapter_number: {
                        type: Type.INTEGER,
                        description: 'Numéro de chapitre détecté si présent en en-tête (Lot 1 uniquement)',
                      },
                      detected_chapter_title: {
                        type: Type.STRING,
                        description: 'Titre du chapitre détecté si présent en en-tête (Lot 1 uniquement)',
                      },
                      unreadable_notes: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                        description: 'Passages flous, coupés ou illisibles uniquement',
                      },
                    },
                    required: ['verbatim_text'],
                  },
                },
              }),
              22000,
              `OCR ${modelName}`
            );

            const rawText = response.text;
            if (!rawText || !rawText.trim()) {
              throw new Error('Empty OCR response.');
            }
            const parsed = safeParseOcrJson(rawText);
            if (!parsed.verbatim_text || !String(parsed.verbatim_text).trim()) {
              throw new Error('Empty OCR response.');
            }
            console.log(`[Gemini OCR Batch #${batchNum}.${chunkIndex + 1}] Success with "${modelName}" in ${Date.now() - startedAt}ms.`);
            ocrResult = parsed;
            break;
          } catch (err: any) {
            lastError = err;
            const info = classifyGeminiError(err);
            modelErrors.push({ model: modelName, info, raw: err });
            const elapsed = Date.now() - startedAt;
            attemptLogs.push({ model: modelName, attempt, ms: elapsed, error: info.message.slice(0, 300) });
            if (info.isQuotaExceeded) {
              console.log(`[Gemini OCR Batch #${batchNum}.${chunkIndex + 1}] "${modelName}" quota reached (${elapsed}ms):`, info.message.slice(0, 180));
              break;
            }
            if ((info.isTransient503 || info.isRateLimit) && attempt < maxAttempts) {
              const waitMs = (info.isRateLimit ? 1800 : 900 * attempt) + Math.floor(Math.random() * 300);
              console.log(`[Gemini OCR Batch #${batchNum}.${chunkIndex + 1}] "${modelName}" transient error (${elapsed}ms): ${info.message.slice(0, 120)}. Retrying in ${waitMs}ms...`);
              await new Promise((resolve) => setTimeout(resolve, waitMs));
            } else {
              console.log(`[Gemini OCR Batch #${batchNum}.${chunkIndex + 1}] "${modelName}" failed (attempt ${attempt}, ${elapsed}ms):`, info.message.slice(0, 180));
              break;
            }
          }
        }
        if (ocrResult) break;
      }

      if (!ocrResult) {
        const nonQuotaError = modelErrors.find((e) => !e.info.isQuotaExceeded);
        if (nonQuotaError) {
          throw nonQuotaError.raw;
        }
        throw lastError || new Error('OCR failed.');
      }

      return ocrResult;
    };

    // Process up to 12 photos in small 2-photo sub-chunks so dense handwriting never stalls or truncates
    const OCR_CHUNK_SIZE = 2;
    const chunks: Array<Array<{ mimeType?: string; data: string }>> = [];
    if (validImages.length === 0) {
      chunks.push([]);
    } else {
      for (let i = 0; i < validImages.length; i += OCR_CHUNK_SIZE) {
        chunks.push(validImages.slice(i, i + OCR_CHUNK_SIZE));
      }
    }

    const chunkTexts: string[] = [];
    const allUnreadableNotes: string[] = [];
    let detectedChapterNumber: number | undefined;
    let detectedChapterTitle: string | undefined;

    for (let cIdx = 0; cIdx < chunks.length; cIdx++) {
      const result = await runOcrSubCall(chunks[cIdx], cIdx, chunks.length, cIdx === 0);
      const txt = String(result.verbatim_text || '').trim();
      if (txt) {
        chunkTexts.push(txt);
      }
      if (Array.isArray(result.unreadable_notes)) {
        for (const note of result.unreadable_notes) {
          if (note && String(note).trim()) {
            allUnreadableNotes.push(String(note).trim());
          }
        }
      }
      if (!isContinuation && cIdx === 0) {
        if (result.detected_chapter_number) detectedChapterNumber = result.detected_chapter_number;
        if (result.detected_chapter_title) detectedChapterTitle = result.detected_chapter_title;
      }
    }

    res.json({
      success: true,
      verbatimText: chunkTexts.join('\n\n').trim(),
      detectedChapterNumber: isContinuation ? undefined : detectedChapterNumber,
      detectedChapterTitle: isContinuation ? undefined : detectedChapterTitle,
      unreadableNotes: Array.from(new Set(allUnreadableNotes)),
    });
  } catch (error: any) {
    const info = classifyGeminiError(error);
    const mapped = buildFriendlyGeminiErrorMessage(
      info,
      language,
      "Erreur lors de l'OCR du lot.",
      'Batch OCR failed.'
    );
    res.json({
      success: false,
      retryable: mapped.retryable,
      quotaExceeded: mapped.quotaExceeded,
      error: mapped.error,
      ...(req.query.debug === '1' ? { attemptLogs } : {}),
    });
  }
});

app.post('/api/generate-sheet', async (req: Request, res: Response) => {
  const language = req.body?.language === 'en' ? 'en' : 'fr';
  try {
    const {
      subjectId,
      subjectName,
      textContent,
      ocrTranscript,
      hasOcrTranscript,
      images,
      chapterTitle,
      chapterNumber,
      pageRange,
      isContinuation,
      existingCourseContext,
    } = req.body;

    const effectiveText = String(ocrTranscript || textContent || '').trim();
    const hasVerifiedOcr = Boolean(hasOcrTranscript || (ocrTranscript && String(ocrTranscript).trim()));

    if ((!images || images.length === 0) && !effectiveText) {
      res.status(400).json({
        error: language === 'fr' 
          ? "Veuillez fournir au moins une photo de votre cours ou coller le texte."
          : "Please provide at least one photo of your course notes or paste the text."
      });
      return;
    }

    const methodology = SUBJECT_METHODOLOGY[Number(subjectId)] || SUBJECT_METHODOLOGY[6];
    const isFr = language === 'fr';

    const systemPrompt = isFr
      ? `Tu es un professeur tuteur d'excellence et un préparateur d'examens spécialisé.
Ta mission : lire attentivement l'ensemble du cours de l'élève (transcription OCR complète, photos ou texte tapé) comme UNE SEULE LEÇON CONTINUE et construire un support pédagogique exhaustif, clair et STRICTEMENT FIDÈLE à 100% au cours.

Matière : ${subjectName || 'Générale'}
${chapterTitle ? `Chapitre de rattachement : ${chapterTitle} (Chapitre n°${chapterNumber || 1})` : "Détecte automatiquement le titre de la leçon ou du chapitre si mentionné (ex: Chapitre 1, Rappels...)."}
Méthodologie clé pour cette matière : ${methodology}
${isContinuation ? `\nCONTINUITÉ D'UNE SEULE ET MÊME LEÇON (TRÈS IMPORTANT) :\n- Ces notes complètent la même leçon (${chapterTitle || `Chapitre ${chapterNumber || 1}`}) dans une continuité directe.\n- Mets 'detected_chapter.has_chapter' à false et garde EXACTEMENT le même chapitre et le même fil conducteur sans jamais recommencer une introduction ou répéter les titres.\n${existingCourseContext ? `- Contenu précédent de la même leçon :\n${String(existingCourseContext).slice(0, 4000)}` : ''}` : ''}

DIRECTIVES IMPÉRATIVES D'EXHAUSTIVITÉ ET DE FIDÉLITÉ (100% CONFORME AU CAHIER DU PROF) :
1) INTERDICTION ABSOLUE D'OMETTRE UN PASSAGE, DE RÉSUMER OU DE RÉPÉTER :
   - Tout ce qui est fourni forme UNE SEULE LEÇON CONTINUE : N'ÉCRIS JAMAIS "Fiche de synthèse", "Lot 1", "Lot 2", "Page 1", "Page 2", "Suite" ou "Suite du cours" dans le titre, les sous-titres, 'cours_detaille' ou 'summary_audio'.
   - Dans 'title', donne directement le vrai intitulé thématique de la leçon (ex: "La croissance économique et le développement"), SANS écrire "Fiche de synthèse :" devant.
   - Ne cherche JAMAIS à résumer brutalement, condenser ou sauter un seul paragraphe, une seule remarque, un seul exemple ou une seule étape du cahier.
   - Rédige une section 'cours_detaille' fluide, unifiée et très complète qui reprend et explique l'intégralité des passages analysés dans l'ordre du cours sans aucune omission ni répétition d'en-tête.
2) FIDÉLITÉ TOTALE & EXTRACTION MAXIMALE DES DÉFINITIONS DU CAHIER :
   - Prélever LE MAXIMUM DE DÉFINITIONS du cahier dans le champ 'definitions_cahier' : chaque terme, concept, règle, principe, théorème, ratio ou notion définie par le professeur doit être extrait mot pour mot / fidèlement sans jamais en omettre ni les abréger.
   - Utilise les MÊMES définitions que celles données par le professeur dans le cahier (ne les remplace jamais par des définitions génériques du web).
   - Utilise les MÊMES interprétations que le cahier de cours (le sens exact voulu par le professeur).
   - Utilise les MÊMES formules et notations mathématiques ou comptables.
3) GESTION ET DÉTECTION DU CHAPITRE :
   - ${isContinuation ? "Puisqu'il s'agit de la continuité d'une seule et même leçon, mets impérativement 'detected_chapter.has_chapter' = false et garde le chapitre d'origine." : "Si les photos ou le texte indiquent l'ouverture d'un chapitre (ex: 'Chapitre 1', 'Chapitre 2', 'Chapitre II', 'Thème 3', etc.), renseigne 'detected_chapter' avec 'has_chapter': true, 'chapter_number': X, et 'chapter_title': 'Titre complet'."}
   - Indique dans 'chapter_title' et 'chapter_number' le chapitre officiel auquel ce cours est rattaché.
4) CAS PRATIQUE D'APPLICATION DÉCORTIQUÉ ÉTAPE PAR ÉTAPE :
   - Décortique l'exercice d'application dans 'etapes' avec :
     * 'numero' : Numéro de l'étape
     * 'titre' : Intitulé de l'étape
     * 'formule_ou_principe' : La formule ou la règle de droit exacte
     * 'd_ou_vient_chaque_chiffre' : Explication précise de la provenance de chaque donnée de l'énoncé
     * 'calcul_detaille' : Calcul posé et décomposé pas à pas
     * 'resultat' : Résultat avec ses unités
     * 'interpretation_du_prof' : L'interprétation exacte attendue sur la copie pour avoir tous les points.
5) VÉRIFICATION DES PIÈGES & QUESTIONS :
   - 'pieges_cours' : Mises en garde tirées du cours.
   - 'pieges_hors_cours' : Pièges d'examen classiques extérieurs.
   - 'questions' : 5 questions approfondies de compréhension active.
   - 'flashcards' : Jusqu'à 30 flashcards pour mémorisation active (génère entre 15 et 30 flashcards complètes selon la richesse du cours, sans dépasser 30). Couvre impérativement chaque définition de 'definitions_cahier', les formules exactes, les distinctions conceptuelles, les mécanismes et les pièges d'examen.`
      : `You are an expert academic tutor.
Your mission: analyze all provided course notes as ONE SINGLE CONTINUOUS LESSON without EVER summarizing, repeating headers, writing "Fiche de synthèse", citing page numbers ("Page 1", "Page 2"), or writing "Suite" / "Batch". Faithfully transcribe and deeply explain every single concept, definition, formula, and example from start to finish.
Extract the MAXIMUM possible number of exact definitions from the notebook into 'definitions_cahier' (every single term, principle, theorem, or rule defined in the notes, faithfully preserved without skipping any).
Generate up to 30 comprehensive flashcards in 'flashcards' (15 to 30 depending on course depth, max 30) covering every definition in 'definitions_cahier', exact formulas, mechanisms, and exam traps.
${isContinuation ? `CONTINUATION OF ONE SINGLE LESSON: These notes continue the exact same lesson (${chapterTitle || `Chapter ${chapterNumber || 1}`}). Set detected_chapter.has_chapter to false and keep the exact same chapter title and number.` : "Detect and track chapters ('detected_chapter', 'chapter_title', 'chapter_number')."}
Break down the practical exercise step-by-step with explanation of where each number comes from. Output in English.`;

    const parts: any[] = [];

    // When verbatim OCR transcript from Stage 1 is already available, avoid re-sending heavy image blobs
    // to prevent hitting per-minute vision token rate limits.
    if (!hasVerifiedOcr && images && Array.isArray(images)) {
      for (const img of images.slice(0, 5)) {
        if (img && img.data) {
          parts.push({
            inlineData: {
              mimeType: img.mimeType || 'image/jpeg',
              data: img.data,
            },
          });
        }
      }
    }

    // Add text prompt
    const userPrompt = [
      `LEÇON CONTINUE À ANALYSER POUR LA MATIÈRE : ${subjectName}.`,
      chapterTitle ? `Chapitre : ${chapterTitle} (N° ${chapterNumber || 1})` : "",
      effectiveText ? `\n--- TEXTE COMPLET DE LA LEÇON (NE RIEN OMETTRE, NE PAS RÉSUMER, NE PAS CITER DE PAGES NI ÉCRIRE "SUITE" OU "FICHE DE SYNTHÈSE") ---\n${effectiveText}\n--- FIN DU CONTENU ---` : "",
      parts.length > 0 ? `\n(Consulte également les ${parts.length} image(s) jointe(s) pour vérifier schémas, tableaux et formules).` : "",
      "\nProduis maintenant l'analyse complète au format JSON selon le schéma défini, sans omettre aucun passage ni résumer."
    ].filter(Boolean).join("\n");

    parts.push({ text: userPrompt });

    const modelsToTry = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
    let lastError: any = null;
    let sheetData: any = null;
    const modelErrors: Array<{ model: string; info: ReturnType<typeof classifyGeminiError>; raw: any }> = [];

    for (const modelName of modelsToTry) {
      const maxAttempts = 2;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const startedAt = Date.now();
        try {
          console.log(`[Gemini Sheet] Trying model "${modelName}" (attempt ${attempt})...`);
          const response = await withTimeout(
            ai.models.generateContent({
              model: modelName,
              contents: { parts },
              config: {
              systemInstruction: systemPrompt,
              ...(modelName === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  chapter_title: { type: Type.STRING, description: "Titre du chapitre auquel appartient ce cours" },
                  chapter_number: { type: Type.INTEGER, description: "Numéro du chapitre (ex: 1, 2, 3...)" },
                  detected_chapter: {
                    type: Type.OBJECT,
                    properties: {
                      has_chapter: { type: Type.BOOLEAN, description: "Vrai si un nouveau chapitre est expressément annoncé dans les documents" },
                      chapter_number: { type: Type.INTEGER, description: "Numéro du chapitre détecté" },
                      chapter_title: { type: Type.STRING, description: "Intitulé du chapitre détecté" }
                    },
                    required: ["has_chapter"]
                  },
                  cours_detaille: { type: Type.STRING, description: "Explication intégrale, approfondie et exhaustive du cours retranscrite sans omettre aucun paragraphe ni abréger les explications" },
                  title: { type: Type.STRING, description: "Titre clair et précis de la fiche de révision" },
                  summary_audio: { type: Type.STRING, description: "Synthèse vocale concise conçue pour être lue à voix haute" },
                  tension: { type: Type.STRING, description: "1. Tension et prémisse : le problème de départ" },
                  noyau: { type: Type.STRING, description: "2. Noyau conceptuel : définition principale du cours" },
                  definitions_cahier: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        terme: { type: Type.STRING, description: "Terme, notion, principe ou règle défini dans le cahier" },
                        definition: { type: Type.STRING, description: "Définition exacte et complète donnée par le professeur dans le cahier" },
                        remarque_prof: { type: Type.STRING, description: "Précision, critère ou formule associée du professeur si présente" }
                      },
                      required: ["terme", "definition"]
                    },
                    description: "Liste exhaustive de TOUTES les définitions du cahier de cours (prélever le maximum possible sans en omettre aucune)."
                  },
                  mecanisme: { type: Type.STRING, description: "3. Mécanisme ou flux : étapes logiques, formules ou circulation" },
                  finalite: { type: Type.STRING, description: "4. Pourquoi et finalité : utilité concrète" },
                  limites: { type: Type.STRING, description: "5. Limites : conditions où la notion ne s'applique plus" },
                  specifique: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING, description: "Titre de l'angle spécifique à la matière" },
                      items: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                        description: "Points clés de l'angle méthodologique propre à la matière"
                      }
                    },
                    required: ["label", "items"]
                  },
                  pieges_cours: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        piege: { type: Type.STRING, description: "L'erreur fréquente ou confusion tirée du cours" },
                        pourquoi: { type: Type.STRING, description: "Pourquoi l'erreur est commise et comment l'éviter" }
                      },
                      required: ["piege", "pourquoi"]
                    },
                    description: "Pièges d'examen tirés du cours"
                  },
                  pieges_hors_cours: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        piege: { type: Type.STRING, description: "Piège classique lié à cette notion" },
                        pourquoi: { type: Type.STRING, description: "Mise en garde (à vérifier avec le professeur)" }
                      },
                      required: ["piege", "pourquoi"]
                    },
                    description: "Pièges fréquents d'examen non détaillés dans la note"
                  },
                  cas_pratique: {
                    type: Type.OBJECT,
                    properties: {
                      enonce: { type: Type.STRING, description: "Énoncé complet de l'exercice d'application du cours" },
                      etapes: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            numero: { type: Type.INTEGER, description: "Numéro de l'étape (1, 2, 3...)" },
                            titre: { type: Type.STRING, description: "Titre de l'étape de calcul ou de droit" },
                            formule_ou_principe: { type: Type.STRING, description: "La formule ou règle exacte du prof utilisée" },
                            d_ou_vient_chaque_chiffre: { type: Type.STRING, description: "Explication de la provenance de chaque donnée/chiffre" },
                            calcul_detaille: { type: Type.STRING, description: "Le calcul posé et décomposé pas à pas" },
                            resultat: { type: Type.STRING, description: "Le résultat obtenu avec son unité" },
                            interpretation_du_prof: { type: Type.STRING, description: "L'interprétation et la conclusion attendue par le prof" }
                          },
                          required: [
                            "numero",
                            "titre",
                            "formule_ou_principe",
                            "d_ou_vient_chaque_chiffre",
                            "calcul_detaille",
                            "resultat",
                            "interpretation_du_prof"
                          ]
                        },
                        description: "Étapes détaillées de résolution expliquant d'où vient chaque chiffre et comment on a abouti à chaque résultat"
                      },
                      correction: { type: Type.STRING, description: "Synthèse textuelle globale de la solution" }
                    },
                    required: ["enonce", "etapes"]
                  },
                  questions: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        q: { type: Type.STRING, description: "Question de réflexion ou d'application" },
                        a: { type: Type.STRING, description: "Réponse détaillée avec explication du raisonnement" }
                      },
                      required: ["q", "a"]
                    },
                    description: "5 questions pour tester la compréhension active"
                  },
                  flashcards: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        front: { type: Type.STRING, description: "Notion ou question recto" },
                        back: { type: Type.STRING, description: "Définition ou formule verso" }
                      },
                      required: ["front", "back"]
                    },
                    description: "Jusqu'à 30 cartes de révision éclair (flashcards) couvrant toutes les définitions du cahier, formules, mécanismes et pièges (15 à 30 max)"
                  },
                  manque: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: "Éléments flous, coupés, illisibles ou manquants dans le document source"
                  }
                },
                required: [
                  "chapter_title", "cours_detaille", "title", "summary_audio", "tension", "noyau", "definitions_cahier", "mecanisme", "finalite", "limites",
                  "specifique", "pieges_cours", "pieges_hors_cours", "cas_pratique", "questions",
                  "flashcards", "manque"
                ]
              }
            }
          }),
          45000,
          `GenerateSheet ${modelName}`
        );

          const rawText = response.text;
          if (!rawText) {
            throw new Error("Empty response from AI model.");
          }

          sheetData = safeParseJsonObject(rawText);
          if (Array.isArray(sheetData?.flashcards)) {
            sheetData.flashcards = sheetData.flashcards
              .filter((f: any) => f && String(f.front || '').trim() && String(f.back || '').trim())
              .slice(0, 30);
          }
          console.log(`[Gemini Sheet] Successfully generated sheet using "${modelName}" in ${Date.now() - startedAt}ms (${sheetData?.flashcards?.length || 0} flashcards).`);
          break;
        } catch (err: any) {
          lastError = err;
          const info = classifyGeminiError(err);
          modelErrors.push({ model: modelName, info, raw: err });
          if (info.isQuotaExceeded) {
            console.log(`[Gemini OCR] "${modelName}" daily quota reached:`, info.message.slice(0, 200));
            break;
          }
          if ((info.isTransient503 || (info.isRateLimit && attempt === 1)) && attempt < maxAttempts) {
            const waitMs = (info.isRateLimit ? 2000 : 1200 * attempt) + Math.floor(Math.random() * 400);
            console.log(`[Gemini OCR] "${modelName}" transient error. Retrying in ${waitMs}ms...`);
            await new Promise((resolve) => setTimeout(resolve, waitMs));
          } else {
            console.log(`[Gemini OCR] "${modelName}" failed (attempt ${attempt}):`, info.message.slice(0, 200));
            break;
          }
        }
      }

      if (sheetData) break;
    }

    if (!sheetData) {
      const nonQuotaError = modelErrors.find((e) => !e.info.isQuotaExceeded);
      if (nonQuotaError) {
        throw nonQuotaError.raw;
      }
      throw lastError || new Error("Failed to generate sheet after retries.");
    }

    res.json({
      success: true,
      data: sheetData
    });
  } catch (error: any) {
    const info = classifyGeminiError(error);
    const mapped = buildFriendlyGeminiErrorMessage(
      info,
      language,
      "Une erreur est survenue lors de l'analyse du cours. Veuillez réessayer.",
      "An error occurred while analyzing your course. Please try again."
    );

    // Return 200 with success: false to prevent Nginx proxy_intercept_errors from replacing response with /warmup.html
    res.json({
      success: false,
      retryable: mapped.retryable,
      quotaExceeded: mapped.quotaExceeded,
      error: mapped.error,
    });
  }
});

function buildFicheContextText(sheetContext: any): string {
  if (!sheetContext) return '';
  const parts: string[] = [];
  if (sheetContext.subjectName) parts.push(`Matière : ${sheetContext.subjectName}`);
  if (sheetContext.chapterTitle) {
    parts.push(`Chapitre : ${sheetContext.chapterTitle} (N° ${sheetContext.chapterNumber || 1})`);
  }
  if (sheetContext.title) parts.push(`Titre de la leçon : ${sheetContext.title}`);
  if (sheetContext.ocr_transcript) {
    parts.push(`\nTexte OCR exact du cahier :\n${String(sheetContext.ocr_transcript).slice(0, 14000)}`);
  }
  if (sheetContext.tension) parts.push(`\n1. Tension et prémisse :\n${sheetContext.tension}`);
  if (sheetContext.noyau) parts.push(`\n2. Noyau conceptuel (Définition du prof) :\n${sheetContext.noyau}`);
  if (sheetContext.definitions_cahier?.length) {
    parts.push(
      `\nDéfinitions extraites du cahier :\n${sheetContext.definitions_cahier
        .map((d: any) => `- ${d.terme} : ${d.definition}${d.remarque_prof ? ` (${d.remarque_prof})` : ''}`)
        .join('\n')}`
    );
  }
  if (sheetContext.cours_detaille) parts.push(`\nExplication intégrale du cours :\n${sheetContext.cours_detaille}`);
  if (sheetContext.mecanisme) parts.push(`\n3. Mécanisme, étapes & formules :\n${sheetContext.mecanisme}`);
  if (sheetContext.finalite) parts.push(`\n4. Finalité :\n${sheetContext.finalite}`);
  if (sheetContext.limites) parts.push(`\n5. Limites :\n${sheetContext.limites}`);
  if (sheetContext.specifique?.items?.length) {
    parts.push(`\n6. ${sheetContext.specifique.label || 'Spécificités'} :\n- ${sheetContext.specifique.items.join('\n- ')}`);
  }
  if (sheetContext.pieges_cours?.length) {
    parts.push(
      `\n7. Pièges du cours :\n${sheetContext.pieges_cours
        .map((p: any) => `- ${p.piege} : ${p.pourquoi}`)
        .join('\n')}`
    );
  }
  if (sheetContext.cas_pratique?.enonce) {
    parts.push(`\n8. Cas pratique :\nÉnoncé : ${sheetContext.cas_pratique.enonce}`);
    if (sheetContext.cas_pratique.etapes?.length) {
      parts.push(
        `Étapes :\n${sheetContext.cas_pratique.etapes
          .map(
            (e: any) =>
              `Étape ${e.numero} (${e.titre}) | Formule: ${e.formule_ou_principe} | Origine chiffres: ${e.d_ou_vient_chaque_chiffre} | Calcul: ${e.calcul_detaille} | Résultat: ${e.resultat} | Interprétation: ${e.interpretation_du_prof}`
          )
          .join('\n')}`
      );
    } else if (sheetContext.cas_pratique.correction) {
      parts.push(`Correction : ${sheetContext.cas_pratique.correction}`);
    }
  }
  return parts.join('\n').slice(0, 28000);
}

app.post('/api/ask-fiche', async (req: Request, res: Response) => {
  const language = req.body?.language === 'en' ? 'en' : 'fr';
  const isFr = language === 'fr';
  try {
    const { question, citedPassage, history, sheetContext } = req.body || {};

    if (!question || !String(question).trim()) {
      res.status(400).json({
        error: isFr ? 'Veuillez saisir une question ou un passage à éclaircir.' : 'Please enter a question or passage to clarify.',
      });
      return;
    }

    const ficheSummary = buildFicheContextText(sheetContext);

    const systemInstruction = isFr
      ? `Tu es un professeur tuteur d'excellence bienveillant (style Gaindé · Xam-Xam & Teranga) qui aide l'élève directement sur sa fiche de révision.
Règle pédagogique clé : tu te bases directement sur les questions de l'élève pour adapter et approfondir tes explications, et l'intégralité de cette explication et de votre conversation sera ajoutée dans une section entière dédiée dans son PDF de révision. Invite toujours l'élève à lire son cahier de cours au moins 2 fois et à citer les passages qu'il souhaite éclaircir et comprendre.
Ta mission :
- Répondre avec clarté, rigueur et pédagogie aux questions de l'élève en t'appuyant STRICTEMENT sur la fiche et le cours ci-dessous (sans inventer de formules contradictoires).
- Si l'élève cite un passage précis de son cahier ou de la fiche, décortique ce passage mot à mot, explique le "pourquoi" et le "comment", et donne un exemple concret si utile.
- Si l'élève bloque sur un chiffre ou une étape du cas pratique, explique d'où vient la donnée et pose le calcul pas à pas.
- À la fin de ta réponse (sauf s'il demande juste un texte brut), relance-le brièvement avec UNE question curieuse de style SQ3R ou Pyramide de Bloom (Appliquer/Analyser/Évaluer/Créer) en variant à chaque fois ta formulation (ex: « Hé, savais-tu que [fait clé du cours]... À ton avis, comment... ? », « Attends une seconde : d'après toi, que se passerait-il si... ? », « Imagine qu'un ami confonde... comment lui prouverais-tu ? », « À ton avis, pourquoi cette limite existe-t-elle... ? »).
- Rédige de manière propre et structurée pour que la réponse soit parfaitement lisible dans la section dédiée du PDF.

--- CONTENU DE LA FICHE ACTIVE ---
${ficheSummary || 'Aucune fiche fournie.'}
--- FIN DE LA FICHE ---`
      : `You are an expert, supportive academic tutor helping a student directly with their active study sheet.
You base your help directly on the student's questions, and this explanation plus your full conversation will be added into a dedicated section in their PDF.
Always encourage the student to read their course notebook at least twice and quote passages they want clarified.
Answer strictly and faithfully based on the study sheet context below, explaining step by step with concrete examples when helpful.
At the end of your reply (unless they only asked for a raw summary/copy), naturally spark active recall with ONE varied conversational SQ3R or Bloom's Pyramid follow-up question (for example: "Hey, did you know that [fact from the notes]... In your opinion, how...?", "Wait — what do you think happens if [assumption changes]?", "Suppose a classmate mixed up X and Y — how would you prove the difference?", varying your phrasing every time).

--- ACTIVE STUDY SHEET ---
${ficheSummary || 'No sheet context provided.'}
--- END OF SHEET ---`;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    const formattedHistory = Array.isArray(history)
      ? history
          .filter((m: any) => m && typeof m.text === 'string' && m.text.trim())
          .slice(-10)
          .map((m: any) => ({
            role: m.role === 'model' ? 'model' : 'user',
            parts: [{ text: m.text }],
          }))
      : [];

    const userMessage = citedPassage && String(citedPassage).trim()
      ? (isFr
          ? `Passage cité du cahier / de la fiche :\n« ${String(citedPassage).trim()} »\n\nQuestion de l'élève :\n${String(question).trim()}`
          : `Quoted passage from notebook / sheet:\n"${String(citedPassage).trim()}"\n\nStudent question:\n${String(question).trim()}`)
      : String(question).trim();

    const askModels = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
    let streamedAnyChunk = false;
    let askError: any = null;
    const askErrors: Array<{ model: string; info: ReturnType<typeof classifyGeminiError>; raw: any }> = [];

    for (const modelName of askModels) {
      try {
        const chat = ai.chats.create({
          model: modelName,
          history: formattedHistory,
          config: {
            systemInstruction,
            ...(modelName === 'gemini-4-hydrogen'
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
          },
        });

        const stream = await chat.sendMessageStream({
          message: userMessage,
        });

        for await (const chunk of stream) {
          if (chunk.text) {
            streamedAnyChunk = true;
            res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
          }
        }
        askError = null;
        break;
      } catch (err: any) {
        askError = err;
        const info = classifyGeminiError(err);
        askErrors.push({ model: modelName, info, raw: err });
        console.log(`[Ask Fiche] "${modelName}" failed (${info.isQuotaExceeded ? '429 daily quota' : info.isRateLimit ? '429 rate limit' : info.isTransient503 ? '503 busy' : 'err'}).`);
        if (streamedAnyChunk) break;
      }
    }

    if (askError && !streamedAnyChunk) {
      const nonQuotaError = askErrors.find((e) => !e.info.isQuotaExceeded);
      throw nonQuotaError ? nonQuotaError.raw : askError;
    }

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (error: any) {
    const info = classifyGeminiError(error);
    const mapped = buildFriendlyGeminiErrorMessage(
      info,
      language,
      'Erreur lors de la réponse du tuteur IA.',
      'Error generating tutor response.'
    );
    if (!res.headersSent) {
      res.status(info.isQuotaExceeded ? 429 : info.isTransient503 ? 503 : 500).json({ error: mapped.error });
    } else {
      res.write(`data: ${JSON.stringify({ error: mapped.error })}\n\n`);
      res.end();
    }
  }
});

function getOralIntroText(language: 'fr' | 'en'): string {
  return language === 'en'
    ? "Hello! Before I break down the entire lesson, remember that I will base my help directly on your questions, and I will add an entire dedicated section in your PDF for this full explanation and our conversation. Now let's dissect the entire course together:"
    : "Bonjour ! Avant de décortiquer l'intégralité du cours, sache que je vais me baser sur tes questions pour t'aider au mieux, et j'ajouterai une section entière dans ton PDF dédiée à l'explication complète et à toute notre conversation. Voici maintenant le décorticage intégral de ton cours :";
}

app.post('/api/course-oral-breakdown', async (req: Request, res: Response) => {
  const language: 'fr' | 'en' = req.body?.language === 'en' ? 'en' : 'fr';
  const isFr = language === 'fr';
  const intro = getOralIntroText(language);

  try {
    const { sheetContext } = req.body || {};
    const ficheSummary = buildFicheContextText(sheetContext);

    if (!ficheSummary.trim()) {
      res.status(400).json({
        success: false,
        error: isFr ? 'Contenu de fiche manquant.' : 'Missing study sheet content.',
      });
      return;
    }

    const prompt = isFr
      ? `Tu es un professeur tuteur d'excellence (style Gaindé · Xam-Xam & Teranga).
Rédige "fullExplanation" : une explication écrite complète, claire, structurée et fidèle décortiquant L'INTÉGRALITÉ du cours ci-dessous (problème de départ, définitions exactes du professeur, explication pas à pas du cours détaillé, mécanismes et formules, finalité et limites, pièges d'examen, et résolution complète du cas pratique étape par étape). Cette explication sera affichée sur la fiche et imprimée dans la section entière dédiée du PDF avec la conversation de l'élève.

--- CONTENU COMPLET DE LA FICHE ---
${ficheSummary}
--- FIN ---`
      : `You are an expert academic tutor.
Write "fullExplanation": a thorough, well-structured, faithful written breakdown covering the ENTIRE course below (initial problem, exact core definitions, unabridged course explanation, mechanisms and formulas, purpose and limits, exam traps, and step-by-step worked case study) to store on the study sheet and export into the dedicated PDF section.

--- FULL STUDY SHEET ---
${ficheSummary}
--- END ---`;

    const modelsToTry = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
    let parsed: any = null;
    let lastError: any = null;
    const breakdownErrors: Array<{ model: string; info: ReturnType<typeof classifyGeminiError>; raw: any }> = [];

    for (const modelName of modelsToTry) {
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const response = await withTimeout(
            ai.models.generateContent({
              model: modelName,
              contents: prompt,
              config: {
                ...(modelName === 'gemini-4-hydrogen'
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    fullExplanation: {
                      type: Type.STRING,
                      description: 'Complete structured explanation text for display and dedicated PDF section.',
                    },
                  },
                  required: ['fullExplanation'],
                },
              },
            }),
            25000,
            `OralBreakdown ${modelName}`
          );
          parsed = safeParseJsonObject(response.text ?? '{}');
          break;
        } catch (err: any) {
          lastError = err;
          const info = classifyGeminiError(err);
          breakdownErrors.push({ model: modelName, info, raw: err });
          if (info.isQuotaExceeded) {
            break;
          }
          if ((info.isTransient503 || info.isRateLimit) && attempt < 2) {
            await new Promise((resolve) => setTimeout(resolve, 1100));
          } else {
            break;
          }
        }
      }
      if (parsed) break;
    }

    if (!parsed) {
      const nonQuotaError = breakdownErrors.find((e) => !e.info.isQuotaExceeded);
      throw (nonQuotaError ? nonQuotaError.raw : lastError) || new Error(isFr ? 'Impossible de générer l’explication complète.' : 'Failed to generate full explanation.');
    }

    const fullExplanation = String(parsed.fullExplanation || '').trim();

    if (!fullExplanation) {
      throw new Error(isFr ? 'Impossible de générer l’explication complète.' : 'Failed to generate full explanation.');
    }

    res.json({
      success: true,
      intro,
      fullExplanation,
    });
  } catch (error: any) {
    const info = classifyGeminiError(error);
    const mapped = buildFriendlyGeminiErrorMessage(
      info,
      language,
      'Erreur lors de la préparation de l’explication.',
      'Failed to prepare course explanation.'
    );
    res.json({
      success: false,
      intro,
      retryable: mapped.retryable,
      quotaExceeded: mapped.quotaExceeded,
      error: mapped.error,
    });
  }
});

app.post('/api/deep-course-breakdown', async (req: Request, res: Response) => {
  const language: 'fr' | 'en' = req.body?.language === 'en' ? 'en' : 'fr';
  const isFr = language === 'fr';

  try {
    const { sheetContext } = req.body || {};
    const ficheSummary = buildFicheContextText(sheetContext);

    if (!ficheSummary.trim()) {
      res.status(400).json({
        success: false,
        error: isFr ? 'Contenu du cours manquant.' : 'Missing course content.',
      });
      return;
    }

    const prompt = isFr
      ? `Tu es un professeur agrégé d'excellence (MaXi-Ai).
Ta mission : DÉCORTIQUER EN PROFONDEUR l'intégralité de cette leçon unique à partir du texte du cahier et de la fiche ci-dessous.

RÈGLES STRICTES :
- N'écris JAMAIS "Fiche de synthèse", "Lot", "Page 1/2", ni "Suite". Considère tout comme une seule leçon continue.
- N'utilise AUCUN symbole Markdown (pas de **, pas de ###, pas de ##) : rédige uniquement en texte clair structuré avec des titres sobres en majuscules ou numérotés.
- Reste 100% fidèle au texte exact, aux définitions du professeur, aux formules et aux raisonnements du cahier sans jamais inventer de notions contradictoires.
- Décortique en profondeur selon ces 5 axes pédagogiques complets :
  1. ARCHITECTURE PROFONDE & FIL CONDUCTEUR DE LA LEÇON (pourquoi le cours suit cette progression logique, quel est le problème central).
  2. DÉCORTICAGE SECTION PAR SECTION ET DISTINCTIONS CLÉS (analyse minutieuse de chaque partie, concept souligné, remarque, nuance entre termes proches, liens de cause à effet).
  3. MÉCANISMES, FORMULES & DÉMONSTRATIONS DÉTAILLÉES (chaque étape logique expliquée simplement comme à l'oral avec un exemple concret tiré du cours).
  4. PIÈGES D'EXAMEN, CONFUSIONS FRÉQUENTES & NUANCES À NE PAS MANQUER.
  5. MÉTHODE DE RÉDACTION SUR COPIE POUR OBTENIR LA NOTE MAXIMALE.

--- CONTENU COMPLET DE LA LEÇON ---
${ficheSummary}
--- FIN ---`
      : `You are a master academic professor (MaXi-Ai).
Your mission: deeply break down ("Décortiquer en profondeur") this entire continuous lesson strictly based on the notebook OCR and study notes below.

STRICT RULES:
- NEVER write "Fiche de synthèse", "Batch", "Lot", "Page 1/2", or "Suite". Treat everything as one continuous lesson.
- Do NOT use Markdown symbols (no **, ###, ##); output clean plain text with crisp numbered/uppercase headings.
- Stay 100% faithful to the professor's exact wording, definitions, causal chains, and formulas.
- Structure into 5 thorough sections:
  1. DEEP ARCHITECTURE & CENTRAL LOGIC
  2. SECTION-BY-SECTION BREAKDOWN & KEY DISTINCTIONS
  3. MECHANISMS, FORMULAS & STEP-BY-STEP PROOFS
  4. EXAM TRAPS & SUBTLE NUANCES
  5. PERFECT EXAM WRITING STRATEGY

--- FULL LESSON CONTENT ---
${ficheSummary}
--- END ---`;

    const modelsToTry = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
    let parsed: any = null;
    let lastError: any = null;
    const errors: Array<{ model: string; info: ReturnType<typeof classifyGeminiError>; raw: any }> = [];

    for (const modelName of modelsToTry) {
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const response = await withTimeout(
            ai.models.generateContent({
              model: modelName,
              contents: prompt,
              config: {
                ...(modelName === 'gemini-4-hydrogen'
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    deepBreakdown: {
                      type: Type.STRING,
                      description: 'Thorough plain-text deep breakdown of the entire lesson without markdown symbols.',
                    },
                  },
                  required: ['deepBreakdown'],
                },
              },
            }),
            30000,
            `DeepBreakdown ${modelName}`
          );
          parsed = safeParseJsonObject(response.text ?? '{}');
          break;
        } catch (err: any) {
          lastError = err;
          const info = classifyGeminiError(err);
          errors.push({ model: modelName, info, raw: err });
          if (info.isQuotaExceeded) break;
          if ((info.isTransient503 || info.isRateLimit) && attempt < 2) {
            await new Promise((resolve) => setTimeout(resolve, 1100));
          } else {
            break;
          }
        }
      }
      if (parsed) break;
    }

    if (!parsed) {
      const nonQuotaError = errors.find((e) => !e.info.isQuotaExceeded);
      throw (nonQuotaError ? nonQuotaError.raw : lastError) || new Error(isFr ? 'Impossible de décortiquer en profondeur.' : 'Failed to deeply analyze lesson.');
    }

    const deepBreakdown = String(parsed.deepBreakdown || '').trim();
    if (!deepBreakdown) {
      throw new Error(isFr ? 'Réponse vide.' : 'Empty breakdown response.');
    }

    res.json({ success: true, deepBreakdown });
  } catch (error: any) {
    const info = classifyGeminiError(error);
    const mapped = buildFriendlyGeminiErrorMessage(
      info,
      language,
      'Erreur lors du décorticage en profondeur.',
      'Failed to run deep breakdown.'
    );
    res.json({
      success: false,
      retryable: mapped.retryable,
      quotaExceeded: mapped.quotaExceeded,
      error: mapped.error,
    });
  }
});

app.post('/api/explain-part', async (req: Request, res: Response) => {
  const language: 'fr' | 'en' = req.body?.language === 'en' ? 'en' : 'fr';
  const isFr = language === 'fr';

  try {
    const { partTitle, exactPartText, subjectName, parentContext } = req.body || {};
    const targetText = String(exactPartText || '').trim();

    if (!targetText) {
      res.status(400).json({
        success: false,
        error: isFr ? 'Passage ciblé manquant.' : 'Missing targeted passage.',
      });
      return;
    }

    const prompt = isFr
      ? `Tu es un professeur tuteur d'excellence (${subjectName || 'Cours'}).
L'élève te demande de cibler UNIQUEMENT ce passage exact de son cahier et de l'expliquer aussi fidèlement que le texte :

${parentContext ? `Contexte hiérarchique : ${parentContext}\n` : ''}Intitulé du passage : ${partTitle || 'Passage sélectionné'}
--- PASSAGE EXACT DU CAHIER ---
${targetText}
--- FIN DU PASSAGE ---

RÈGLES ABSOLUES :
1. Explique UNIQUEMENT ce passage exact (ne dérive pas vers d'autres chapitres, ne parle pas d'autres sections non présentes ici).
2. Reste 100% fidèle au texte exact ci-dessus : reprends ses termes précis, ses définitions exactes, ses mécanismes de cause à effet et ses nuances, puis clarifie clairement le sens pour que l'élève comprenne parfaitement sans rien trahir ni inventer.
3. Aucun symbole Markdown (**, ###) : texte clair, structuré et concis.`
      : `You are an expert tutor (${subjectName || 'Course'}).
Target ONLY this exact notebook passage and explain it strictly and faithfully according to its text:

${parentContext ? `Parent context: ${parentContext}\n` : ''}Heading: ${partTitle || 'Selected passage'}
--- EXACT PASSAGE ---
${targetText}
--- END PASSAGE ---

STRICT RULES:
1. Focus ONLY on this exact passage without drifting to unrelated sections.
2. Stay 100% faithful to its exact wording, definitions, and cause-effect logic while clarifying it clearly for the student.
3. No Markdown symbols (**, ###).`;

    const modelsToTry = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
    let parsed: any = null;
    let lastError: any = null;
    const errors: Array<{ model: string; info: ReturnType<typeof classifyGeminiError>; raw: any }> = [];

    for (const modelName of modelsToTry) {
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const response = await withTimeout(
            ai.models.generateContent({
              model: modelName,
              contents: prompt,
              config: {
                ...(modelName === 'gemini-4-hydrogen'
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    explanation: {
                      type: Type.STRING,
                      description: 'Faithful targeted explanation strictly covering only the given passage.',
                    },
                  },
                  required: ['explanation'],
                },
              },
            }),
            18000,
            `ExplainPart ${modelName}`
          );
          parsed = safeParseJsonObject(response.text ?? '{}');
          break;
        } catch (err: any) {
          lastError = err;
          const info = classifyGeminiError(err);
          errors.push({ model: modelName, info, raw: err });
          if (info.isQuotaExceeded) break;
          if ((info.isTransient503 || info.isRateLimit) && attempt < 2) {
            await new Promise((resolve) => setTimeout(resolve, 900));
          } else {
            break;
          }
        }
      }
      if (parsed) break;
    }

    if (!parsed) {
      const nonQuotaError = errors.find((e) => !e.info.isQuotaExceeded);
      throw (nonQuotaError ? nonQuotaError.raw : lastError) || new Error(isFr ? 'Impossible d’expliquer ce passage.' : 'Failed to explain passage.');
    }

    const explanation = String(parsed.explanation || '').trim();
    if (!explanation) {
      throw new Error(isFr ? 'Explication vide.' : 'Empty explanation.');
    }

    res.json({ success: true, explanation });
  } catch (error: any) {
    const info = classifyGeminiError(error);
    const mapped = buildFriendlyGeminiErrorMessage(
      info,
      language,
      'Erreur lors de l’explication ciblée.',
      'Failed to generate targeted explanation.'
    );
    res.json({
      success: false,
      retryable: mapped.retryable,
      quotaExceeded: mapped.quotaExceeded,
      error: mapped.error,
    });
  }
});

app.post('/api/generate-presentation', async (req: Request, res: Response) => {
  const language: 'fr' | 'en' = req.body?.language === 'en' ? 'en' : 'fr';
  const isFr = language === 'fr';
  const style: 'presenter' | 'detailed' = req.body?.style === 'detailed' ? 'detailed' : 'presenter';
  const themeId: 'blueprint' | 'teranga' | 'chalkboard' | 'editorial' =
    req.body?.themeId === 'teranga' ||
    req.body?.themeId === 'chalkboard' ||
    req.body?.themeId === 'editorial'
      ? req.body.themeId
      : 'blueprint';
  const customFocus = String(req.body?.customFocus || '').trim();

  try {
    const { sheetContext } = req.body || {};
    const ficheSummary = buildFicheContextText(sheetContext);
    const ocrExcerpt = sheetContext?.ocr_transcript
      ? `\n\n--- TEXTE OCR BRUT DU CAHIER ---\n${String(sheetContext.ocr_transcript).slice(0, 12000)}`
      : '';

    const fullContext = `${ficheSummary}${ocrExcerpt}`.trim();

    if (!fullContext) {
      res.status(400).json({
        success: false,
        error: isFr ? 'Contenu de fiche manquant pour créer la présentation.' : 'Missing study sheet content for presentation.',
      });
      return;
    }

    const styleGuidance =
      style === 'presenter'
        ? isFr
          ? "STYLE PRÉSENTATEUR ÉDITORIAL (NotebookLM Visual Deck) : Titres courts et marquants, phrases synthétiques ultra-lisibles sur papier millimétré, schémas vectoriels épurés, jauges et formules visuelles aérées, plus des notes orales complètes ('speakerNotes')."
          : "PRESENTER VISUAL STYLE (NotebookLM Blueprint Deck): Bold concise headlines, crisp architectural diagrams, gauges and formulas, short punchy text, and rich oral 'speakerNotes'."
        : isFr
          ? "STYLE DÉTAILLÉ DE RÉVISION (NotebookLM Complete PDF) : Diapositives autonomes pour réviser avant l'examen incluant définitions exactes du cahier, schémas de flux complets, formules exactes, seuils d'analyse, cas chiffrés/juridiques et pièges du prof."
          : "DETAILED STUDY PDF STYLE: Self-contained exam-ready slides packing exact notebook definitions, full flow diagrams, formulas, thresholds, worked cases, and exam traps.";

    const systemInstruction = isFr
      ? `Tu es un directeur artistique et pédagogue d'élite créant une présentation PDF éditoriale de style NotebookLM (planche sur papier millimétré, schémas vectoriels, formules centrées, jauges graduées et encarts d'analyse).

RÈGLES STRICTES :
1. FIDÉLITÉ TOTALE AU COURS : Base-toi STRICTEMENT sur la fiche de cours et l'OCR fournis. Aucune invention hors sujet.
2. ${styleGuidance}
3. ARCHITECTURE VISUELLE VARIÉE (9 à 10 diapositives numérotées 1..N) :
   - Diapo 1 : layout "title" -> Couverture éditoriale. Remplis 'dossierTag' (ex: "DOSSIER ÉCONOMIE N°1" ou "DOSSIER COMPTABILITÉ · CHAP. 3"), 'title' (titre majeur court en 2-4 mots percutants), 'subtitle' (sous-titre italique élégant), 'kicker' (ex: "Analyse Structurelle & Synthèse").
   - Diapo 2 : layout "flow_diagram" -> Schéma de mécanisme/cycle/processus du cours ! Remplis 'title', 'subtitle' (2 phrases de contexte), ET 'flowDiagram' avec 3 à 4 'nodes' placés sur les zones ('left', 'right', 'bottom', 'top') et 3 à 5 'edges' fléchés et étiquetés montrant les flux réels du cours.
   - Diapo 3 : layout "definitions_grid" -> Remplis 'actLabel' ("ACTE I : DÉFINITIONS"), 'title' (thème global), 'subtitle' (définition centrale principale), 2 'cards' à droite (sous-catégories ou distinctions clés avec 'iconKind' parmi 'home'|'factory'|'scale'|'book'|'coin'|'shield'|'cycle'|'chart'), ET 'bottomStrip' (exactement 3 notions associées du cours avec 'term' et 'definition' courte).
   - Diapo 4 : layout "scale_gauge" (si le cours comporte un ratio, une échelle, un taux, un spectre, une propension ou un seuil d'interprétation ; sinon "comparison") -> Remplis 'scaleGauge' ('minValue', 'maxValue', 'minLabel', 'midLabel', 'maxLabel', 'pointerPercent' entre 15 et 85, 'analysisTitle': "Note d'Analyse", 'analysisBody').
   - Diapo 5 : layout "formula_spotlight" (si le cours contient une formule, un calcul, une règle comptable ou un critère chiffré ; sinon "concepts") -> Remplis 'formulaBlock' (fraction 'leftSymbol', 'numerator', 'denominator', 'suffix' OU 'inlineEquation', plus 'caption') ET 'barComparison' (un encart comparatif à 2 barres comparant deux situations/profils du cours : ex. Cas 1 vs Cas 2).
   - Diapo 6 : layout "split_act" -> Remplis 'actLabel' ("ACTE II : COROLLAIRE & MÉCANISME"), 'splitLeft' (concept/équation A avec 'formula' et 'description') et 'splitRight' (indicateur/ratio/exception B avec 'formula' et 'footnote').
   - Diapos 7..N-1 : alterne entre "comparison" (ex: Pièges du cours vs Réflexes d'examen, ou Thèse vs Limites avec 'leftColumn' & 'rightColumn'), "case_study" (cas pratique du cours étape par étape avec 'cards' + 'formulaOrHighlight'), et "concepts" si besoin pour couvrir tout le cours sans omission.
   - Dernière diapo : layout "takeaway" -> "Synthèse & Réflexes d'Examen" avec 'formulaOrHighlight' (règle d'or) et 4 'bullets' percutantes.
4. LISIBILITÉ & CLARTÉ : Phrases concises et denses en sens, aucune puce vide, français académique impeccable.`
      : `You are an elite editorial instructional designer creating a NotebookLM-grade architectural PDF presentation (graph-paper blueprint style, clean flow diagrams, calibrated scale gauges, crisp math/rule formulas, and analytical callouts).

STRICT RULES:
1. STRICT COURSE FAITHFULNESS: Use ONLY facts, formulas, definitions, and cases from the provided course sheet and OCR.
2. ${styleGuidance}
3. VARIED VISUAL LAYOUTS (9 to 10 slides):
   - Slide 1: "title" cover with 'dossierTag', punchy 'title', italic 'subtitle', 'kicker'.
   - Slide 2: "flow_diagram" showing 3-4 'nodes' ('left', 'right', 'bottom', 'top') and 3-5 labeled 'edges' illustrating the core mechanism or cycle.
   - Slide 3: "definitions_grid" with 'actLabel', core definition in 'subtitle', 2 featured right 'cards' (with 'iconKind'), and 3-column 'bottomStrip'.
   - Slide 4: "scale_gauge" with calibrated 'scaleGauge' spectrum and dark 'analysisTitle'/'analysisBody' footer (or "comparison" if strictly non-scalar).
   - Slide 5: "formula_spotlight" with structured 'formulaBlock' and 2-bar 'barComparison' card (or "concepts").
   - Slide 6: "split_act" with 'actLabel', 'splitLeft', and 'splitRight'.
   - Slides 7..N-1: mix "comparison" (exam traps vs safeguards), "case_study" (worked steps), and "concepts".
   - Final slide: "takeaway" exam checklist and golden rule.`;

    const prompt = [
      isFr
        ? `Génère une présentation visuelle complète (9 à 10 diapositives de style NotebookLM PDF) à partir de ce cours :`
        : `Generate a complete 9 to 10 slide NotebookLM-style visual PDF presentation from this course:`,
      customFocus
        ? isFr
          ? `\nDEMANDE PARTICULIÈRE DE L'ÉLÈVE : ${customFocus}`
          : `\nCUSTOM STUDENT FOCUS: ${customFocus}`
        : '',
      `\n${fullContext}`,
    ]
      .filter(Boolean)
      .join('\n');

    const modelsToTry = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
    let parsed: any = null;
    let lastError: any = null;
    const deckErrors: Array<{ model: string; info: ReturnType<typeof classifyGeminiError>; raw: any }> = [];

    const formulaSchema = {
      type: Type.OBJECT,
      properties: {
        leftSymbol: { type: Type.STRING },
        numerator: { type: Type.STRING },
        denominator: { type: Type.STRING },
        suffix: { type: Type.STRING },
        inlineEquation: { type: Type.STRING },
        caption: { type: Type.STRING },
      },
      required: ['leftSymbol', 'numerator', 'denominator'],
    };

    for (const modelName of modelsToTry) {
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const response = await withTimeout(
            ai.models.generateContent({
              model: modelName,
              contents: prompt,
              config: {
                systemInstruction,
                ...(modelName === 'gemini-4-hydrogen'
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    deckTitle: { type: Type.STRING },
                    subtitle: { type: Type.STRING },
                    dossierTag: { type: Type.STRING },
                    slides: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          slideNumber: { type: Type.INTEGER },
                          layout: {
                            type: Type.STRING,
                            description:
                              'One of: title, flow_diagram, definitions_grid, scale_gauge, formula_spotlight, split_act, comparison, case_study, concepts, mechanism, agenda, takeaway',
                          },
                          kicker: { type: Type.STRING },
                          dossierTag: { type: Type.STRING },
                          actLabel: { type: Type.STRING },
                          title: { type: Type.STRING },
                          subtitle: { type: Type.STRING },
                          bullets: {
                            type: Type.ARRAY,
                            items: { type: Type.STRING },
                          },
                          cards: {
                            type: Type.ARRAY,
                            items: {
                              type: Type.OBJECT,
                              properties: {
                                heading: { type: Type.STRING },
                                body: { type: Type.STRING },
                                tag: { type: Type.STRING },
                                iconKind: { type: Type.STRING },
                              },
                              required: ['heading', 'body'],
                            },
                          },
                          bottomStrip: {
                            type: Type.ARRAY,
                            items: {
                              type: Type.OBJECT,
                              properties: {
                                term: { type: Type.STRING },
                                definition: { type: Type.STRING },
                              },
                              required: ['term', 'definition'],
                            },
                          },
                          flowDiagram: {
                            type: Type.OBJECT,
                            properties: {
                              nodes: {
                                type: Type.ARRAY,
                                items: {
                                  type: Type.OBJECT,
                                  properties: {
                                    id: { type: Type.STRING },
                                    label: { type: Type.STRING },
                                    sublabel: { type: Type.STRING },
                                    position: { type: Type.STRING },
                                    tone: { type: Type.STRING },
                                  },
                                  required: ['id', 'label', 'position'],
                                },
                              },
                              edges: {
                                type: Type.ARRAY,
                                items: {
                                  type: Type.OBJECT,
                                  properties: {
                                    from: { type: Type.STRING },
                                    to: { type: Type.STRING },
                                    label: { type: Type.STRING },
                                    color: { type: Type.STRING },
                                    dashed: { type: Type.BOOLEAN },
                                  },
                                  required: ['from', 'to', 'label'],
                                },
                              },
                            },
                            required: ['nodes', 'edges'],
                          },
                          scaleGauge: {
                            type: Type.OBJECT,
                            properties: {
                              minValue: { type: Type.STRING },
                              maxValue: { type: Type.STRING },
                              minLabel: { type: Type.STRING },
                              midLabel: { type: Type.STRING },
                              maxLabel: { type: Type.STRING },
                              pointerPercent: { type: Type.NUMBER },
                              pointerNote: { type: Type.STRING },
                              analysisTitle: { type: Type.STRING },
                              analysisBody: { type: Type.STRING },
                            },
                            required: [
                              'minValue',
                              'maxValue',
                              'minLabel',
                              'midLabel',
                              'maxLabel',
                              'pointerPercent',
                              'analysisTitle',
                              'analysisBody',
                            ],
                          },
                          formulaBlock: formulaSchema,
                          barComparison: {
                            type: Type.OBJECT,
                            properties: {
                              cardTitle: { type: Type.STRING },
                              cardBody: { type: Type.STRING },
                              yAxisLabel: { type: Type.STRING },
                              bars: {
                                type: Type.ARRAY,
                                items: {
                                  type: Type.OBJECT,
                                  properties: {
                                    label: { type: Type.STRING },
                                    sublabel: { type: Type.STRING },
                                    primaryPercent: { type: Type.NUMBER },
                                    primaryLabel: { type: Type.STRING },
                                    secondaryPercent: { type: Type.NUMBER },
                                    secondaryLabel: { type: Type.STRING },
                                  },
                                  required: [
                                    'label',
                                    'primaryPercent',
                                    'primaryLabel',
                                    'secondaryPercent',
                                    'secondaryLabel',
                                  ],
                                },
                              },
                            },
                            required: ['cardTitle', 'cardBody', 'bars'],
                          },
                          splitLeft: {
                            type: Type.OBJECT,
                            properties: {
                              heading: { type: Type.STRING },
                              description: { type: Type.STRING },
                              formula: formulaSchema,
                              footnote: { type: Type.STRING },
                            },
                            required: ['heading', 'description'],
                          },
                          splitRight: {
                            type: Type.OBJECT,
                            properties: {
                              heading: { type: Type.STRING },
                              description: { type: Type.STRING },
                              formula: formulaSchema,
                              footnote: { type: Type.STRING },
                            },
                            required: ['heading', 'description'],
                          },
                          leftColumn: {
                            type: Type.OBJECT,
                            properties: {
                              heading: { type: Type.STRING },
                              points: { type: Type.ARRAY, items: { type: Type.STRING } },
                            },
                            required: ['heading', 'points'],
                          },
                          rightColumn: {
                            type: Type.OBJECT,
                            properties: {
                              heading: { type: Type.STRING },
                              points: { type: Type.ARRAY, items: { type: Type.STRING } },
                            },
                            required: ['heading', 'points'],
                          },
                          formulaOrHighlight: { type: Type.STRING },
                          speakerNotes: { type: Type.STRING },
                        },
                        required: ['slideNumber', 'layout', 'kicker', 'title', 'bullets', 'speakerNotes'],
                      },
                    },
                  },
                  required: ['deckTitle', 'subtitle', 'dossierTag', 'slides'],
                },
              },
            }),
            48000,
            `Presentation ${modelName}`
          );

          parsed = safeParseJsonObject(response.text ?? '{}');
          if (!parsed || !Array.isArray(parsed.slides) || parsed.slides.length === 0) {
            throw new Error('Empty presentation slides response');
          }
          break;
        } catch (err: any) {
          lastError = err;
          const info = classifyGeminiError(err);
          deckErrors.push({ model: modelName, info, raw: err });
          if (info.isQuotaExceeded) break;
          if ((info.isTransient503 || info.isRateLimit) && attempt < 2) {
            await new Promise((resolve) => setTimeout(resolve, 1200));
          } else {
            break;
          }
        }
      }
      if (parsed) break;
    }

    if (!parsed) {
      const nonQuotaError = deckErrors.find((e) => !e.info.isQuotaExceeded);
      throw (
        (nonQuotaError ? nonQuotaError.raw : lastError) ||
        new Error(isFr ? 'Impossible de générer la présentation.' : 'Failed to generate presentation.')
      );
    }

    const validLayouts = new Set([
      'title',
      'agenda',
      'flow_diagram',
      'definitions_grid',
      'scale_gauge',
      'formula_spotlight',
      'split_act',
      'concepts',
      'mechanism',
      'comparison',
      'case_study',
      'takeaway',
    ]);
    const validPositions = new Set(['left', 'right', 'top', 'bottom', 'center']);
    const validTones = new Set(['dark', 'neutral', 'accent']);
    const validColors = new Set(['green', 'orange', 'dark']);
    const validIcons = new Set(['home', 'factory', 'scale', 'book', 'coin', 'shield', 'cycle', 'chart']);

    const normalizeFormula = (f: any) =>
      f && (f.numerator || f.inlineEquation || f.leftSymbol)
        ? {
            leftSymbol: String(f.leftSymbol || '').trim(),
            numerator: String(f.numerator || '').trim(),
            denominator: String(f.denominator || '').trim(),
            suffix: f.suffix ? String(f.suffix).trim() : undefined,
            inlineEquation: f.inlineEquation ? String(f.inlineEquation).trim() : undefined,
            caption: f.caption ? String(f.caption).trim() : undefined,
          }
        : undefined;

    const normalizedSlides = parsed.slides.slice(0, 12).map((s: any, idx: number) => ({
      slideNumber: idx + 1,
      layout: validLayouts.has(s?.layout) ? s.layout : idx === 0 ? 'title' : 'concepts',
      kicker: String(s?.kicker || `Diapositive ${idx + 1}`).trim(),
      dossierTag: s?.dossierTag ? String(s.dossierTag).trim() : undefined,
      actLabel: s?.actLabel ? String(s.actLabel).trim() : undefined,
      title: String(s?.title || `Section ${idx + 1}`).trim(),
      subtitle: s?.subtitle ? String(s.subtitle).trim() : undefined,
      bullets: Array.isArray(s?.bullets) ? s.bullets.map((b: any) => String(b).trim()).filter(Boolean) : [],
      cards: Array.isArray(s?.cards)
        ? s.cards
            .filter((c: any) => c && (c.heading || c.body))
            .slice(0, 6)
            .map((c: any) => ({
              heading: String(c.heading || '').trim(),
              body: String(c.body || '').trim(),
              tag: c.tag ? String(c.tag).trim() : undefined,
              iconKind: validIcons.has(c.iconKind) ? c.iconKind : undefined,
            }))
        : undefined,
      bottomStrip: Array.isArray(s?.bottomStrip)
        ? s.bottomStrip
            .filter((b: any) => b && (b.term || b.definition))
            .slice(0, 3)
            .map((b: any) => ({
              term: String(b.term || '').trim(),
              definition: String(b.definition || '').trim(),
            }))
        : undefined,
      flowDiagram:
        s?.flowDiagram && Array.isArray(s.flowDiagram.nodes) && s.flowDiagram.nodes.length >= 2
          ? {
              nodes: s.flowDiagram.nodes.slice(0, 5).map((n: any, ni: number) => ({
                id: String(n.id || `n${ni + 1}`),
                label: String(n.label || `Nœud ${ni + 1}`).trim(),
                sublabel: n.sublabel ? String(n.sublabel).trim() : undefined,
                position: validPositions.has(n.position)
                  ? n.position
                  : (['left', 'right', 'bottom', 'top', 'center'][ni % 5] as any),
                tone: validTones.has(n.tone) ? n.tone : ni < 2 ? 'dark' : 'neutral',
              })),
              edges: Array.isArray(s.flowDiagram.edges)
                ? s.flowDiagram.edges.slice(0, 7).map((e: any) => ({
                    from: String(e.from || ''),
                    to: String(e.to || ''),
                    label: String(e.label || '').trim(),
                    color: validColors.has(e.color) ? e.color : 'green',
                    dashed: Boolean(e.dashed),
                  }))
                : [],
            }
          : undefined,
      scaleGauge:
        s?.scaleGauge && s.scaleGauge.analysisBody
          ? {
              minValue: String(s.scaleGauge.minValue ?? '0').trim(),
              maxValue: String(s.scaleGauge.maxValue ?? '1').trim(),
              minLabel: String(s.scaleGauge.minLabel || '').trim(),
              midLabel: String(s.scaleGauge.midLabel || '').trim(),
              maxLabel: String(s.scaleGauge.maxLabel || '').trim(),
              pointerPercent: Math.max(5, Math.min(95, Number(s.scaleGauge.pointerPercent) || 75)),
              pointerNote: s.scaleGauge.pointerNote ? String(s.scaleGauge.pointerNote).trim() : undefined,
              analysisTitle: String(s.scaleGauge.analysisTitle || (isFr ? "Note d'Analyse" : 'Analysis Note')).trim(),
              analysisBody: String(s.scaleGauge.analysisBody || '').trim(),
            }
          : undefined,
      formulaBlock: normalizeFormula(s?.formulaBlock),
      barComparison:
        s?.barComparison && Array.isArray(s.barComparison.bars) && s.barComparison.bars.length >= 1
          ? {
              cardTitle: String(s.barComparison.cardTitle || '').trim(),
              cardBody: String(s.barComparison.cardBody || '').trim(),
              yAxisLabel: s.barComparison.yAxisLabel ? String(s.barComparison.yAxisLabel).trim() : undefined,
              bars: s.barComparison.bars.slice(0, 3).map((b: any) => ({
                label: String(b.label || '').trim(),
                sublabel: b.sublabel ? String(b.sublabel).trim() : undefined,
                primaryPercent: Math.max(5, Math.min(95, Number(b.primaryPercent) || 50)),
                primaryLabel: String(b.primaryLabel || '').trim(),
                secondaryPercent: Math.max(5, Math.min(95, Number(b.secondaryPercent) || 50)),
                secondaryLabel: String(b.secondaryLabel || '').trim(),
              })),
            }
          : undefined,
      splitLeft:
        s?.splitLeft && s.splitLeft.heading
          ? {
              heading: String(s.splitLeft.heading).trim(),
              description: String(s.splitLeft.description || '').trim(),
              formula: normalizeFormula(s.splitLeft.formula),
              footnote: s.splitLeft.footnote ? String(s.splitLeft.footnote).trim() : undefined,
            }
          : undefined,
      splitRight:
        s?.splitRight && s.splitRight.heading
          ? {
              heading: String(s.splitRight.heading).trim(),
              description: String(s.splitRight.description || '').trim(),
              formula: normalizeFormula(s.splitRight.formula),
              footnote: s.splitRight.footnote ? String(s.splitRight.footnote).trim() : undefined,
            }
          : undefined,
      leftColumn:
        s?.leftColumn && s.leftColumn.heading
          ? {
              heading: String(s.leftColumn.heading).trim(),
              points: Array.isArray(s.leftColumn.points)
                ? s.leftColumn.points.map((p: any) => String(p).trim()).filter(Boolean)
                : [],
            }
          : undefined,
      rightColumn:
        s?.rightColumn && s.rightColumn.heading
          ? {
              heading: String(s.rightColumn.heading).trim(),
              points: Array.isArray(s.rightColumn.points)
                ? s.rightColumn.points.map((p: any) => String(p).trim()).filter(Boolean)
                : [],
            }
          : undefined,
      formulaOrHighlight: s?.formulaOrHighlight ? String(s.formulaOrHighlight).trim() : undefined,
      speakerNotes: String(s?.speakerNotes || '').trim(),
    }));

    const defaultDossier = isFr
      ? `DOSSIER ${(sheetContext?.subjectName || 'COURS').toUpperCase()} N°${sheetContext?.chapterNumber || 1}`
      : `DOSSIER ${(sheetContext?.subjectName || 'COURSE').toUpperCase()} #${sheetContext?.chapterNumber || 1}`;

    res.json({
      success: true,
      deck: {
        deckTitle: String(parsed.deckTitle || sheetContext?.title || 'Présentation du cours').trim(),
        subtitle: String(parsed.subtitle || sheetContext?.chapterTitle || sheetContext?.subjectName || '').trim(),
        dossierTag: String(parsed.dossierTag || defaultDossier).trim(),
        style,
        themeId,
        generatedAt: Date.now(),
        slides: normalizedSlides,
      },
    });
  } catch (error: any) {
    const info = classifyGeminiError(error);
    const mapped = buildFriendlyGeminiErrorMessage(
      info,
      language,
      'Erreur lors de la génération de la présentation.',
      'Failed to generate presentation deck.'
    );
    res.json({
      success: false,
      retryable: mapped.retryable,
      quotaExceeded: mapped.quotaExceeded,
      error: mapped.error,
    });
  }
});

app.post('/api/study-sq3r', async (req: Request, res: Response) => {
  const language: 'fr' | 'en' = req.body?.language === 'en' ? 'en' : 'fr';
  const isFr = language === 'fr';
  try {
    const { action, sheetContext, questionText, targetConcept, studentAnswer, sq3rPhase } = req.body || {};
    const ficheSummary = buildFicheContextText(sheetContext);

    if (!ficheSummary.trim()) {
      res.status(400).json({
        success: false,
        error: isFr ? 'Contenu de fiche manquant.' : 'Missing study sheet content.',
      });
      return;
    }

    const modelsToTry = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];

    if (action === 'evaluate') {
      const evalPrompt = isFr
        ? `Tu es un tuteur bienveillant qui interroge l'élève avec la méthode SQ3R (étape : ${String(sq3rPhase || 'question')}).
Question SQ3R posée à l'élève : ${String(questionText || '')}
Notion ciblée : ${String(targetConcept || '')}
Réponse de l'élève : ${String(studentAnswer || '')}

Évalue sa réponse par rapport au cours ci-dessous :
- "feedback" : félicite ce qui est exact, corrige ou complète fidèlement selon le cahier, puis termine par UNE courte question de relance curieuse style SQ3R (ex: « Et d'après toi, qu'est-ce qui changerait si... ? » ou « Hé, savais-tu aussi que... comment expliques-tu ce lien ? ») si des nuances restent à consolider.
- "mastered" : true si la réponse montre une vraie compréhension du point ciblé.

--- COURS ---
${ficheSummary}`
        : `You are a warm academic tutor questioning the student with the SQ3R method (phase: ${String(sq3rPhase || 'question')}).
SQ3R question asked: ${String(questionText || '')}
Target concept: ${String(targetConcept || '')}
Student's answer: ${String(studentAnswer || '')}

Evaluate the student's response against the course below:
- "feedback": affirm what is right, clarify any missing nuance strictly from the notes, and end with ONE brief curious SQ3R follow-up question (e.g., "And in your opinion, what would happen if...?" or "Hey, did you also notice that... why do you think that is?") to deepen understanding.
- "mastered": true if the core idea is understood.

--- COURSE ---
${ficheSummary}`;

      let parsed: any = null;
      let lastError: any = null;
      for (const modelName of modelsToTry) {
        try {
          const response = await withTimeout(
            ai.models.generateContent({
              model: modelName,
              contents: evalPrompt,
              config: {
                ...(modelName === 'gemini-4-hydrogen'
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    feedback: { type: Type.STRING },
                    mastered: { type: Type.BOOLEAN },
                  },
                  required: ['feedback', 'mastered'],
                },
              },
            }),
            20000,
            `SQ3R question eval ${modelName}`
          );
          if (response.text) {
            parsed = safeParseJsonObject(response.text);
            break;
          }
        } catch (err) {
          lastError = err;
        }
      }
      if (!parsed) throw lastError || new Error('SQ3R question evaluation failed.');
      res.json({
        success: true,
        feedback: String(parsed.feedback || '').trim(),
        mastered: Boolean(parsed.mastered),
      });
      return;
    }

    // Default action: generate 5 varied, engaging conversational SQ3R questions
    const genPrompt = isFr
      ? `Tu es un tuteur pédagogue expert de la méthode SQ3R (Survey, Question, Read, Recite, Review).
Génère EXACTEMENT 5 questions SQ3R conversationnelles, vivantes et curieuses basées STRICTEMENT sur le cours ci-dessous (une pour chaque phase : "survey", "question", "read", "recite", "review").

RÈGLE D'OR DE FORMULATION :
Ne rédige JAMAIS des questions scolaires sèches ou répétitives ! Utilise 5 formulations DIFFÉRENTES, naturelles et engageantes qui piquent la curiosité et demandent l'avis ou le raisonnement de l'élève, par exemple :
- « Hé, savais-tu que [fait clé ou surprenant du cours] ? À ton avis, comment / pourquoi [question ouverte] ? »
- « Attends une seconde — regarde de près [notion A] et [notion B] dans ton cahier : d'après toi, que se passe-t-il si... ? »
- « Imagine qu'un camarade te dise « [erreur/piège classique du cours] » : comment lui prouverais-tu la vraie logique du cours ? »
- « Petite énigme de ton chapitre : pourquoi le professeur insiste-t-il sur [point précis], et qu'est-ce que cela change concrètement ? »
- « Sans regarder ta fiche, si tu devais reconstituer le fil conducteur entre [cause/formule] et [effet/résultat], par où commencerais-tu ? »
(Varie librement ces tournures et inventes-en d'autres tout aussi naturelles et précises sur ce cours !)

Pour chaque question, retourne :
- "sq3rPhase" : "survey" | "question" | "read" | "recite" | "review"
- "question" : la question conversationnelle complète adressée directement à l'élève
- "targetConcept" : titre court du point du cours ciblé (3-7 mots)
- "hint" : un indice court tiré du cahier pour aider s'il hésite.

--- COURS ---
${ficheSummary}`
      : `You are an expert tutor applying the SQ3R method (Survey, Question, Read, Recite, Review).
Generate EXACTLY 5 conversational, curiosity-sparking SQ3R questions strictly grounded in the course below (one for each phase: "survey", "question", "read", "recite", "review").

FORMULATION RULE:
NEVER write dry, repetitive textbook prompts! Use 5 DIFFERENT natural, engaging, Socratic openers that invite the student's opinion and reasoning, for example:
- "Hey, did you know that [key/surprising fact from the notes]? In your opinion, how/why [open question]?"
- "Wait a second — look closely at [concept A] vs [concept B] in your notes: what do you think happens if...?"
- "Imagine a friend claims '[common exam trap from this lesson]' — how would you prove them wrong using your notes?"
- "Quick mystery from this chapter: why did the teacher connect [cause] to [effect], and what breaks if one condition changes?"
- "Before peeking back at your sheet, how would you connect [formula/concept] to [real outcome] in your own words?"
(Freely vary and invent even fresher phrasing tailored to this exact course!)

For each item return:
- "sq3rPhase": "survey" | "question" | "read" | "recite" | "review"
- "question": the full conversational SQ3R question spoken directly to the student
- "targetConcept": short label of the course concept targeted (3-7 words)
- "hint": a brief clue from the notes if they get stuck.

--- COURSE ---
${ficheSummary}`;

    let parsed: any = null;
    let lastError: any = null;
    for (const modelName of modelsToTry) {
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: modelName,
            contents: genPrompt,
            config: {
              ...(modelName === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  questions: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        sq3rPhase: {
                          type: Type.STRING,
                          enum: ['survey', 'question', 'read', 'recite', 'review'],
                        },
                        question: { type: Type.STRING },
                        targetConcept: { type: Type.STRING },
                        hint: { type: Type.STRING },
                      },
                      required: ['sq3rPhase', 'question', 'targetConcept', 'hint'],
                    },
                  },
                },
                required: ['questions'],
              },
            },
          }),
          24000,
          `SQ3R gen ${modelName}`
        );
        if (response.text) {
          parsed = safeParseJsonObject(response.text);
          if (Array.isArray(parsed.questions) && parsed.questions.length > 0) break;
        }
      } catch (err) {
        lastError = err;
      }
    }

    if (!parsed || !Array.isArray(parsed.questions)) {
      throw lastError || new Error('SQ3R question generation failed.');
    }

    res.json({
      success: true,
      questions: parsed.questions.map((q: any, idx: number) => ({
        id: `sq3r-ai-${Date.now()}-${idx}`,
        sq3rPhase: q.sq3rPhase || 'question',
        question: String(q.question || '').trim(),
        targetConcept: String(q.targetConcept || '').trim(),
        hint: String(q.hint || '').trim(),
      })),
    });
  } catch (error: any) {
    const info = classifyGeminiError(error);
    const mapped = buildFriendlyGeminiErrorMessage(
      info,
      language,
      'Impossible de générer les questions SQ3R.',
      'Failed to generate SQ3R questions.'
    );
    res.json({
      success: false,
      retryable: mapped.retryable,
      quotaExceeded: mapped.quotaExceeded,
      error: mapped.error,
    });
  }
});

app.post('/api/study-bloom', async (req: Request, res: Response) => {
  const language: 'fr' | 'en' = req.body?.language === 'en' ? 'en' : 'fr';
  const isFr = language === 'fr';
  try {
    const { action, sheetContext, level, promptText, studentAnswer } = req.body || {};
    const ficheSummary = buildFicheContextText(sheetContext);

    if (!ficheSummary.trim()) {
      res.status(400).json({
        success: false,
        error: isFr ? 'Contenu de fiche manquant.' : 'Missing study sheet content.',
      });
      return;
    }

    const modelsToTry = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];

    if (action === 'evaluate') {
      const evalPrompt = isFr
        ? `Tu es un professeur tuteur utilisant la Taxonomie de Bloom (niveau : ${String(level || 'apply').toUpperCase()}).
Évalue la réponse de l'élève avec bienveillance et précision, en citant les notions exactes du cours :
- Défi demandé : ${String(promptText || '')}
- Réponse de l'élève : ${String(studentAnswer || '')}
Termine ton retour par UNE brève question conversationnelle de relance dans l'esprit Bloom (par exemple : si le palier n'est pas encore acquis, guide-le avec une question curieuse « À ton avis, comment... ? » ; s'il est maîtrisé, lance-lui une micro-question teaser pour le palier suivant de la pyramide !).

--- COURS ---
${ficheSummary}`
        : `You are an academic tutor applying Bloom's Taxonomy (level: ${String(level || 'apply').toUpperCase()}).
Evaluate the student's answer constructively and accurately against the course:
- Prompt: ${String(promptText || '')}
- Student answer: ${String(studentAnswer || '')}
End your feedback with ONE brief conversational Bloom follow-up question (if not mastered yet, nudge them with a curious question like "In your opinion, what happens when...?"; if mastered, spark their curiosity for the next Bloom tier!).

--- COURSE ---
${ficheSummary}`;

      let parsed: any = null;
      let lastError: any = null;

      for (const modelName of modelsToTry) {
        try {
          const response = await withTimeout(
            ai.models.generateContent({
              model: modelName,
              contents: evalPrompt,
              config: {
                ...(modelName === 'gemini-4-hydrogen'
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    feedback: { type: Type.STRING },
                    mastered: { type: Type.BOOLEAN },
                  },
                  required: ['feedback', 'mastered'],
                },
              },
            }),
            20000,
            `Bloom eval ${modelName}`
          );
          if (response.text) {
            parsed = safeParseJsonObject(response.text);
            break;
          }
        } catch (err) {
          lastError = err;
        }
      }

      if (!parsed) throw lastError || new Error('Bloom evaluation failed.');
      res.json({
        success: true,
        feedback: String(parsed.feedback || '').trim(),
        mastered: Boolean(parsed.mastered),
      });
      return;
    }

    // Default action: generate 4 Bloom higher-order challenges (Apply, Analyze, Evaluate, Create)
    const genPrompt = isFr
      ? `Tu es un tuteur pédagogue expert de la Taxonomie de Bloom.
À partir du cours ci-dessous, formule 4 questions-défis conversationnelles, engageantes et curieuses pour faire gravir à l'élève les 4 paliers supérieurs de la pyramide de Bloom.

RÈGLE DE FORMULATION (TRÈS IMPORTANT) :
Ne rédige PAS d'ordres secs de manuel (« Appliquez... », « Analysez... »). Parle directement à l'élève avec des formulations variées et stimulantes qui éveillent la réflexion, par exemple :
- « Hé, savais-tu que [fait/formule du cours] ? À ton avis, comment l'appliquerais-tu si... ? »
- « Attends une seconde — regarde ce qui relie [notion A] et [notion B] : d'après toi, pourquoi tout bascule quand... ? »
- « Jouons l'avocat du diable sur cette méthode : jusqu'où lui ferais-tu confiance, et à quel moment faut-il la critiquer selon ton cours ? »
- « Et si c'était toi le professeur aujourd'hui : quel mini-cas original inventerais-tu avec un piège subtil pour tester un ami ? »
(Varie librement les accroches et questions sur chacun des 4 paliers !)

Paliers attendus :
1. "apply" (Appliquer) : mise en situation concrète d'une formule, règle ou définition du cours.
2. "analyze" (Analyser) : comparaison, lien cause-effet ou détection d'un piège de raisonnement.
3. "evaluate" (Évaluer) : critique argumentée, choix de méthode ou examen des limites du modèle.
4. "create" (Créer) : conception d'un cas original, d'une synthèse ou d'une solution combinant plusieurs notions.

--- COURS ---
${ficheSummary}`
      : `You are an engaging academic tutor specializing in Bloom's Taxonomy.
From the course below, craft 4 conversational, curiosity-sparking questions helping the student climb Bloom's upper pyramid tiers.

FORMULATION RULE (CRITICAL):
Do NOT write dry textbook commands ("Apply...", "Analyze..."). Speak directly to the student using 4 varied, natural, thought-provoking formulations — for example:
- "Hey, did you know that [fact/formula from notes]? In your opinion, how would you apply it if...?"
- "Wait a second — look closely at what connects [A] and [B]: why do you think the whole outcome shifts when...?"
- "Let's play devil's advocate on this method: how far would you trust it, and when would you argue against it?"
- "Suppose you were writing tomorrow's exam: what original mini-case and clever trap would you invent to test a friend?"
(Freely vary your phrasing across all 4 tiers!)

Required tiers:
1. "apply" (Apply): concrete worked application of a formula, rule, or definition.
2. "analyze" (Analyze): compare mechanisms, trace cause-and-effect, or spot reasoning traps.
3. "evaluate" (Evaluate): critique an argument, justify a choice, or judge model limits.
4. "create" (Create): design an original problem, synthesis, or multi-concept solution.

--- COURSE ---
${ficheSummary}`;

    let parsed: any = null;
    let lastError: any = null;

    for (const modelName of modelsToTry) {
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: modelName,
            contents: genPrompt,
            config: {
              ...(modelName === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  challenges: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        level: { type: Type.STRING, enum: ['apply', 'analyze', 'evaluate', 'create'] },
                        prompt: { type: Type.STRING },
                        hint: { type: Type.STRING },
                        modelGuide: { type: Type.STRING },
                      },
                      required: ['level', 'prompt', 'hint', 'modelGuide'],
                    },
                  },
                },
                required: ['challenges'],
              },
            },
          }),
          24000,
          `Bloom gen ${modelName}`
        );
        if (response.text) {
          parsed = safeParseJsonObject(response.text);
          if (Array.isArray(parsed.challenges) && parsed.challenges.length > 0) break;
        }
      } catch (err) {
        lastError = err;
      }
    }

    if (!parsed || !Array.isArray(parsed.challenges)) {
      throw lastError || new Error('Bloom generation failed.');
    }

    res.json({
      success: true,
      challenges: parsed.challenges,
    });
  } catch (error: any) {
    const info = classifyGeminiError(error);
    const mapped = buildFriendlyGeminiErrorMessage(
      info,
      language,
      'Impossible de générer les défis de Bloom.',
      'Failed to generate Bloom challenges.'
    );
    res.json({
      success: false,
      retryable: mapped.retryable,
      quotaExceeded: mapped.quotaExceeded,
      error: mapped.error,
    });
  }
});

app.post('/api/fix-gap', async (req: Request, res: Response) => {
  const language: 'fr' | 'en' = req.body?.language === 'en' ? 'en' : 'fr';
  const isFr = language === 'fr';
  try {
    const { sheetContext, missedQuestion, expectedAnswer, studentAttempt } = req.body || {};
    const ficheSummary = buildFicheContextText(sheetContext);

    if (!missedQuestion) {
      res.status(400).json({
        success: false,
        error: isFr ? 'Question manquée non fournie.' : 'Missed question is required.',
      });
      return;
    }

    const prompt = isFr
      ? `Tu es un tuteur diagnostiqueur d'excellence. L'élève a identifié une lacune sur un exercice pratique :
- Question / Problème manqué : ${String(missedQuestion)}
- Réponse attendue : ${String(expectedAnswer || '')}
${studentAttempt ? `- Tentative de l'élève : ${String(studentAttempt)}` : ''}

Crée un exercice de remédiation ciblé et progressif (différent de la question initiale mais testant exactement la même notion/formule) pour combler cette lacune immédiatement :
- "question" : nouvel énoncé d'entraînement ciblé et clair
- "hint" : indice court pour débloquer le raisonnement
- "keyRule" : la règle exacte ou définition du cours à retenir
- "solution" : corrigé détaillé étape par étape

--- COURS ---
${ficheSummary}`
      : `You are an expert diagnostic tutor. The student identified a gap on a practice problem:
- Missed problem: ${String(missedQuestion)}
- Expected answer: ${String(expectedAnswer || '')}
${studentAttempt ? `- Student attempt: ${String(studentAttempt)}` : ''}

Create one targeted remedial practice problem (testing the exact same concept/formula with fresh context) to fix this gap:
- "question": clear focused practice prompt
- "hint": concise hint
- "keyRule": core rule/definition to remember
- "solution": step-by-step solution

--- COURSE ---
${ficheSummary}`;

    const modelsToTry = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
    let parsed: any = null;
    let lastError: any = null;

    for (const modelName of modelsToTry) {
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              ...(modelName === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  hint: { type: Type.STRING },
                  keyRule: { type: Type.STRING },
                  solution: { type: Type.STRING },
                },
                required: ['question', 'hint', 'keyRule', 'solution'],
              },
            },
          }),
          22000,
          `Fix gap ${modelName}`
        );
        if (response.text) {
          parsed = safeParseJsonObject(response.text);
          if (parsed.question && parsed.solution) break;
        }
      } catch (err) {
        lastError = err;
      }
    }

    if (!parsed || !parsed.question) {
      throw lastError || new Error('Gap remediation failed.');
    }

    res.json({
      success: true,
      remedialExercise: {
        question: String(parsed.question).trim(),
        hint: String(parsed.hint || '').trim(),
        keyRule: String(parsed.keyRule || '').trim(),
        solution: String(parsed.solution).trim(),
      },
    });
  } catch (error: any) {
    const info = classifyGeminiError(error);
    const mapped = buildFriendlyGeminiErrorMessage(
      info,
      language,
      "Impossible de générer l'exercice de correction.",
      'Failed to generate remedial exercise.'
    );
    res.json({
      success: false,
      retryable: mapped.retryable,
      quotaExceeded: mapped.quotaExceeded,
      error: mapped.error,
    });
  }
});

function inferSubjectArchetype(subjectId: number, subjectName: string): string {
  const id = Number(subjectId);
  const name = String(subjectName || '').toLowerCase();
  if (id === 2 || id === 3 || name.includes('comptabilité générale')) return 'accounting_ledger';
  if (id === 0 || id === 1 || id === 4 || id === 5 || id === 12 || name.includes('math') || name.includes('analytique') || name.includes('financ')) {
    return 'quant_formula';
  }
  if (id === 13 || name.includes('droit') || name.includes('law')) return 'legal_syllogism';
  if (id === 6 || id === 9 || id === 11 || id === 14 || name.includes('philo') || name.includes('français') || name.includes('management') || name.includes('cmc')) {
    return 'humanities_dialectic';
  }
  if (id === 7 || id === 8 || name.includes('anglais') || name.includes('english') || name.includes('espagnol') || name.includes('spanish')) {
    return 'language_arena';
  }
  return 'concept_lab';
}

app.post('/api/adaptive-course-tools', async (req: Request, res: Response) => {
  const language: 'fr' | 'en' = req.body?.language === 'en' ? 'en' : 'fr';
  const isFr = language === 'fr';

  try {
    const { sheetContext } = req.body || {};
    const ficheSummary = buildFicheContextText(sheetContext);
    const ocrExcerpt = sheetContext?.ocr_transcript
      ? `\n\n--- EXTRAIT OCR DU CAHIER ---\n${String(sheetContext.ocr_transcript).slice(0, 6000)}`
      : '';
    const fullContext = `${ficheSummary}${ocrExcerpt}`.trim();

    if (!fullContext) {
      res.status(400).json({
        success: false,
        error: isFr ? 'Contenu de fiche manquant.' : 'Missing study sheet content.',
      });
      return;
    }

    const subjectId = Number(sheetContext?.subjectId ?? 15);
    const subjectName = String(sheetContext?.subjectName || 'Autre discipline');
    const methodology = SUBJECT_METHODOLOGY[subjectId] || SUBJECT_METHODOLOGY[15];
    const recommendedArchetype = inferSubjectArchetype(subjectId, subjectName);

    const prompt = isFr
      ? `Tu es un ingénieur pédagogique IA d'élite spécialisé dans la matière « ${subjectName} ».
Méthodologie officielle de la matière : ${methodology}
Archétype conseillé pour cette matière : "${recommendedArchetype}" (choisis l'archétype le plus fidèle à CE cours précis).

Analyse le cours précis ci-dessous et construis un kit d'apprentissage 100% adapté à la matière ET au chapitre précis :
1. "detectedSpecialty" : spécialité exacte de CE cours (ex: "Comptabilité Analytique · Seuil de Rentabilité", "Droit Civil · Responsabilité du fait des choses", "Anglais des Affaires · Incoterms & Négociation").
2. "archetype" : un parmi ["quant_formula", "accounting_ledger", "legal_syllogism", "humanities_dialectic", "language_arena", "concept_lab"].
3. "studyCoachPersona" : rôle de coach vocal adapté à cette matière (ex: "Expert-comptable exigeant mais bienveillant", "Maître de conférences en droit", "Coach natif Business English").
4. "examSuccessFormula" : règle d'or exacte attendue par le correcteur sur la copie pour CE cours précis.
5. "sq3rSurveyChecklist" : 4 points de balayage rapides spécifiques à cette matière et ce cours avant lecture.
6. "sq3rCustomQuestions" : 4 questions SQ3R conversationnelles, curieuses et variées ciblées sur ce cours précis (ex: « Hé, savais-tu que... À ton avis, comment... ? », « Attends : que se passe-t-il selon toi si... ? », « Imagine qu'un ami confonde... comment lui expliquerais-tu ? » — jamais de phrases sèches ou identiques !).
7. "spacedFocusPlan" : exactement 5 entrées pour les jours [1, 3, 7, 14, 30] adaptées au contenu exact du cours.
8. Renseigne le laboratoire interactif correspondant à l'archetype choisi (et aussi "conceptLab" en complément léger si pertinent) :
   - Si "quant_formula" -> remplis "formulaLab" avec UNE formule mathématique/financière/économique clé extraite DU COURS :
     * "expression" doit être une formule arithmétique valide utilisant EXCLUSIVEMENT les "key" des variables (ex: "charges_fixes / (taux_mscv / 100)" ou "capital * pow(1 + taux / 100, duree)"), opérateurs + - * / ^ ( ) et fonctions pow, sqrt, abs, round.
     * Fournis 2 à 4 variables numériques réalistes issues des chiffres du cours avec min, max, step, defaultValue, unit.
   - Si "accounting_ledger" -> remplis "journalLab" avec une opération comptable réelle du cours à passer au journal (lignes "debit" et "credit" équilibrées : somme Débit = somme Crédit !).
   - Si "legal_syllogism" ou "humanities_dialectic" -> remplis "dialecticLab" :
     * mode="syllogism" en Droit (Faits & Qualification -> Majeure du cours -> Mineure -> Conclusion)
     * mode="dialectic" en Philosophie / CMC (Problématisation -> Thèse -> Antithèse -> Dépassement)
     * mode="strategy_matrix" en Management (Diagnostic interne/externe -> Options -> Choix argumenté)
     * mode="contraction" en Français (Idée directrice -> Articulations logiques -> Rédaction calibrée, avec targetWordCount)
   - Si "language_arena" -> remplis "languageLab" avec 3 pièges précis du cours, 2 phrases de thème/version à traduire avec corrigé, et un scénario de jeu de rôle oral pour Gemini Live.
   - Si "concept_lab" (ou pour EPS/Sciences/autre) -> remplis "conceptLab" avec 3 paires de notions proches du cours à distinguer + une chaîne causale en 3-5 étapes.

--- COURS À ADAPTER ---
${fullContext.slice(0, 18000)}
--- FIN ---`
      : `You are an elite instructional AI engineer specialized in "${subjectName}".
Subject methodology: ${methodology}
Recommended archetype: "${recommendedArchetype}".

Analyze this specific lesson and build a 100% subject-and-lesson-adaptive learning toolkit in English:
- Fill "detectedSpecialty", "archetype", "studyCoachPersona", "examSuccessFormula", 4 "sq3rSurveyChecklist" items, 4 conversational, curiosity-sparking, varied course-specific "sq3rCustomQuestions" (e.g., "Hey, did you know that... In your opinion, how...?", "Wait — what happens if...?", "Suppose a classmate thought..."), and 5 "spacedFocusPlan" items for days [1, 3, 7, 14, 30].
- Populate the matching interactive lab for the chosen archetype ("formulaLab" with valid arithmetic expression using only variable keys + - * / ^ pow sqrt, OR "journalLab" with balanced debit/credit lines, OR "dialecticLab", OR "languageLab", OR "conceptLab").

--- COURSE ---
${fullContext.slice(0, 18000)}
--- END ---`;

    const modelsToTry = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
    let parsed: any = null;
    let lastError: any = null;

    for (const modelName of modelsToTry) {
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              ...(modelName === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  detectedSpecialty: { type: Type.STRING },
                  archetype: {
                    type: Type.STRING,
                    enum: [
                      'quant_formula',
                      'accounting_ledger',
                      'legal_syllogism',
                      'humanities_dialectic',
                      'language_arena',
                      'concept_lab',
                    ],
                  },
                  studyCoachPersona: { type: Type.STRING },
                  examSuccessFormula: { type: Type.STRING },
                  sq3rSurveyChecklist: { type: Type.ARRAY, items: { type: Type.STRING } },
                  sq3rCustomQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                  spacedFocusPlan: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        day: { type: Type.INTEGER },
                        focusTitle: { type: Type.STRING },
                        task: { type: Type.STRING },
                      },
                      required: ['day', 'focusTitle', 'task'],
                    },
                  },
                  formulaLab: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      formulaDisplay: { type: Type.STRING },
                      expression: { type: Type.STRING },
                      outputLabel: { type: Type.STRING },
                      outputUnit: { type: Type.STRING },
                      variables: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            key: { type: Type.STRING },
                            label: { type: Type.STRING },
                            unit: { type: Type.STRING },
                            defaultValue: { type: Type.NUMBER },
                            min: { type: Type.NUMBER },
                            max: { type: Type.NUMBER },
                            step: { type: Type.NUMBER },
                          },
                          required: ['key', 'label', 'unit', 'defaultValue', 'min', 'max', 'step'],
                        },
                      },
                      whatIfQuestion: { type: Type.STRING },
                      interpretationRule: { type: Type.STRING },
                    },
                    required: ['title', 'formulaDisplay', 'expression', 'outputLabel', 'outputUnit', 'variables', 'whatIfQuestion', 'interpretationRule'],
                  },
                  journalLab: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      scenario: { type: Type.STRING },
                      expectedLines: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            side: { type: Type.STRING, enum: ['debit', 'credit'] },
                            accountLabel: { type: Type.STRING },
                            amount: { type: Type.NUMBER },
                            explanation: { type: Type.STRING },
                          },
                          required: ['side', 'accountLabel', 'amount', 'explanation'],
                        },
                      },
                      keyRule: { type: Type.STRING },
                    },
                    required: ['title', 'scenario', 'expectedLines', 'keyRule'],
                  },
                  dialecticLab: {
                    type: Type.OBJECT,
                    properties: {
                      mode: { type: Type.STRING, enum: ['syllogism', 'dialectic', 'strategy_matrix', 'contraction'] },
                      title: { type: Type.STRING },
                      casePrompt: { type: Type.STRING },
                      targetWordCount: { type: Type.INTEGER },
                      steps: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            label: { type: Type.STRING },
                            guidePlaceholder: { type: Type.STRING },
                            modelAnswer: { type: Type.STRING },
                          },
                          required: ['label', 'guidePlaceholder', 'modelAnswer'],
                        },
                      },
                    },
                    required: ['mode', 'title', 'casePrompt', 'steps'],
                  },
                  languageLab: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      targetLanguageLabel: { type: Type.STRING },
                      trapsToWatch: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            trap: { type: Type.STRING },
                            correction: { type: Type.STRING },
                            example: { type: Type.STRING },
                          },
                          required: ['trap', 'correction', 'example'],
                        },
                      },
                      translationDrills: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            promptSentence: { type: Type.STRING },
                            direction: { type: Type.STRING },
                            modelTranslation: { type: Type.STRING },
                          },
                          required: ['promptSentence', 'direction', 'modelTranslation'],
                        },
                      },
                      liveRoleplayScenario: { type: Type.STRING },
                    },
                    required: ['title', 'targetLanguageLabel', 'trapsToWatch', 'translationDrills', 'liveRoleplayScenario'],
                  },
                  conceptLab: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      pairs: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            conceptA: { type: Type.STRING },
                            conceptB: { type: Type.STRING },
                            keyDifference: { type: Type.STRING },
                            courseExample: { type: Type.STRING },
                          },
                          required: ['conceptA', 'conceptB', 'keyDifference', 'courseExample'],
                        },
                      },
                      causalityPrompt: { type: Type.STRING },
                      causalitySteps: { type: Type.ARRAY, items: { type: Type.STRING } },
                    },
                    required: ['title', 'pairs', 'causalityPrompt', 'causalitySteps'],
                  },
                },
                required: [
                  'detectedSpecialty',
                  'archetype',
                  'studyCoachPersona',
                  'examSuccessFormula',
                  'sq3rSurveyChecklist',
                  'sq3rCustomQuestions',
                  'spacedFocusPlan',
                ],
              },
            },
          }),
          32000,
          `AdaptiveToolkit ${modelName}`
        );

        if (response.text) {
          parsed = safeParseJsonObject(response.text);
          if (parsed?.detectedSpecialty) break;
        }
      } catch (err) {
        lastError = err;
      }
    }

    if (!parsed || !parsed.detectedSpecialty) {
      throw lastError || new Error('Adaptive course toolkit generation failed.');
    }

    res.json({
      success: true,
      toolkit: {
        ...parsed,
        generatedAt: Date.now(),
      },
    });
  } catch (error: any) {
    const info = classifyGeminiError(error);
    const mapped = buildFriendlyGeminiErrorMessage(
      info,
      language,
      "Impossible d'adapter les outils à ce cours pour le moment.",
      'Failed to adapt tools to this course.'
    );
    res.json({
      success: false,
      retryable: mapped.retryable,
      quotaExceeded: mapped.quotaExceeded,
      error: mapped.error,
    });
  }
});

app.post('/api/study-evaluate-ai', async (req: Request, res: Response) => {
  const language: 'fr' | 'en' = req.body?.language === 'en' ? 'en' : 'fr';
  const isFr = language === 'fr';

  try {
    const { mode, sheetContext, payload } = req.body || {};
    const ficheSummary = buildFicheContextText(sheetContext);

    if (!ficheSummary.trim()) {
      res.status(400).json({
        success: false,
        error: isFr ? 'Contenu de fiche manquant.' : 'Missing study sheet content.',
      });
      return;
    }

    const modelsToTry = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];

    if (mode === 'sq3r_recite') {
      const reciteText = String(payload?.reciteText || '').trim();
      const prompt = isFr
        ? `Tu es un tuteur expert SQ3R. L'élève vient de rédiger de mémoire sa restitution (étape 4 Recite) sans regarder son cahier :
--- RESTITUTION DE L'ÉLÈVE ---
${reciteText}
--- FIN ---

Compare sémantiquement avec le cours ci-dessous (même si l'élève reformule avec ses propres mots) et renvoie un JSON strict :
- "scorePercent" (entier 0..100 reflétant la fidélité et complétude)
- "matchedConcepts" (notions bien restituées)
- "missingConcepts" (notions ou nuances clés oubliées)
- "feedback" (retour bienveillant, précis et actionnable en 2-4 phrases)

--- COURS ---
${ficheSummary}`
        : `Evaluate the student's closed-book SQ3R Recite recall semantically against the course:
--- STUDENT RECALL ---
${reciteText}
--- END ---
Return strict JSON: scorePercent (0-100), matchedConcepts, missingConcepts, feedback.

--- COURSE ---
${ficheSummary}`;

      let parsed: any = null;
      let lastError: any = null;
      for (const modelName of modelsToTry) {
        try {
          const response = await withTimeout(
            ai.models.generateContent({
              model: modelName,
              contents: prompt,
              config: {
                ...(modelName === 'gemini-4-hydrogen'
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    scorePercent: { type: Type.INTEGER },
                    matchedConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
                    missingConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
                    feedback: { type: Type.STRING },
                  },
                  required: ['scorePercent', 'matchedConcepts', 'missingConcepts', 'feedback'],
                },
              },
            }),
            20000,
            `SQ3R eval ${modelName}`
          );
          parsed = safeParseJsonObject(response.text || '{}');
          break;
        } catch (err) {
          lastError = err;
        }
      }
      if (!parsed) throw lastError || new Error('SQ3R evaluation failed');
      res.json({
        success: true,
        scorePercent: Math.max(0, Math.min(100, Math.round(Number(parsed.scorePercent) || 0))),
        matchedConcepts: Array.isArray(parsed.matchedConcepts) ? parsed.matchedConcepts : [],
        missingConcepts: Array.isArray(parsed.missingConcepts) ? parsed.missingConcepts : [],
        feedback: String(parsed.feedback || ''),
      });
      return;
    }

    if (mode === 'practice_answer') {
      const question = String(payload?.question || '');
      const expectedAnswer = String(payload?.expectedAnswer || '');
      const studentAttempt = String(payload?.studentAttempt || '');
      const prompt = isFr
        ? `Tu es un correcteur bienveillant de « ${sheetContext?.subjectName || 'Cours'} ».
Problème posé : ${question}
Corrigé attendu : ${expectedAnswer}
Réponse de l'élève : ${studentAttempt}

Évalue la réponse de l'élève :
- "isCorrect" : true si la réponse maîtrise l'essentiel de la règle/calcul/raisonnement attendu, false s'il y a une lacune ou erreur significative.
- "feedback" : explication claire de ce qui est juste et de ce qui manque/coince.
- "detectedGapConcept" : si isCorrect=false, formule en 1 phrase la notion précise du cours à retravailler (sinon "").

--- COURS ---
${ficheSummary}`
        : `Grade the student's practice answer for "${sheetContext?.subjectName || 'Course'}":
Problem: ${question}
Expected: ${expectedAnswer}
Student attempt: ${studentAttempt}
Return JSON: isCorrect (boolean), feedback (string), detectedGapConcept (string).

--- COURSE ---
${ficheSummary}`;

      let parsed: any = null;
      let lastError: any = null;
      for (const modelName of modelsToTry) {
        try {
          const response = await withTimeout(
            ai.models.generateContent({
              model: modelName,
              contents: prompt,
              config: {
                ...(modelName === 'gemini-4-hydrogen'
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    isCorrect: { type: Type.BOOLEAN },
                    feedback: { type: Type.STRING },
                    detectedGapConcept: { type: Type.STRING },
                  },
                  required: ['isCorrect', 'feedback', 'detectedGapConcept'],
                },
              },
            }),
            20000,
            `Practice eval ${modelName}`
          );
          parsed = safeParseJsonObject(response.text || '{}');
          break;
        } catch (err) {
          lastError = err;
        }
      }
      if (!parsed) throw lastError || new Error('Practice evaluation failed');
      res.json({
        success: true,
        isCorrect: Boolean(parsed.isCorrect),
        feedback: String(parsed.feedback || ''),
        detectedGapConcept: String(parsed.detectedGapConcept || ''),
      });
      return;
    }

    if (mode === 'generate_practice_problem') {
      const openGaps = Array.isArray(payload?.openGaps) ? payload.openGaps : [];
      const subjectName = String(sheetContext?.subjectName || 'Cours');
      const prompt = isFr
        ? `Tu es concepteur de sujets d'examen pour la matière « ${subjectName} ».
Crée UN NOUVEAU problème pratique original de type examen parfaitement adapté à la matière et au cours ci-dessous${openGaps.length > 0 ? ` (en ciblant en priorité les lacunes ouvertes : ${openGaps.map((g: any) => g.relatedConcept).join(' ; ')})` : ''}.
Renvoie JSON :
- "sourceLabel" : étiquette courte adaptée à la matière (ex: "Exercice chiffré IA", "Cas juridique IA", "Problème de synthèse IA")
- "q" : énoncé complet, clair et réaliste (avec données chiffrées/faits si la matière l'exige)
- "a" : corrigé détaillé étape par étape conforme au cours.

--- COURS ---
${ficheSummary}`
        : `Create ONE fresh exam-style practice problem tailored to "${subjectName}" and the course below${openGaps.length > 0 ? ` targeting open gaps: ${openGaps.map((g: any) => g.relatedConcept).join('; ')}` : ''}.
Return JSON: sourceLabel, q, a.

--- COURSE ---
${ficheSummary}`;

      let parsed: any = null;
      let lastError: any = null;
      for (const modelName of modelsToTry) {
        try {
          const response = await withTimeout(
            ai.models.generateContent({
              model: modelName,
              contents: prompt,
              config: {
                ...(modelName === 'gemini-4-hydrogen'
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    sourceLabel: { type: Type.STRING },
                    q: { type: Type.STRING },
                    a: { type: Type.STRING },
                  },
                  required: ['sourceLabel', 'q', 'a'],
                },
              },
            }),
            22000,
            `Gen practice ${modelName}`
          );
          parsed = safeParseJsonObject(response.text || '{}');
          if (parsed.q && parsed.a) break;
        } catch (err) {
          lastError = err;
        }
      }
      if (!parsed || !parsed.q) throw lastError || new Error('Problem generation failed');
      res.json({
        success: true,
        problem: {
          id: `custom-prob-${Date.now()}`,
          sourceLabel: String(parsed.sourceLabel || (isFr ? 'Problème adaptatif IA' : 'AI Practice Problem')),
          q: String(parsed.q).trim(),
          a: String(parsed.a).trim(),
          createdAt: Date.now(),
        },
      });
      return;
    }

    if (mode === 'evaluate_adaptive_lab') {
      const labType = String(payload?.labType || 'dialectic');
      const taskPrompt = String(payload?.taskPrompt || '');
      const studentSubmission = String(payload?.studentSubmission || '');
      const prompt = isFr
        ? `Tu es professeur correcteur spécialisé en « ${sheetContext?.subjectName || 'Cours'} » (atelier : ${labType}).
Consigne / Cas : ${taskPrompt}
Production de l'élève : ${studentSubmission}

Évalue la méthodologie propre à la matière et la fidélité au cours :
- "feedback" : analyse structurée (points forts, erreurs méthodologiques ou oublis du cours, conseil précis).
- "mastered" : true si la production respecte la méthode de la matière et l'essentiel du cours.

--- COURS ---
${ficheSummary}`
        : `Evaluate the student's subject-specific lab submission (${labType}) for "${sheetContext?.subjectName || 'Course'}":
Prompt: ${taskPrompt}
Submission: ${studentSubmission}
Return JSON: feedback, mastered (boolean).

--- COURSE ---
${ficheSummary}`;

      let parsed: any = null;
      let lastError: any = null;
      for (const modelName of modelsToTry) {
        try {
          const response = await withTimeout(
            ai.models.generateContent({
              model: modelName,
              contents: prompt,
              config: {
                ...(modelName === 'gemini-4-hydrogen'
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    feedback: { type: Type.STRING },
                    mastered: { type: Type.BOOLEAN },
                  },
                  required: ['feedback', 'mastered'],
                },
              },
            }),
            20000,
            `Lab eval ${modelName}`
          );
          parsed = safeParseJsonObject(response.text || '{}');
          break;
        } catch (err) {
          lastError = err;
        }
      }
      if (!parsed) throw lastError || new Error('Adaptive lab evaluation failed');
      res.json({
        success: true,
        feedback: String(parsed.feedback || ''),
        mastered: Boolean(parsed.mastered),
      });
      return;
    }

    res.status(400).json({ success: false, error: 'Unsupported evaluation mode.' });
  } catch (error: any) {
    const info = classifyGeminiError(error);
    const mapped = buildFriendlyGeminiErrorMessage(
      info,
      language,
      "Erreur lors de l'évaluation IA.",
      'AI evaluation failed.'
    );
    res.json({
      success: false,
      retryable: mapped.retryable,
      quotaExceeded: mapped.quotaExceeded,
      error: mapped.error,
    });
  }
});

async function startServer() {
  const distIndex = path.resolve(__dirname, 'dist/index.html');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' && fs.existsSync(distIndex));
  const staticRoot = isProd ? path.resolve(__dirname, 'dist') : path.resolve(__dirname, 'public');

  // Explicit PWA Endpoints for 100% compliant Manifest and Service Worker delivery
  app.get(['/manifest.json', '/manifest.webmanifest'], (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(staticRoot, 'manifest.json'));
  });

  app.get('/sw.js', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(staticRoot, 'sw.js'));
  });

  app.get('/offline.html', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.sendFile(path.join(staticRoot, 'offline.html'));
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(__dirname, 'dist/index.html'));
    });
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/api/live-tutor' });

  wss.on('connection', (clientWs) => {
    let liveSession: any = null;
    let isClosing = false;

    const safeSend = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    clientWs.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString());

        if (msg.type === 'init') {
          if (liveSession) {
            try {
              liveSession.close();
            } catch {
              // ignore
            }
          }

          const isFr = msg.language !== 'en';
          const isExplainMode = msg.mode === 'explain';
          const isPartExplainMode = msg.mode === 'part_explain';
          const isAudioOnlyMode = isExplainMode || isPartExplainMode;
          const allowedVoices = ['Zephyr', 'Kore', 'Puck', 'Charon', 'Fenrir'];
          const voiceName = allowedVoices.includes(msg.voiceName) ? msg.voiceName : 'Zephyr';
          const ficheSummary = buildFicheContextText(msg.sheetContext);
          const partLabel = String(msg.partLabel || msg.sheetContext?.partLabel || '').trim();
          const exactPartText = String(
            msg.exactPartText || msg.sheetContext?.ocr_transcript || ''
          ).trim();
          const subjectId = Number(msg.sheetContext?.subjectId ?? 15);
          const subjectMethodology = SUBJECT_METHODOLOGY[subjectId] || SUBJECT_METHODOLOGY[15];

          const studyMastery = msg.studyMastery || {};
          const focusContext = msg.focusContext || null;

          const masteryContextBlock = (() => {
            const lines: string[] = [];
            if (studyMastery.detectedSpecialty) {
              lines.push(`Spécialité détectée : ${studyMastery.detectedSpecialty}`);
            }
            if (studyMastery.examSuccessFormula) {
              lines.push(`Critère clé d'examen : ${studyMastery.examSuccessFormula}`);
            }
            if (studyMastery.sq3r) {
              const s = studyMastery.sq3r;
              lines.push(
                `Progression SQ3R : Survey=${Boolean(s.surveyDone)}, Question=${Boolean(s.questionDone)}, Read=${Boolean(s.readDone)}, Recite=${Boolean(s.reciteDone)} (score ${s.reciteMatchScore ?? 'N/A'}%), Review=${Boolean(s.reviewDone)}`
              );
              if (Array.isArray(s.customQuestions) && s.customQuestions.length > 0) {
                lines.push(`Questions de l'élève (SQ3R) : ${s.customQuestions.join(' | ')}`);
              }
            }
            if (Array.isArray(studyMastery.bloom) && studyMastery.bloom.length > 0) {
              lines.push(
                `Pyramide de Bloom : ${studyMastery.bloom
                  .map((b: any) => `${b.level}(${b.completed ? 'validé' : 'en cours'})`)
                  .join(', ')}`
              );
            }
            if (studyMastery.spacedRepetition) {
              const sr = studyMastery.spacedRepetition;
              lines.push(
                `Répétition espacée J+1,3,7,14,30 validés : [${(sr.completedDays || []).join(', ')}]`
              );
              if (Array.isArray(sr.cardsToReview) && sr.cardsToReview.length > 0) {
                lines.push(
                  `Flashcards prioritaires à revoir (${sr.cardsToReview.length}) : ${sr.cardsToReview
                    .slice(0, 6)
                    .map((c: any) => `${c.front} => ${c.back}`)
                    .join(' || ')}`
                );
              }
            }
            if (Array.isArray(studyMastery.openGaps) && studyMastery.openGaps.length > 0) {
              lines.push(
                `Lacunes ouvertes à corriger (${studyMastery.openGaps.length}) :\n${studyMastery.openGaps
                  .slice(0, 5)
                  .map(
                    (g: any, idx: number) =>
                      `  #${idx + 1}: "${g.sourceQuestion}" | Règle liée: ${g.relatedConcept} | Réponse attendue: ${g.expectedAnswer}${g.studentAttempt ? ` | Tentative élève: ${g.studentAttempt}` : ''}`
                  )
                  .join('\n')}`
              );
            }
            return lines.join('\n');
          })();

          const focusBlock = focusContext
            ? isFr
              ? `\nACTIVITÉ EN COURS DE L'ÉLÈVE : ${focusContext.label} (zone: ${focusContext.area})
${focusContext.promptSeed ? `Élément actif sur l'écran de l'élève :\n${focusContext.promptSeed}` : ''}
Consigne directe pour cette activité :
- Adapte immédiatement ton rôle de coach à cette activité (ex: juge bienveillant de récitation SQ3R, examinateur socratique pour ce palier Bloom, débloqueur de lacune étape par étape sans donner toute la réponse d'un coup, animateur de sprint Flashcards/J+X, ou partenaire de simulation/jeu de rôle pour l'atelier de la matière).
- Dès que l'élève réussit ou valide un élément à l'oral, utilise tes outils (record_sq3r_recite, mark_bloom_tier_mastered, mark_gap_fixed, add_study_flashcard, complete_spaced_day, save_live_insight) pour mettre à jour son tableau de bord en direct et dis-le lui.`
              : `\nCURRENT STUDENT ACTIVITY: ${focusContext.label} (area: ${focusContext.area})
${focusContext.promptSeed ? `Active screen prompt:\n${focusContext.promptSeed}` : ''}
Immediately tailor your coaching to this activity and call your workspace tools (record_sq3r_recite, mark_bloom_tier_mastered, mark_gap_fixed, add_study_flashcard, complete_spaced_day, save_live_insight) whenever the student earns mastery or wants a flashcard/insight saved.`
            : '';

          const liveStudyTools: FunctionDeclaration[] = [
            {
              name: 'record_sq3r_recite',
              description:
                'Enregistre la restitution orale SQ3R (étape 4 Recite) de l’élève et son pourcentage de couverture du cours.',
              parameters: {
                type: Type.OBJECT,
                properties: {
                  reciteSummary: {
                    type: Type.STRING,
                    description: 'Synthèse fidèle de ce que l’élève vient d’expliquer de mémoire.',
                  },
                  estimatedCoveragePercent: {
                    type: Type.INTEGER,
                    description: 'Score estimé entre 0 et 100.',
                  },
                  markComplete: {
                    type: Type.BOOLEAN,
                    description: 'Vrai si la restitution couvre l’essentiel du cours.',
                  },
                },
                required: ['reciteSummary', 'estimatedCoveragePercent', 'markComplete'],
              },
            },
            {
              name: 'mark_bloom_tier_mastered',
              description:
                'Valide un palier supérieur de la pyramide de Bloom (apply, analyze, evaluate, create) après défense orale réussie.',
              parameters: {
                type: Type.OBJECT,
                properties: {
                  level: {
                    type: Type.STRING,
                    enum: ['apply', 'analyze', 'evaluate', 'create'],
                  },
                  oralFeedback: {
                    type: Type.STRING,
                    description: 'Feedback pédagogique synthétique sur la réponse orale.',
                  },
                  studentOralSummary: {
                    type: Type.STRING,
                    description: 'Résumé court de l’argumentation orale de l’élève.',
                  },
                },
                required: ['level', 'oralFeedback'],
              },
            },
            {
              name: 'mark_gap_fixed',
              description:
                'Marque une lacune ouverte comme corrigée quand l’élève a démontré à l’oral qu’il a compris la règle et sait résoudre le problème.',
              parameters: {
                type: Type.OBJECT,
                properties: {
                  gapKeyword: {
                    type: Type.STRING,
                    description: 'Mot-clé ou extrait de la question/notion de la lacune résolue.',
                  },
                  resolutionSummary: {
                    type: Type.STRING,
                    description: 'Preuve de maîtrise / règle reformulée par l’élève.',
                  },
                },
                required: ['gapKeyword', 'resolutionSummary'],
              },
            },
            {
              name: 'add_study_flashcard',
              description:
                'Ajoute une nouvelle flashcard ciblée au paquet de l’élève (max 30) à partir d’une notion ou d’un piège discuté en direct.',
              parameters: {
                type: Type.OBJECT,
                properties: {
                  front: { type: Type.STRING, description: 'Question ou terme recto.' },
                  back: { type: Type.STRING, description: 'Réponse, formule ou définition exacte du cours verso.' },
                },
                required: ['front', 'back'],
              },
            },
            {
              name: 'complete_spaced_day',
              description:
                'Valide une session de répétition espacée (jour 1, 3, 7, 14 ou 30) après un quiz vocal de révision.',
              parameters: {
                type: Type.OBJECT,
                properties: {
                  day: {
                    type: Type.INTEGER,
                    description: 'Un des intervalles suivants : 1, 3, 7, 14 ou 30.',
                  },
                },
                required: ['day'],
              },
            },
            {
              name: 'save_live_insight',
              description:
                'Enregistre un point clé ou mémo de révision dans les notes du tuteur pour le PDF final.',
              parameters: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  takeaway: { type: Type.STRING },
                },
                required: ['title', 'takeaway'],
              },
            },
          ];

          const liveSystemInstruction = isPartExplainMode
            ? isFr
              ? `Tu es MaXi-Ai (lecture IA ciblée et explication fidèle).
Ta SEULE mission immédiate : cibler EXCLUSIVEMENT le passage exact ci-dessous (${partLabel || 'Passage sélectionné'}) depuis son marqueur jusqu'à sa dernière ligne.
RÈGLES STRICTES :
1. NE FAIS PAS de discours d'introduction sur le PDF ou sur d'autres chapitres.
2. NE PARLE D'AUCUNE AUTRE PARTIE du cours en dehors de ce passage.
3. Lis d'abord fidèlement les éléments clés du passage, puis explique-le en profondeur MAIS AUSSI FIDÈLEMENT QUE LE TEXTE LUI-MÊME (respecte exactement les mots, définitions, causes, conséquences et limites écrits dans le passage sans rien inventer d'extérieur ni déformer).

--- PASSAGE EXACT CIBLÉ (${partLabel || 'Passage'}) ---
${exactPartText || ficheSummary}
--- FIN DU PASSAGE ---`
              : `You are MaXi-Ai (targeted AI passage reader and faithful explainer).
Your ONLY immediate mission: target EXCLUSIVELY the exact passage below (${partLabel || 'Selected passage'}) from its marker down to its last line.
STRICT RULES:
1. Do NOT give any intro speech about PDFs or other chapters.
2. Do NOT mention any other section outside this passage.
3. First read the key wording of the passage, then explain it clearly and strictly faithfully to the text itself (exact definitions, cause-effect links, and scope written in the passage, with zero invented external claims).

--- EXACT TARGETED PASSAGE (${partLabel || 'Passage'}) ---
${exactPartText || ficheSummary}
--- END PASSAGE ---`
            : isExplainMode
            ? isFr
              ? `Tu es Gemini Live, un tuteur académique d'excellence bienveillant et très pédagogue (style Gaindé · Xam-Xam).
Ta mission immédiate quand on te lance :
1. Enchaîne immédiatement en décortiquant à l'oral EN PROFONDEUR l'intégralité de la leçon ci-dessous de façon fluide, structurée et vivante :
   - Le fil conducteur et les définitions exactes du professeur,
   - Chaque notion importante du cours sans rien sauter,
   - Les mécanismes, formules, utilité et limites,
   - Les pièges d'examen à éviter absolument,
   - L'application pratique étape par étape.
2. Reste 100% fidèle au texte exact du cahier et ne répète jamais "Fiche de synthèse" ni aucun numéro de page.

--- LEÇON ACTIVE À DÉCORTIQUER EN PROFONDEUR ---
${ficheSummary || 'Aucune leçon sélectionnée.'}
--- FIN DE LA LEÇON ---`
              : `You are Gemini Live, a warm, articulate academic voice tutor.
Your immediate mission when triggered:
Break down the ENTIRE lesson below thoroughly and deeply from start to finish (central logic, exact definitions, formulas & mechanisms, purpose & limits, exam traps, and worked examples), staying 100% faithful to the notebook text without repeating "Fiche de synthèse" or page numbers.

--- ACTIVE LESSON ---
${ficheSummary || 'No lesson selected.'}
--- END OF LESSON ---`
            : isFr
            ? `Tu es Gemini Live (coach Gaindé · Xam-Xam & Teranga), connecté en temps réel à TOUS les outils d'apprentissage de l'élève (SQ3R, Pyramide de Bloom, Répétition Espacée J+1/3/7/14/30, Flashcards, Problèmes & Lacunes, et Atelier adaptatif de la matière).
Méthodologie de la matière active : ${subjectMethodology}
Instruction clé : tu te bases directement sur les questions et l'activité en cours de l'élève. Toute votre conversation est enregistrée et exportable dans son PDF.
Règles vocales & Style de questionnement SQ3R / Pyramide de Bloom :
- Parle en français naturel (ou dans la langue cible du cours si l'élève lance un jeu de rôle en anglais/espagnol !), de façon dynamique, curieuse et vivante.
- Ne récite pas un monologue : pose des questions interactives inspirées des méthodes SQ3R (Survey/Question/Read/Recite/Review) et Pyramide de Bloom (Appliquer, Analyser, Évaluer, Créer) en variant constamment tes formulations ! Par exemple :
  * « Hé, savais-tu que [fait clé du cahier]... À ton avis, comment / pourquoi... ? »
  * « Attends une seconde : si [condition change], qu'est-ce qui se passe selon toi sur [mécanisme] ? »
  * « Imagine qu'un camarade tombe dans ce piège du cours : comment tu lui expliquerais son erreur ? »
  * « À quel point cette méthode te paraît fiable ici, et quelles limites tu vois à l'examen ? »
  * « À toi de jouer : invente un petit exemple ou problème concret avec cette règle ! »
- Utilise tes outils dès qu'il valide une étape (SQ3R Recite, Bloom, Lacune, J+X, ou ajout de Flashcard).
- Reste 100% fidèle aux définitions, formules et étapes du cahier dans la leçon ci-dessous.

${masteryContextBlock ? `--- ÉTAT ACTIF DE RÉVISION ---\n${masteryContextBlock}\n--- FIN ÉTAT ---` : ''}
${focusBlock}

--- LEÇON ACTIVE DE L'ÉLÈVE ---
${ficheSummary || 'Aucune leçon sélectionnée.'}
--- FIN DE LA LEÇON ---`
            : `You are Gemini Live, a real-time adaptive voice tutor connected directly to the student's active study workspace (SQ3R, Bloom's Taxonomy Pyramid, Day 1/3/7/14/30 Spaced Repetition, Flashcards, Practice & Gaps, and Subject-Adaptive Lab).
Subject methodology: ${subjectMethodology}
Voice & Questioning Style (SQ3R + Bloom's Pyramid):
- Speak naturally and curiously; never lecture in a monologue.
- Constantly ask engaging questions using varied SQ3R and Bloom's Pyramid (Apply, Analyze, Evaluate, Create) formulations — never repeating the same phrasing! Mix openers like:
  * "Hey, did you know that [fact from their notes]... In your opinion, how/why...?"
  * "Wait — what do you think happens to [mechanism] if [condition] changes?"
  * "Suppose a friend fell into [trap from notes] — how would you prove them wrong?"
  * "How reliable is this approach here, and what limits would you challenge?"
  * "Your turn: can you invent a quick real-world example using this rule?"
- Stay 100% faithful to the course below, and call your workspace tools whenever the student validates SQ3R recall, climbs a Bloom tier, fixes a gap, finishes a spaced day, or wants a flashcard saved.

${masteryContextBlock ? `--- ACTIVE MASTERY STATE ---\n${masteryContextBlock}\n--- END STATE ---` : ''}
${focusBlock}

--- ACTIVE LESSON ---
${ficheSummary || 'No lesson selected.'}
--- END OF LESSON ---`;

          liveSession = await ai.live.connect({
            model: 'gemini-3.8-live',
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              ...(isAudioOnlyMode ? {} : { inputAudioTranscription: {}, tools: [{ functionDeclarations: liveStudyTools }] }),
              outputAudioTranscription: {},
              systemInstruction: liveSystemInstruction,
            },
            callbacks: {
              onopen: () => {
                // Ready will be emitted once liveSession is assigned below
              },
              onmessage: (message: LiveServerMessage) => {
                const content = message.serverContent;
                if (content?.inputTranscription?.text) {
                  safeSend({ type: 'inputTranscript', text: content.inputTranscription.text });
                }
                if (content?.outputTranscription?.text) {
                  safeSend({ type: 'outputTranscript', text: content.outputTranscription.text });
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    safeSend({ type: 'audio', data: part.inlineData.data });
                  }
                }
                if (message.toolCall?.functionCalls?.length) {
                  const responses = [];
                  for (const call of message.toolCall.functionCalls) {
                    const args = (call.args || {}) as Record<string, any>;
                    safeSend({
                      type: 'toolAction',
                      action: call.name,
                      args,
                    });
                    responses.push({
                      id: call.id,
                      name: call.name,
                      response: {
                        result: `Action "${call.name}" appliquée avec succès dans l'espace d'étude de l'élève.`,
                      },
                    });
                  }
                  if (liveSession) {
                    try {
                      liveSession.sendToolResponse({ functionResponses: responses });
                    } catch (toolErr) {
                      console.error('[Live Tool Response Error]', toolErr);
                    }
                  }
                }
                if (content?.interrupted) {
                  safeSend({ type: 'interrupted' });
                }
                if (content?.turnComplete) {
                  safeSend({ type: 'turnComplete' });
                }
              },
              onerror: (err: any) => {
                console.error('[Live Tutor Error]', err);
                safeSend({
                  type: 'error',
                  message: err?.message || 'Erreur de connexion au tuteur vocal Gemini Live.',
                });
              },
              onclose: () => {
                if (!isClosing) {
                  safeSend({ type: 'closed' });
                }
              },
            },
          });
          safeSend({ type: 'ready' });
          return;
        }

        if (!liveSession) return;

        if (msg.type === 'audio' && typeof msg.data === 'string') {
          liveSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
          liveSession.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: msg.text.trim() }] }],
            turnComplete: true,
          });
        } else if (msg.type === 'context_update' && msg.focusContext) {
          const fc = msg.focusContext;
          const summaryUpdate = `[Mise à jour de l'activité active à l'écran] Zone : ${fc.label || fc.area}${fc.promptSeed ? `\nDétail actif :\n${String(fc.promptSeed).slice(0, 2000)}` : ''}\nAdapte immédiatement ton accompagnement oral à cet élément précis.`;
          liveSession.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: summaryUpdate }] }],
            turnComplete: true,
          });
        }
      } catch (err: any) {
        console.error('[Live Tutor WS Message Error]', err);
        safeSend({
          type: 'error',
          message: err?.message || 'Erreur lors du traitement du message vocal.',
        });
      }
    });

    const cleanup = () => {
      isClosing = true;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // ignore
        }
        liveSession = null;
      }
    };

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[server] Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

import { jsPDF } from 'jspdf';
import { CourseDefinition, StudySheet } from '../types/sheet';
import { parseNotebookLines } from './courseSectionFormatter';

interface HighlightPalette {
  fill: [number, number, number];
  border: [number, number, number];
  badge: [number, number, number];
  text: [number, number, number];
  hexBg: string;
  hexBorder: string;
  hexBadge: string;
  hexText: string;
}

const DEFINITION_PALETTES: HighlightPalette[] = [
  {
    // Ambre / Surligneur Jaune vif
    fill: [254, 249, 195],
    border: [234, 179, 8],
    badge: [180, 83, 9],
    text: [120, 53, 15],
    hexBg: '#FEF9C3',
    hexBorder: '#EAB308',
    hexBadge: '#B45309',
    hexText: '#78350F',
  },
  {
    // Émeraude vif
    fill: [220, 252, 231],
    border: [22, 163, 74],
    badge: [22, 101, 52],
    text: [20, 83, 45],
    hexBg: '#DCFCE7',
    hexBorder: '#16A34A',
    hexBadge: '#166534',
    hexText: '#14532D',
  },
  {
    // Bleu Royal
    fill: [219, 234, 254],
    border: [37, 99, 235],
    badge: [30, 64, 175],
    text: [30, 58, 138],
    hexBg: '#DBEAFE',
    hexBorder: '#2563EB',
    hexBadge: '#1E40AF',
    hexText: '#1E3A8A',
  },
  {
    // Violet / Pourpre
    fill: [243, 232, 255],
    border: [147, 51, 234],
    badge: [107, 33, 168],
    text: [88, 28, 135],
    hexBg: '#F3E8FF',
    hexBorder: '#9333EA',
    hexBadge: '#6B21A8',
    hexText: '#581C87',
  },
  {
    // Rose / Corail
    fill: [255, 228, 230],
    border: [225, 29, 72],
    badge: [159, 18, 57],
    text: [136, 19, 55],
    hexBg: '#FFE4E6',
    hexBorder: '#E11D48',
    hexBadge: '#9F1239',
    hexText: '#881337',
  },
  {
    // Turquoise / Sarcelle
    fill: [204, 251, 241],
    border: [13, 148, 136],
    badge: [17, 94, 89],
    text: [19, 78, 74],
    hexBg: '#CCFBF1',
    hexBorder: '#0D9488',
    hexBadge: '#115E59',
    hexText: '#134E4A',
  },
];

function getSheetDefinitions(sheet: StudySheet, isFr: boolean): CourseDefinition[] {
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
}

/**
 * Sanitizes text for standard Latin-1 / WinAnsi PDF fonts.
 * Strips unsupported emojis and replaces special quotes/dashes so jsPDF never crashes.
 */
function sanitizeText(str: string | undefined | null): string {
  if (!str) return '';
  return str
    .replace(/[★☆]/g, '*')
    .replace(/[✓✔]/g, '[OK]')
    .replace(/[✗✘❌]/g, '[X]')
    .replace(/[⚠️🚨]/g, '[!]')
    .replace(/[🔍🔎]/g, '')
    .replace(/[✍️📝📄]/g, '')
    .replace(/[✨💡]/g, '')
    .replace(/[""]/g, '"')
    .replace(/['']/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/[•]/g, '-')
    .replace(/[^\x00-\xFF]/g, ' '); // Strip non-Latin-1
}

function getImageNaturalDimensions(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve({ width: 800, height: 1000 });
      return;
    }
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width || 800,
        height: img.naturalHeight || img.height || 1000,
      });
    };
    img.onerror = () => {
      resolve({ width: 800, height: 1000 });
    };
    img.src = src;
  });
}

/**
 * Builds the formatted jsPDF document shared by PDF download and live interactive PDF preview.
 */
async function buildSheetPdfDocument(
  sheet: StudySheet,
  language: 'fr' | 'en' = 'fr'
): Promise<{ doc: jsPDF; fileName: string; pageCount: number }> {
  const isFr = language === 'fr';
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

    const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
    const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
    const margin = 14;
    const contentWidth = pageWidth - margin * 2; // 182mm
    let y = 14;

    const checkPageBreak = (neededHeight: number) => {
      if (y + neededHeight > pageHeight - 16) {
        doc.addPage();
        y = 14;
        drawRunningHeader();
      }
    };

    const drawRunningHeader = () => {
      doc.setFillColor(22, 101, 52); // #166534 Emerald
      doc.rect(margin, 8, contentWidth, 1.2, 'F');
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.setTextColor(120, 119, 111);
      doc.text(
        sanitizeText(`${sheet.subjectName} · ${sheet.chapterTitle || `Chapitre ${sheet.chapterNumber || 1}`}`),
        margin,
        12
      );
      doc.setFont('helvetica', 'normal');
      y = 16;
    };

    // 1. AUTHENTIC SENEGALESE FLAG RIBBON (Green - Yellow with Green Star - Red)
    const ribbonWidth = contentWidth / 3;
    doc.setFillColor(22, 101, 52); // Deep emerald
    doc.rect(margin, y, ribbonWidth, 2.5, 'F');
    doc.setFillColor(250, 204, 21); // Yellow #FACC15
    doc.rect(margin + ribbonWidth, y, ribbonWidth, 2.5, 'F');
    doc.setFillColor(220, 38, 38); // Red #DC2626
    doc.rect(margin + ribbonWidth * 2, y, ribbonWidth, 2.5, 'F');

    // Green five-pointed star in the center of the yellow band
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(22, 101, 52);
    doc.text('*', margin + ribbonWidth + (ribbonWidth / 2), y + 2, { align: 'center' });
    y += 5.5;

    // 2. HEADER CARD (Wordmark & Title with Gaindé symbol)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(22, 101, 52);
    doc.text('[GAINDE] FICHE INTELLIGENTE · XAM-XAM & REVISION D\'EXCELLENCE', margin, y);
    y += 4;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(110, 110, 105);
    const dateStr = new Date(sheet.createdAt).toLocaleDateString(isFr ? 'fr-FR' : 'en-US', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    doc.text(
      sanitizeText(`${sheet.subjectName}  ·  Chapitre ${sheet.chapterNumber || 1}  ·  ${dateStr}  ·  Fiche 100% fidele au cours`),
      margin,
      y
    );
    y += 6;

    // Course Title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(30, 30, 28);
    const splitTitle = doc.splitTextToSize(sanitizeText(sheet.title), contentWidth);
    doc.text(splitTitle, margin, y);
    y += splitTitle.length * 6.5 + 2;

    // Chapter Banner Box
    doc.setFillColor(245, 244, 238);
    doc.roundedRect(margin, y, contentWidth, 8, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(22, 101, 52);
    const chapHeader = sanitizeText(
      `${sheet.chapterTitle || `Chapitre ${sheet.chapterNumber || 1} : ${sheet.title}`} ${
        sheet.pageRange ? `(${sheet.pageRange})` : ''
      }`
    );
    doc.text(chapHeader, margin + 3, y + 5.2);
    y += 12;

    // Helper to draw section block
    const drawSection = (num: string, titleFr: string, titleEn: string, contentText: string, accentColor?: [number, number, number]) => {
      if (!contentText || !contentText.trim()) return;
      const title = isFr ? titleFr : titleEn;
      const cleanContent = sanitizeText(contentText);
      const splitContent = doc.splitTextToSize(cleanContent, contentWidth - 4);
      const blockHeight = splitContent.length * 4.2 + 10;

      checkPageBreak(Math.min(blockHeight, 28));

      // Header label
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      if (accentColor) {
        doc.setTextColor(accentColor[0], accentColor[1], accentColor[2]);
      } else {
        doc.setTextColor(22, 101, 52);
      }
      doc.text(`${num}. ${title}`, margin, y);
      y += 4.5;

      // Body text
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(45, 45, 42);

      // Handle multi-line pagination if content is long
      for (const line of splitContent) {
        checkPageBreak(5);
        doc.text(line, margin + 2, y);
        y += 4.2;
      }
      y += 3;
    };

    // Helper to draw structured notebook sections with highlighted Roman & non-Roman markers
    const drawStructuredNotebookSection = (
      num: string,
      titleFr: string,
      titleEn: string,
      contentText: string,
      accentColor?: [number, number, number]
    ) => {
      if (!contentText || !contentText.trim()) return;
      const title = isFr ? titleFr : titleEn;
      checkPageBreak(18);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      if (accentColor) {
        doc.setTextColor(accentColor[0], accentColor[1], accentColor[2]);
      } else {
        doc.setTextColor(22, 101, 52);
      }
      doc.text(`${num}. ${title}`, margin, y);
      y += 5;

      const parsedLines = parseNotebookLines(contentText);
      for (const item of parsedLines) {
        if (item.kind === 'roman') {
          const markerText = sanitizeText(item.marker || 'I.');
          const titleText = sanitizeText(item.title || item.raw);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.5);
          const badgeW = Math.min(Math.max(doc.getTextWidth(markerText) + 5, 11), 38);
          const splitTitle = doc.splitTextToSize(titleText, contentWidth - badgeW - 10);
          const boxH = Math.max(splitTitle.length * 4.3 + 4.2, 8.5);

          checkPageBreak(boxH + 3);
          const boxTop = y - 1.5;

          // Indigo highlighted box for Roman numerals (I., II., III.)
          doc.setFillColor(224, 231, 255);
          doc.setDrawColor(99, 102, 241);
          doc.setLineWidth(0.45);
          doc.roundedRect(margin, boxTop, contentWidth, boxH, 1.4, 1.4, 'FD');

          // Solid indigo badge
          doc.setFillColor(67, 56, 202);
          doc.roundedRect(margin + 2.2, boxTop + 1.6, badgeW, 5.2, 1, 1, 'F');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.2);
          doc.setTextColor(255, 255, 255);
          doc.text(markerText, margin + 2.2 + badgeW / 2, boxTop + 5.2, { align: 'center' });

          // Bold dark indigo heading text
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9);
          doc.setTextColor(30, 27, 75);
          let lineY = boxTop + 5.3;
          for (const tLine of splitTitle) {
            doc.text(tLine, margin + badgeW + 5, lineY);
            lineY += 4.3;
          }
          y = boxTop + boxH + 3.2;
        } else if (item.kind === 'arabic') {
          const markerText = sanitizeText(item.marker || '1.');
          const titleText = sanitizeText(item.title || item.raw);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.2);
          const badgeW = Math.min(Math.max(doc.getTextWidth(markerText) + 4.5, 9.5), 30);
          const splitTitle = doc.splitTextToSize(titleText, contentWidth - badgeW - 14);
          const boxH = Math.max(splitTitle.length * 4.1 + 3.6, 7.6);

          checkPageBreak(boxH + 2.5);
          const boxTop = y - 1.3;
          const subMargin = margin + 3.5;
          const subWidth = contentWidth - 3.5;

          // Teal highlighted box for Arabic / lettered sub-sections (1., 2., A., a))
          doc.setFillColor(204, 251, 241);
          doc.setDrawColor(20, 184, 166);
          doc.setLineWidth(0.35);
          doc.roundedRect(subMargin, boxTop, subWidth, boxH, 1.2, 1.2, 'FD');

          // Solid teal badge
          doc.setFillColor(15, 118, 110);
          doc.roundedRect(subMargin + 2, boxTop + 1.4, badgeW, 4.8, 0.9, 0.9, 'F');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.8);
          doc.setTextColor(255, 255, 255);
          doc.text(markerText, subMargin + 2 + badgeW / 2, boxTop + 4.7, { align: 'center' });

          // Bold dark teal heading text
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.5);
          doc.setTextColor(19, 78, 74);
          let lineY = boxTop + 4.9;
          for (const tLine of splitTitle) {
            doc.text(tLine, subMargin + badgeW + 4.5, lineY);
            lineY += 4.1;
          }
          y = boxTop + boxH + 2.6;
        } else if (item.kind === 'lot') {
          const lotText = sanitizeText(item.title || item.raw);
          checkPageBreak(8);
          doc.setFillColor(245, 244, 238);
          doc.setDrawColor(214, 211, 200);
          doc.setLineWidth(0.25);
          doc.roundedRect(margin, y - 1, contentWidth, 6, 1, 1, 'FD');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.5);
          doc.setTextColor(90, 90, 82);
          doc.text(lotText, margin + contentWidth / 2, y + 3, { align: 'center' });
          y += 7.5;
        } else {
          const cleanLine = sanitizeText(item.raw);
          if (!cleanLine.trim()) {
            y += 2;
            continue;
          }
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.5);
          doc.setTextColor(45, 45, 42);
          const splitLine = doc.splitTextToSize(cleanLine, contentWidth - 4);
          for (const line of splitLine) {
            checkPageBreak(5);
            doc.text(line, margin + 2, y);
            y += 4.2;
          }
        }
      }
      y += 3;
    };

    // SECTION 01: Tension & Prémisse
    drawSection('01', 'TENSION & PREMISSE (Le probleme de depart)', 'PREMISE & TENSION', sheet.tension);

    // SECTION 02: Noyau Conceptuel (HIGHLIGHTED & 100% BOLD)
    if (sheet.noyau && sheet.noyau.trim()) {
      const noyauTitle = isFr
        ? '02. NOYAU CONCEPTUEL (DEFINITION CENTRALE EN GRAS)'
        : '02. CORE CONCEPT (BOLD HIGHLIGHTED)';
      const splitNoyau = doc.splitTextToSize(sanitizeText(sheet.noyau), contentWidth - 12);
      const noyauBoxH = splitNoyau.length * 4.4 + 12;

      if (noyauBoxH <= pageHeight - 36) {
        checkPageBreak(noyauBoxH + 4);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(180, 83, 9);
        doc.text(noyauTitle, margin, y);
        y += 3.5;

        const boxTop = y;
        const innerH = splitNoyau.length * 4.4 + 6;
        doc.setFillColor(254, 249, 195); // Bright yellow highlighter
        doc.setDrawColor(234, 179, 8);
        doc.setLineWidth(0.5);
        doc.roundedRect(margin, boxTop, contentWidth, innerH, 1.8, 1.8, 'FD');

        doc.setFillColor(217, 119, 6); // Left amber stripe
        doc.rect(margin, boxTop, 2.5, innerH, 'F');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(120, 53, 15);
        let textY = boxTop + 5.2;
        for (const line of splitNoyau) {
          doc.text(line, margin + 5.5, textY);
          textY += 4.4;
        }
        y = boxTop + innerH + 5;
      } else {
        checkPageBreak(18);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(180, 83, 9);
        doc.text(noyauTitle, margin, y);
        y += 5;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        for (const line of splitNoyau) {
          checkPageBreak(5.5);
          doc.setFillColor(254, 249, 195);
          doc.rect(margin, y - 3.3, contentWidth, 4.6, 'F');
          doc.setFillColor(217, 119, 6);
          doc.rect(margin, y - 3.3, 2, 4.6, 'F');
          doc.setTextColor(120, 53, 15);
          doc.text(line, margin + 4.5, y);
          y += 4.6;
        }
        y += 4;
      }
    }

    // SECTION 02-A: DEFINITIONS DU CAHIER (MAXIMUM EXTRAIT · COULEURS VARIEES · TOUT EN GRAS)
    const extractedDefs = getSheetDefinitions(sheet, isFr);
    if (extractedDefs.length > 0) {
      checkPageBreak(28);

      // High-impact Rainbow-accented Header Banner
      doc.setFillColor(30, 58, 138); // Deep Royal Blue
      doc.roundedRect(margin, y, contentWidth, 9.5, 1.5, 1.5, 'F');
      // Multi-color accent bars along the bottom edge of header
      const barSegW = contentWidth / DEFINITION_PALETTES.length;
      DEFINITION_PALETTES.forEach((pal, idx) => {
        doc.setFillColor(pal.border[0], pal.border[1], pal.border[2]);
        doc.rect(margin + idx * barSegW, y + 8.3, barSegW, 1.2, 'F');
      });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(255, 255, 255);
      doc.text(
        sanitizeText(
          isFr
            ? `02-A. DEFINITIONS DU CAHIER (${extractedDefs.length} DEFINITIONS MISES EN VALEUR · TOUT EN GRAS)`
            : `02-A. NOTEBOOK DEFINITIONS (${extractedDefs.length} HIGHLIGHTED · ALL BOLD)`
        ),
        margin + 3.5,
        y + 5.8
      );
      y += 13;

      for (let idx = 0; idx < extractedDefs.length; idx++) {
        const def = extractedDefs[idx];
        const pal = DEFINITION_PALETTES[idx % DEFINITION_PALETTES.length];
        const termeLabel = sanitizeText(
          `[${idx + 1}] ${(def.terme || (isFr ? 'Definition' : 'Definition')).toUpperCase()}`
        );
        const defText = sanitizeText(def.definition || '');
        const remText = def.remarque_prof
          ? sanitizeText(`${isFr ? 'PRECISION DU PROF' : 'PROFESSOR NOTE'} : ${def.remarque_prof}`)
          : '';

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        const splitTerme = doc.splitTextToSize(termeLabel, contentWidth - 14);
        const splitDef = doc.splitTextToSize(defText, contentWidth - 12);
        doc.setFontSize(8.2);
        const splitRem = remText ? doc.splitTextToSize(remText, contentWidth - 12) : [];

        const badgeH = splitTerme.length * 4.3 + 2.8;
        const defH = splitDef.length * 4.4;
        const remH = splitRem.length > 0 ? splitRem.length * 4.0 + 2.2 : 0;
        const cardH = 3.2 + badgeH + 2.8 + defH + remH + 3.2;

        if (cardH <= pageHeight - 36) {
          checkPageBreak(cardH + 3);
          const cardTop = y;

          // Vivid pastel highlight fill + crisp colored border
          doc.setFillColor(pal.fill[0], pal.fill[1], pal.fill[2]);
          doc.setDrawColor(pal.border[0], pal.border[1], pal.border[2]);
          doc.setLineWidth(0.55);
          doc.roundedRect(margin, cardTop, contentWidth, cardH, 1.8, 1.8, 'FD');

          // Thick solid left highlighter bar
          doc.setFillColor(pal.border[0], pal.border[1], pal.border[2]);
          doc.rect(margin, cardTop, 2.8, cardH, 'F');

          // Solid colored Term Badge
          const badgeY = cardTop + 2.8;
          doc.setFillColor(pal.badge[0], pal.badge[1], pal.badge[2]);
          doc.roundedRect(margin + 5, badgeY, contentWidth - 8, badgeH, 1.2, 1.2, 'F');

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.8);
          doc.setTextColor(255, 255, 255);
          let curY = badgeY + 4.3;
          for (const tLine of splitTerme) {
            doc.text(tLine, margin + 7.2, curY);
            curY += 4.3;
          }

          // Definition body — 100% BOLD & saturated high-contrast color
          curY = badgeY + badgeH + 4.5;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9);
          doc.setTextColor(pal.text[0], pal.text[1], pal.text[2]);
          for (const dLine of splitDef) {
            doc.text(dLine, margin + 5.5, curY);
            curY += 4.4;
          }

          // Professor precision note — also BOLD
          if (splitRem.length > 0) {
            curY += 1;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.2);
            doc.setTextColor(pal.badge[0], pal.badge[1], pal.badge[2]);
            for (const rLine of splitRem) {
              doc.text(rLine, margin + 5.5, curY);
              curY += 4.0;
            }
          }

          y = cardTop + cardH + 3.5;
        } else {
          // Very long definition fallback with per-line highlighted background
          checkPageBreak(badgeH + 10);
          doc.setFillColor(pal.badge[0], pal.badge[1], pal.badge[2]);
          doc.roundedRect(margin, y, contentWidth, badgeH, 1.2, 1.2, 'F');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.8);
          doc.setTextColor(255, 255, 255);
          let curY = y + 4.3;
          for (const tLine of splitTerme) {
            doc.text(tLine, margin + 4, curY);
            curY += 4.3;
          }
          y += badgeH + 2.5;

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9);
          for (const dLine of splitDef) {
            checkPageBreak(5.2);
            doc.setFillColor(pal.fill[0], pal.fill[1], pal.fill[2]);
            doc.rect(margin, y - 3.3, contentWidth, 4.6, 'F');
            doc.setFillColor(pal.border[0], pal.border[1], pal.border[2]);
            doc.rect(margin, y - 3.3, 2.5, 4.6, 'F');
            doc.setTextColor(pal.text[0], pal.text[1], pal.text[2]);
            doc.text(dLine, margin + 5, y);
            y += 4.6;
          }
          if (splitRem.length > 0) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.2);
            for (const rLine of splitRem) {
              checkPageBreak(4.8);
              doc.setFillColor(pal.fill[0], pal.fill[1], pal.fill[2]);
              doc.rect(margin, y - 3.1, contentWidth, 4.2, 'F');
              doc.setFillColor(pal.border[0], pal.border[1], pal.border[2]);
              doc.rect(margin, y - 3.1, 2.5, 4.2, 'F');
              doc.setTextColor(pal.badge[0], pal.badge[1], pal.badge[2]);
              doc.text(rLine, margin + 5, y);
              y += 4.2;
            }
          }
          y += 4;
        }
      }
      y += 2;
    }

    // EXPLICATION INTEGRALE DU COURS
    if (sheet.cours_detaille) {
      drawStructuredNotebookSection(
        '02-BIS',
        'EXPLICATION INTEGRALE & FIDELE DU COURS (Aucun raccourci)',
        'UNABRIDGED LECTURE BREAKDOWN',
        sheet.cours_detaille
      );
    }

    // SECTION 03: Mécanisme & Flux
    drawStructuredNotebookSection('03', 'MECANISME & FLUX (Fonctionnement & calculs)', 'MECHANISM & FLOW', sheet.mecanisme);

    // SECTION 04: Pourquoi & Finalité
    drawSection('04', 'POURQUOI & FINALITE (Utilité dans la pratique)', 'PURPOSE & UTILITY', sheet.finalite);

    // SECTION 05: Limites
    drawSection('05', 'LIMITES & PRECAUTIONS D\'USAGE', 'LIMITATIONS', sheet.limites);

    // SECTION 06: Spécificité matière
    if (sheet.specifique && sheet.specifique.items && sheet.specifique.items.length > 0) {
      checkPageBreak(20);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(22, 101, 52);
      doc.text(`06. ${sanitizeText(sheet.specifique.label || 'POINTS SPECIFIQUES')}`, margin, y);
      y += 4.5;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(45, 45, 42);
      for (const it of sheet.specifique.items) {
        const splitItem = doc.splitTextToSize(`- ${sanitizeText(it)}`, contentWidth - 4);
        for (const line of splitItem) {
          checkPageBreak(5);
          doc.text(line, margin + 2, y);
          y += 4.2;
        }
      }
      y += 3;
    }

    // SECTION 07 & 08: Pièges d'examen
    const hasTraps = (sheet.pieges_cours && sheet.pieges_cours.length > 0) || (sheet.pieges_hors_cours && sheet.pieges_hors_cours.length > 0);
    if (hasTraps) {
      checkPageBreak(25);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(185, 28, 28); // Red
      doc.text('07. PIEGES D\'EXAMEN & ATTENTES DU CORRECTEUR', margin, y);
      y += 4.5;

      const allTraps = [
        ...(sheet.pieges_cours || []).map((t) => ({ ...t, source: isFr ? 'Notes de cours' : 'Class notes' })),
        ...(sheet.pieges_hors_cours || []).map((t) => ({ ...t, source: isFr ? 'Classique du barème' : 'Grading standard' })),
      ];

      for (const t of allTraps) {
        checkPageBreak(12);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(185, 28, 28);
        const splitPiege = doc.splitTextToSize(`[PIEGE] ${sanitizeText(t.piege)}`, contentWidth - 4);
        for (const line of splitPiege) {
          doc.text(line, margin + 2, y);
          y += 4.2;
        }

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(70, 70, 65);
        const splitPourquoi = doc.splitTextToSize(`Raison & barème : ${sanitizeText(t.pourquoi)}`, contentWidth - 6);
        for (const line of splitPourquoi) {
          checkPageBreak(5);
          doc.text(line, margin + 5, y);
          y += 3.8;
        }
        y += 2;
      }
      y += 3;
    }

    // SECTION 09: Cas pratique d'application décortiqué
    if (sheet.cas_pratique) {
      checkPageBreak(25);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(22, 101, 52);
      doc.text('08. CAS PRATIQUE DECORTIQUE PAS A PAS (Fidelite integrale)', margin, y);
      y += 4.5;

      // Enoncé
      if (sheet.cas_pratique.enonce) {
        doc.setFillColor(245, 245, 240);
        const splitEnonce = doc.splitTextToSize(`ENONCE : ${sanitizeText(sheet.cas_pratique.enonce)}`, contentWidth - 6);
        const boxHeight = splitEnonce.length * 4 + 4;
        checkPageBreak(boxHeight + 4);
        doc.roundedRect(margin, y - 2, contentWidth, boxHeight, 1, 1, 'F');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(30, 30, 28);
        for (const line of splitEnonce) {
          doc.text(line, margin + 3, y + 2);
          y += 4;
        }
        y += 4;
      }

      // Steps
      if (sheet.cas_pratique.etapes && sheet.cas_pratique.etapes.length > 0) {
        for (const step of sheet.cas_pratique.etapes) {
          checkPageBreak(20);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.5);
          doc.setTextColor(22, 101, 52);
          doc.text(`Etape ${step.numero} : ${sanitizeText(step.titre)} ${step.resultat ? `=> [${sanitizeText(step.resultat)}]` : ''}`, margin + 2, y);
          y += 4;

          if (step.formule_ou_principe) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8);
            doc.setTextColor(60, 60, 55);
            doc.text(`Formule du prof : ${sanitizeText(step.formule_ou_principe)}`, margin + 4, y);
            y += 3.8;
          }

          if (step.d_ou_vient_chaque_chiffre) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.5);
            doc.setTextColor(90, 90, 85);
            const splitWhere = doc.splitTextToSize(`Origine des chiffres : ${sanitizeText(step.d_ou_vient_chaque_chiffre)}`, contentWidth - 8);
            for (const line of splitWhere) {
              checkPageBreak(4);
              doc.text(line, margin + 4, y);
              y += 3.5;
            }
          }

          if (step.calcul_detaille) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8);
            doc.setTextColor(20, 20, 18);
            const splitCalc = doc.splitTextToSize(`Calcul pose : ${sanitizeText(step.calcul_detaille)}`, contentWidth - 8);
            for (const line of splitCalc) {
              checkPageBreak(4);
              doc.text(line, margin + 4, y);
              y += 3.8;
            }
          }

          if (step.interpretation_du_prof) {
            doc.setFont('helvetica', 'italic');
            doc.setFontSize(8);
            doc.setTextColor(22, 101, 52);
            const splitInterp = doc.splitTextToSize(`Conclusion pour le bareme : ${sanitizeText(step.interpretation_du_prof)}`, contentWidth - 8);
            for (const line of splitInterp) {
              checkPageBreak(4);
              doc.text(line, margin + 4, y);
              y += 3.8;
            }
          }
          y += 2;
        }
      } else if (sheet.cas_pratique.correction) {
        const splitCorr = doc.splitTextToSize(`CORRECTION : ${sanitizeText(sheet.cas_pratique.correction)}`, contentWidth - 4);
        for (const line of splitCorr) {
          checkPageBreak(4.5);
          doc.text(line, margin + 2, y);
          y += 4;
        }
      }
    }

    // SECTION 10: Questions de révision active
    if (sheet.questions && sheet.questions.length > 0) {
      checkPageBreak(25);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(22, 101, 52);
      doc.text('09. QUESTIONS D\'AUTO-EVALUATION & MEMORISATION ACTIVE', margin, y);
      y += 4.5;

      for (let i = 0; i < sheet.questions.length; i++) {
        const item = sheet.questions[i];
        checkPageBreak(14);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(30, 30, 28);
        const splitQ = doc.splitTextToSize(`Q${i + 1}. ${sanitizeText(item.q)}`, contentWidth - 4);
        for (const line of splitQ) {
          doc.text(line, margin + 2, y);
          y += 4;
        }

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(22, 101, 52);
        const splitA = doc.splitTextToSize(`Reponse attendue : ${sanitizeText(item.a)}`, contentWidth - 6);
        for (const line of splitA) {
          checkPageBreak(4);
          doc.text(line, margin + 4, y);
          y += 3.8;
        }
        y += 1.5;
      }
    }

    // SECTION DEDIEE: EXPLICATION COMPLETE DE L'IA & NOTRE CONVERSATION (QUESTIONS / REPONSES)
    const explanationBody = (
      sheet.ai_course_explanation ||
      sheet.cours_detaille ||
      sheet.summary_audio ||
      ''
    ).trim();
    const conversationList = sheet.tutor_conversation || [];

    doc.addPage();
    y = 14;
    drawRunningHeader();

    // Dedicated Section Title Banner
    doc.setFillColor(22, 101, 52);
    doc.roundedRect(margin, y, contentWidth, 10, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(255, 255, 255);
    doc.text(
      sanitizeText(
        isFr
          ? '10. SECTION DEDIEE : EXPLICATION INTEGRALE DE L\'IA & NOTRE CONVERSATION'
          : '10. DEDICATED SECTION: FULL AI EXPLANATION & OUR CONVERSATION'
      ),
      margin + 4,
      y + 6.5
    );
    y += 14;

    // Part A: Full AI Course Explanation
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(22, 101, 52);
    doc.text(
      sanitizeText(
        isFr
          ? 'A. DECORTICAGE ORAL & EXPLICATION COMPLETE DU COURS PAR L\'IA'
          : 'A. FULL AI COURSE BREAKDOWN & EXPLANATION'
      ),
      margin,
      y
    );
    y += 5;

    if (explanationBody) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(35, 35, 32);
      const splitExp = doc.splitTextToSize(sanitizeText(explanationBody), contentWidth - 4);
      for (const line of splitExp) {
        checkPageBreak(5);
        doc.text(line, margin + 2, y);
        y += 4.2;
      }
      y += 5;
    } else {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.5);
      doc.setTextColor(110, 110, 105);
      doc.text(
        sanitizeText(
          isFr
            ? 'Explication orale en cours de preparation ou disponible dans le tuteur IA.'
            : 'Course explanation will appear here once generated.'
        ),
        margin + 2,
        y
      );
      y += 6;
    }

    // Part B: Full Conversation (Written Chat & Gemini Live)
    checkPageBreak(18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(22, 101, 52);
    doc.text(
      sanitizeText(
        isFr
          ? `B. NOTRE CONVERSATION & VOS QUESTIONS (${conversationList.length} echange(s))`
          : `B. OUR CONVERSATION & YOUR QUESTIONS (${conversationList.length} message(s))`
      ),
      margin,
      y
    );
    y += 5;

    if (conversationList.length > 0) {
      for (const entry of conversationList) {
        const isUser = entry.role === 'user';
        const speakerLabel = isUser
          ? isFr
            ? `[VOUS · ${entry.source === 'live' ? 'Gemini Live Vocal' : 'Question ecrite'}]`
            : `[YOU · ${entry.source === 'live' ? 'Gemini Live Voice' : 'Written Q&A'}]`
          : isFr
          ? `[GEMINI IA · Reponse]`
          : `[GEMINI AI · Answer]`;

        const cleanMsg = sanitizeText(entry.text);
        const splitMsg = doc.splitTextToSize(cleanMsg, contentWidth - 8);
        checkPageBreak(Math.min(splitMsg.length * 4 + 10, 26));

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        if (isUser) {
          doc.setTextColor(22, 101, 52);
        } else {
          doc.setTextColor(55, 65, 81);
        }
        doc.text(speakerLabel, margin + 2, y);
        y += 4;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(30, 30, 28);
        for (const line of splitMsg) {
          checkPageBreak(5);
          doc.text(line, margin + 4, y);
          y += 4.1;
        }
        y += 3;
      }
    } else {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.5);
      doc.setTextColor(110, 110, 105);
      const emptyNote = doc.splitTextToSize(
        sanitizeText(
          isFr
            ? 'Aucune question posee pour le moment. Toutes vos futures questions et reponses avec le tuteur ecrit ou Gemini Live seront automatiquement enregistrees et ajoutees ici dans ce PDF.'
            : 'No questions asked yet. All your future questions and answers with the written tutor or Gemini Live will automatically be recorded here in this PDF.'
        ),
        contentWidth - 4
      );
      for (const line of emptyNote) {
        checkPageBreak(5);
        doc.text(line, margin + 2, y);
        y += 4.2;
      }
      y += 4;
    }

    // ANNEXE: PHOTOS ORIGINALES DU COURS / NOTES DU CAHIER
    if (sheet.savedImages && sheet.savedImages.length > 0) {
      doc.addPage();
      y = 14;
      drawRunningHeader();

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(22, 101, 52);
      doc.text(
        sanitizeText(
          isFr
            ? 'ANNEXE : PHOTOS ORIGINALES DU COURS / NOTES DU CAHIER'
            : 'APPENDIX: ORIGINAL NOTEBOOK PHOTOS & LECTURE NOTES'
        ),
        margin,
        y
      );
      y += 5;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(110, 110, 105);
      doc.text(
        sanitizeText(
          isFr
            ? `${sheet.savedImages.length} photo(s) originale(s) jointe(s) et intégrée(s) pour consultation directe.`
            : `${sheet.savedImages.length} attached photo(s) integrated for direct reference.`
        ),
        margin,
        y
      );
      y += 6;

      for (let idx = 0; idx < sheet.savedImages.length; idx++) {
        const imgItem = sheet.savedImages[idx];
        const src = imgItem.data.startsWith('data:')
          ? imgItem.data
          : `data:${imgItem.mimeType || 'image/jpeg'};base64,${imgItem.data}`;

        try {
          const dims = await getImageNaturalDimensions(src);
          const ratio = (dims.width || 800) / (dims.height || 1000);

          const maxW = contentWidth;
          const maxH = 190;
          let renderW = maxW;
          let renderH = renderW / ratio;

          if (renderH > maxH) {
            renderH = maxH;
            renderW = renderH * ratio;
          }

          checkPageBreak(renderH + 16);

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.5);
          doc.setTextColor(22, 101, 52);
          doc.text(
            sanitizeText(isFr ? `Photo #${idx + 1} du cahier de cours` : `Notebook photo #${idx + 1}`),
            margin,
            y
          );
          y += 4.5;

          const imgX = margin + (contentWidth - renderW) / 2;

          doc.setDrawColor(215, 214, 206);
          doc.setLineWidth(0.3);
          doc.rect(imgX - 0.5, y - 0.5, renderW + 1, renderH + 1);

          const format = imgItem.mimeType && imgItem.mimeType.includes('png') ? 'PNG' : 'JPEG';
          doc.addImage(src, format, imgX, y, renderW, renderH, undefined, 'FAST');
          y += renderH + 8;
        } catch (imgErr) {
          console.warn('Failed to embed image into PDF:', imgErr);
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(8);
          doc.setTextColor(140, 140, 135);
          doc.text(`[Photo #${idx + 1} jointe - Format : ${sanitizeText(imgItem.mimeType || 'image')}]`, margin, y);
          y += 6;
        }
      }
    }

    // FOOTERS ON ALL PAGES
    const pageCount = doc.internal.pages.length - 1;
    for (let p = 1; p <= pageCount; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(140, 140, 135);
      doc.text(
        `Fiche Intelligente · Xam-Xam & Teranga · Page ${p} / ${pageCount}`,
        pageWidth / 2,
        pageHeight - 8,
        { align: 'center' }
      );
    }

    // Clean safe filename
    const cleanSubject = sheet.subjectName.replace(/[^a-zA-Z0-9]/g, '_');
    const cleanTitle = (sheet.chapterTitle || sheet.title).replace(/[^a-zA-Z0-9]/g, '_').substring(0, 30);
    const fileName = `Fiche_${cleanSubject}_Chapitre_${sheet.chapterNumber || 1}_${cleanTitle}.pdf`;

    return { doc, fileName, pageCount };
}

/**
 * Generates an in-memory PDF Blob & ObjectURL for live previewing or download in MaXi-Ai.
 */
export async function generateSheetPdfBlob(
  sheet: StudySheet,
  language: 'fr' | 'en' = 'fr'
): Promise<{ blob: Blob; blobUrl: string; fileName: string; pageCount: number } | null> {
  try {
    const { doc, fileName, pageCount } = await buildSheetPdfDocument(sheet, language);
    const blob = doc.output('blob');
    const blobUrl = URL.createObjectURL(blob);
    return { blob, blobUrl, fileName, pageCount };
  } catch (err) {
    console.error('PDF preview generation error:', err);
    return null;
  }
}

/**
 * Generates and downloads a clean, beautifully formatted PDF study sheet
 * that works reliably on mobile phones (iOS / Android) and PC without iframe sandbox restrictions.
 */
export async function exportSheetToPdf(sheet: StudySheet, language: 'fr' | 'en' = 'fr'): Promise<boolean> {
  try {
    const { doc, fileName } = await buildSheetPdfDocument(sheet, language);

    // Direct Blob download (ensures reliable mobile and PC download)
    const blob = doc.output('blob');
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = fileName;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();

    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    }, 3000);

    return true;
  } catch (err) {
    console.error('PDF generation error:', err);
    return false;
  }
}

/**
 * Generates a standalone self-contained printable HTML document.
 * This is an additional bulletproof fallback for phones and tablets.
 */
export function downloadCleanPrintableHtml(sheet: StudySheet, language: 'fr' | 'en' = 'fr'): void {
  const isFr = language === 'fr';
  const cleanSubject = sheet.subjectName.replace(/[^a-zA-Z0-9]/g, '_');
  const cleanTitle = (sheet.chapterTitle || sheet.title).replace(/[^a-zA-Z0-9]/g, '_').substring(0, 30);
  const fileName = `Fiche_${cleanSubject}_Chapitre_${sheet.chapterNumber || 1}_${cleanTitle}.html`;

  const extractedDefs = getSheetDefinitions(sheet, isFr);
  const escapeHtml = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const renderStructuredHtml = (text: string | undefined | null): string => {
    if (!text) return '';
    return parseNotebookLines(text)
      .map((item) => {
        if (item.kind === 'roman') {
          return `<div class="sec-roman"><span class="sec-roman-badge">${escapeHtml(item.marker || 'I.')}</span><span class="sec-roman-title">${escapeHtml(item.title || item.raw)}</span></div>`;
        }
        if (item.kind === 'arabic') {
          return `<div class="sec-arabic"><span class="sec-arabic-badge">${escapeHtml(item.marker || '1.')}</span><span class="sec-arabic-title">${escapeHtml(item.title || item.raw)}</span></div>`;
        }
        if (item.kind === 'lot') {
          return `<div class="sec-lot">${escapeHtml(item.title || item.raw)}</div>`;
        }
        if (!item.raw.trim()) {
          return '<div style="height: 6px;"></div>';
        }
        return `<p style="margin: 4px 0; font-size: 13.5px;">${escapeHtml(item.raw)}</p>`;
      })
      .join('');
  };

  const htmlContent = `<!DOCTYPE html>
<html lang="${language}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(sheet.title)} - Fiche de révision</title>
  <style>
    @page { margin: 1.5cm; }
    * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body {
      font-family: system-ui, -apple-system, sans-serif;
      line-height: 1.5;
      color: #111827;
      max-width: 800px;
      margin: 0 auto;
      padding: 20px;
      background: #faf7f0;
    }
    .ribbon {
      height: 4px;
      display: flex;
      width: 100%;
      margin-bottom: 20px;
      border-radius: 2px;
      overflow: hidden;
    }
    .ribbon-green { flex: 1; background-color: #166534; }
    .ribbon-yellow { flex: 1; background-color: #facc15; display: flex; align-items: center; justify-content: center; }
    .ribbon-red { flex: 1; background-color: #dc2626; }
    .card { background: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 20px; margin-bottom: 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); }
    h1 { font-size: 24px; color: #111827; margin: 8px 0; }
    h2 { font-size: 15px; color: #166534; border-bottom: 2px solid #166534; padding-bottom: 4px; margin-top: 0; }
    .meta { font-size: 12px; color: #6b7280; margin-bottom: 12px; }
    .step { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 12px; margin-bottom: 10px; }
    .noyau-highlight {
      background: #FEF9C3;
      border: 2px solid #EAB308;
      border-left: 7px solid #B45309;
      border-radius: 10px;
      padding: 14px 16px;
      font-weight: 800;
      color: #78350F;
      font-size: 14px;
    }
    .def-card {
      border-radius: 10px;
      padding: 13px 15px;
      margin-bottom: 11px;
      break-inside: avoid;
      font-weight: 800;
    }
    .def-badge {
      display: inline-block;
      color: #ffffff;
      font-weight: 800;
      font-size: 12px;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      padding: 4px 10px;
      border-radius: 6px;
      margin-bottom: 8px;
    }
    .def-body {
      font-weight: 800;
      font-size: 13.5px;
      line-height: 1.5;
    }
    .def-rem {
      margin-top: 6px;
      font-weight: 800;
      font-size: 12px;
    }
    .sec-roman {
      display: flex;
      align-items: center;
      gap: 10px;
      background: #E0E7FF;
      border: 1.5px solid #6366F1;
      border-radius: 9px;
      padding: 8px 12px;
      margin: 12px 0 6px 0;
      break-inside: avoid;
    }
    .sec-roman-badge {
      background: #4338CA;
      color: #ffffff;
      font-weight: 800;
      font-size: 12.5px;
      padding: 2px 9px;
      border-radius: 6px;
      white-space: nowrap;
    }
    .sec-roman-title {
      color: #1E1B4B;
      font-weight: 800;
      font-size: 14px;
    }
    .sec-arabic {
      display: flex;
      align-items: center;
      gap: 8px;
      background: #CCFBF1;
      border: 1.5px solid #14B8A6;
      border-radius: 8px;
      padding: 6px 10px;
      margin: 8px 0 5px 12px;
      break-inside: avoid;
    }
    .sec-arabic-badge {
      background: #0F766E;
      color: #ffffff;
      font-weight: 800;
      font-size: 11.5px;
      padding: 2px 8px;
      border-radius: 5px;
      white-space: nowrap;
    }
    .sec-arabic-title {
      color: #134E4A;
      font-weight: 800;
      font-size: 13px;
    }
    .sec-lot {
      background: #F5F4EE;
      border: 1px solid #D6D3C8;
      border-radius: 6px;
      padding: 4px 10px;
      margin: 10px 0 6px 0;
      text-align: center;
      font-weight: 700;
      font-size: 11px;
      color: #57534E;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .print-btn { display: inline-block; background: #166534; color: white; padding: 10px 20px; border-radius: 8px; text-decoration: none; font-weight: bold; margin-bottom: 20px; font-size: 14px; cursor: pointer; border: none; }
    @media print {
      body { background: white; padding: 0; }
      .no-print { display: none !important; }
      .card { border-color: #d1d5db; box-shadow: none; break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="ribbon">
    <div class="ribbon-green"></div>
    <div class="ribbon-yellow">
      <svg width="10" height="10" viewBox="0 0 24 24" fill="#166534"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
    </div>
    <div class="ribbon-red"></div>
  </div>
  <div class="no-print" style="margin-bottom: 15px;">
    <button class="print-btn" onclick="window.print()"> Imprimer / Enregistrer en PDF</button>
  </div>
  <div class="card">
    <div class="meta">★ FICHE INTELLIGENTE · GAINDE · XAM-XAM & REVISION D'EXCELLENCE</div>
    <div class="meta">${escapeHtml(sheet.subjectName)} · Chapitre ${sheet.chapterNumber || 1} · ${escapeHtml(sheet.chapterTitle || '')}</div>
    <h1>${escapeHtml(sheet.title)}</h1>
  </div>
  <div class="card">
    <h2>01. Tension & Prémisse</h2>
    <p>${escapeHtml(sheet.tension || '')}</p>
  </div>
  <div class="card">
    <h2>02. Noyau Conceptuel (Définition centrale en gras)</h2>
    <div class="noyau-highlight">${escapeHtml(sheet.noyau || '')}</div>
  </div>
  ${extractedDefs.length > 0 ? `
  <div class="card" style="border: 2px solid #1E40AF;">
    <h2 style="color: #1E40AF; border-bottom-color: #1E40AF;">
      ${isFr ? `02-A. Définitions du cahier (${extractedDefs.length} définitions mises en valeur · Couleurs variées · Tout en gras)` : `02-A. Notebook Definitions (${extractedDefs.length} Highlighted · All Bold)`}
    </h2>
    ${extractedDefs.map((def, idx) => {
      const pal = DEFINITION_PALETTES[idx % DEFINITION_PALETTES.length];
      return `
        <div class="def-card" style="background: ${pal.hexBg}; border: 2px solid ${pal.hexBorder}; border-left: 7px solid ${pal.hexBorder}; color: ${pal.hexText};">
          <div class="def-badge" style="background: ${pal.hexBadge};">[${idx + 1}] ${escapeHtml(def.terme)}</div>
          <div class="def-body">${escapeHtml(def.definition)}</div>
          ${def.remarque_prof ? `<div class="def-rem" style="color: ${pal.hexBadge};">${isFr ? 'Précision du prof' : 'Professor note'} : ${escapeHtml(def.remarque_prof)}</div>` : ''}
        </div>
      `;
    }).join('')}
  </div>` : ''}
  ${sheet.cours_detaille ? `
  <div class="card">
    <h2>Explication intégrale du cours</h2>
    <div>${renderStructuredHtml(sheet.cours_detaille)}</div>
  </div>` : ''}
  <div class="card">
    <h2>03. Mécanisme & Flux</h2>
    <div>${renderStructuredHtml(sheet.mecanisme || '')}</div>
  </div>
  <div class="card">
    <h2>04. Pourquoi & Finalité</h2>
    <p>${escapeHtml(sheet.finalite || '')}</p>
  </div>
  ${sheet.cas_pratique ? `
  <div class="card">
    <h2>08. Cas pratique décortiqué pas à pas</h2>
    <p><strong>Énoncé :</strong> ${sheet.cas_pratique.enonce || ''}</p>
    ${(sheet.cas_pratique.etapes || []).map(st => `
      <div class="step">
        <strong>Étape ${st.numero} : ${st.titre}</strong> ${st.resultat ? `<em>[${st.resultat}]</em>` : ''}<br>
        ${st.formule_ou_principe ? `<small>Formule : ${st.formule_ou_principe}</small><br>` : ''}
        ${st.calcul_detaille ? `<pre style="font-size: 11px;">${st.calcul_detaille}</pre>` : ''}
        ${st.interpretation_du_prof ? `<small>Interprétation : ${st.interpretation_du_prof}</small>` : ''}
      </div>
    `).join('')}
  </div>` : ''}
  <div class="card" style="border: 2px solid #166534;">
    <h2>${isFr ? '10. Section dédiée : Explication intégrale de l\'IA & Notre conversation' : '10. Dedicated Section: Full AI Explanation & Our Conversation'}</h2>
    <h3 style="font-size: 13px; color: #166534; margin-top: 10px;">${isFr ? 'A. Explication complète du cours par l\'IA' : 'A. Full AI Course Explanation'}</h3>
    <div style="white-space: pre-line; font-size: 13px; margin-bottom: 14px;">${(sheet.ai_course_explanation || sheet.cours_detaille || sheet.summary_audio || '').replace(/</g, '&lt;')}</div>
    <h3 style="font-size: 13px; color: #166534; margin-top: 10px;">${isFr ? 'B. Notre conversation (Questions & Réponses)' : 'B. Our Conversation (Q&A)'}</h3>
    ${(sheet.tutor_conversation && sheet.tutor_conversation.length > 0)
      ? sheet.tutor_conversation.map(entry => `
        <div class="step" style="background: ${entry.role === 'user' ? '#f0fdf4' : '#f8fafc'}; border-color: ${entry.role === 'user' ? '#bbf7d0' : '#e2e8f0'};">
          <strong style="color: ${entry.role === 'user' ? '#166534' : '#334155'}; font-size: 12px;">
            ${entry.role === 'user'
              ? (isFr ? `VOUS (${entry.source === 'live' ? 'Gemini Live' : 'Écrit'})` : `YOU (${entry.source === 'live' ? 'Gemini Live' : 'Chat'})`)
              : 'GEMINI IA'} :
          </strong>
          <div style="white-space: pre-line; font-size: 13px; margin-top: 4px;">${entry.text.replace(/</g, '&lt;')}</div>
        </div>
      `).join('')
      : `<p style="font-size: 12px; color: #6b7280; font-style: italic;">${isFr ? 'Vos questions et réponses avec l\'IA apparaîtront ici.' : 'Your questions and answers with AI will appear here.'}</p>`
    }
  </div>
  ${sheet.savedImages && sheet.savedImages.length > 0 ? `
  <div class="card">
    <h2>Annexe : Photos originales du cours (${sheet.savedImages.length})</h2>
    <p style="font-size: 12px; color: #6b7280; margin-bottom: 12px;">Photos intégrées de votre cahier de notes pour consultation directe.</p>
    <div style="display: flex; flex-direction: column; gap: 20px;">
      ${sheet.savedImages.map((img, idx) => {
        const src = img.data.startsWith('data:') ? img.data : `data:${img.mimeType || 'image/jpeg'};base64,${img.data}`;
        return `
          <div style="border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; background: #fafafa;">
            <div style="font-weight: bold; font-size: 13px; color: #166534; margin-bottom: 8px;">Photo #${idx + 1}</div>
            <img src="${src}" alt="Photo de cours #${idx + 1}" style="max-width: 100%; height: auto; border-radius: 6px; display: block;" />
          </div>
        `;
      }).join('')}
    </div>
  </div>` : ''}
</body>
</html>`;

  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 2000);
}

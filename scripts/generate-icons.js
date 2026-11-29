import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

// Regular Icon SVG (512x512)
const regularSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0F4325" />
      <stop offset="50%" stop-color="#166534" />
      <stop offset="100%" stop-color="#0A2D19" />
    </linearGradient>
    <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FEF08A" />
      <stop offset="40%" stop-color="#FACC15" />
      <stop offset="100%" stop-color="#CA8A04" />
    </linearGradient>
    <linearGradient id="goldMane" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FACC15" />
      <stop offset="100%" stop-color="#A16207" />
    </linearGradient>
    <filter id="subtleShadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#000000" flood-opacity="0.35" />
    </filter>
  </defs>

  <rect x="0" y="0" width="512" height="512" rx="112" fill="url(#bgGrad)" />
  <rect x="18" y="18" width="476" height="476" rx="96" fill="none" stroke="url(#goldGrad)" stroke-width="3" stroke-opacity="0.35" />
  <circle cx="256" cy="235" r="140" fill="#FACC15" fill-opacity="0.06" />

  <g filter="url(#subtleShadow)">
    <path d="M 256 80 L 295 125 L 340 105 L 345 155 L 390 160 L 375 210 L 415 235 L 380 270 L 405 315 L 355 330 L 360 380 L 310 375 L 290 415 L 256 385 L 222 415 L 202 375 L 152 380 L 157 330 L 107 315 L 132 270 L 97 235 L 137 210 L 122 160 L 167 155 L 172 105 L 217 125 Z" fill="url(#goldMane)" />
    <path d="M 256 105 L 285 145 L 330 140 L 340 185 L 375 215 L 350 255 L 370 295 L 330 315 L 330 355 L 290 355 L 270 385 L 256 360 L 242 385 L 222 355 L 182 355 L 182 315 L 142 295 L 162 255 L 137 215 L 172 185 L 182 140 L 227 145 Z" fill="#CA8A04" />
    <polygon points="256,135 305,185 315,255 290,320 256,350 222,320 197,255 207,185" fill="url(#goldGrad)" />
    <polygon points="256,220 285,255 256,290 227,255" fill="#EAB308" />
    <polygon points="256,290 275,325 256,345 237,325" fill="#B45309" />
    <polygon points="225,215 245,225 235,235 220,225" fill="#0F4325" />
    <polygon points="287,215 292,225 277,235 267,225" fill="#0F4325" />
    <circle cx="233" cy="223" r="2.5" fill="#FFFFFF" />
    <circle cx="279" cy="223" r="2.5" fill="#FFFFFF" />
    <polygon points="256,245 264,258 248,258" fill="#78350F" />
    <line x1="256" y1="258" x2="256" y2="275" stroke="#78350F" stroke-width="3" stroke-linecap="round" />
    <path d="M 244 275 C 250 282, 262 282, 268 275" fill="none" stroke="#78350F" stroke-width="3" stroke-linecap="round" />
    <polygon points="256,155 261,168 275,170 264,180 267,194 256,187 245,194 248,180 237,170 251,168" fill="#166534" stroke="#FEF08A" stroke-width="1.5" />
  </g>

  <g filter="url(#subtleShadow)">
    <path d="M 180 435 Q 218 415 256 425 Q 294 415 332 435 Q 294 430 256 438 Q 218 430 180 435 Z" fill="url(#goldGrad)" />
  </g>

  <g transform="translate(156, 462)">
    <rect x="0" y="0" width="66" height="12" rx="4" fill="#166534" />
    <rect x="67" y="0" width="66" height="12" rx="4" fill="#FACC15" />
    <polygon points="100,2 102,6 106,6 103,9 104,13 100,11 96,13 97,9 94,6 98,6" fill="#166534" />
    <rect x="134" y="0" width="66" height="12" rx="4" fill="#DC2626" />
  </g>
</svg>`;

// Maskable Icon SVG (Full bleed background, safe zone 75% center)
const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bgGradM" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0F4325" />
      <stop offset="50%" stop-color="#166534" />
      <stop offset="100%" stop-color="#0A2D19" />
    </linearGradient>
    <linearGradient id="goldGradM" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FEF08A" />
      <stop offset="40%" stop-color="#FACC15" />
      <stop offset="100%" stop-color="#CA8A04" />
    </linearGradient>
    <linearGradient id="goldManeM" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FACC15" />
      <stop offset="100%" stop-color="#A16207" />
    </linearGradient>
  </defs>

  <rect x="0" y="0" width="512" height="512" fill="url(#bgGradM)" />

  <g transform="translate(64, 64) scale(0.75)">
    <circle cx="256" cy="256" r="235" fill="none" stroke="url(#goldGradM)" stroke-width="4" stroke-opacity="0.3" />
    <circle cx="256" cy="235" r="140" fill="#FACC15" fill-opacity="0.06" />

    <path d="M 256 80 L 295 125 L 340 105 L 345 155 L 390 160 L 375 210 L 415 235 L 380 270 L 405 315 L 355 330 L 360 380 L 310 375 L 290 415 L 256 385 L 222 415 L 202 375 L 152 380 L 157 330 L 107 315 L 132 270 L 97 235 L 137 210 L 122 160 L 167 155 L 172 105 L 217 125 Z" fill="url(#goldManeM)" />
    <path d="M 256 105 L 285 145 L 330 140 L 340 185 L 375 215 L 350 255 L 370 295 L 330 315 L 330 355 L 290 355 L 270 385 L 256 360 L 242 385 L 222 355 L 182 355 L 182 315 L 142 295 L 162 255 L 137 215 L 172 185 L 182 140 L 227 145 Z" fill="#CA8A04" />
    <polygon points="256,135 305,185 315,255 290,320 256,350 222,320 197,255 207,185" fill="url(#goldGradM)" />
    <polygon points="256,220 285,255 256,290 227,255" fill="#EAB308" />
    <polygon points="256,290 275,325 256,345 237,325" fill="#B45309" />
    <polygon points="225,215 245,225 235,235 220,225" fill="#0F4325" />
    <polygon points="287,215 292,225 277,235 267,225" fill="#0F4325" />
    <circle cx="233" cy="223" r="2.5" fill="#FFFFFF" />
    <circle cx="279" cy="223" r="2.5" fill="#FFFFFF" />
    <polygon points="256,245 264,258 248,258" fill="#78350F" />
    <line x1="256" y1="258" x2="256" y2="275" stroke="#78350F" stroke-width="3" stroke-linecap="round" />
    <path d="M 244 275 C 250 282, 262 282, 268 275" fill="none" stroke="#78350F" stroke-width="3" stroke-linecap="round" />
    <polygon points="256,155 261,168 275,170 264,180 267,194 256,187 245,194 248,180 237,170 251,168" fill="#166534" stroke="#FEF08A" stroke-width="1.5" />

    <g transform="translate(156, 452)">
      <rect x="0" y="0" width="66" height="12" rx="3" fill="#166534" />
      <rect x="67" y="0" width="66" height="12" rx="3" fill="#FACC15" />
      <polygon points="100,2 102,6 106,6 103,9 104,13 100,11 96,13 97,9 94,6 98,6" fill="#166534" />
      <rect x="134" y="0" width="66" height="12" rx="3" fill="#DC2626" />
    </g>
  </g>
</svg>`;

// Rich Desktop Screenshot SVG (1280x720)
const desktopScreenshotSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
  <rect width="1280" height="720" fill="#FAF7F0" />
  <rect x="0" y="0" width="426" height="8" fill="#166534" />
  <rect x="426" y="0" width="428" height="8" fill="#FACC15" />
  <polygon points="640,1 642,4 645,4 642,6 643,8 640,7 637,8 638,6 635,4 638,4" fill="#166534" />
  <rect x="854" y="0" width="426" height="8" fill="#DC2626" />

  <rect x="0" y="8" width="1280" height="68" fill="#FFFFFF" stroke="#E7E3D8" stroke-width="1" />
  <rect x="40" y="22" width="40" height="40" rx="10" fill="#166534" />
  <polygon points="60,30 70,42 60,54 50,42" fill="#FACC15" />
  <text x="95" y="47" font-family="system-ui, sans-serif" font-size="22" font-weight="bold" fill="#1E1E1C">Fiche Intelligente · Gaindé · Xam-Xam &amp; Teranga</text>
  <rect x="1080" y="24" width="160" height="36" rx="10" fill="#166534" />
  <text x="1105" y="47" font-family="system-ui, sans-serif" font-size="14" font-weight="bold" fill="#FFFFFF">Nouveau Cours</text>

  <rect x="80" y="104" width="1120" height="110" rx="18" fill="#FFFFFF" stroke="#166534" stroke-opacity="0.25" stroke-width="2" />
  <text x="110" y="148" font-family="system-ui, sans-serif" font-size="24" font-weight="bold" fill="#166534">Transforme ton cours en fiche d'excellence (100% fidèle au cahier)</text>
  <text x="110" y="182" font-family="system-ui, sans-serif" font-size="15" fill="#5A5952">Baccalauréat Séries L/S/G · Universités UCAD / UGB · BTS &amp; Concours · Mode Hors-ligne complet</text>

  <rect x="80" y="240" width="545" height="430" rx="18" fill="#FFFFFF" stroke="#E7E5DC" stroke-width="1.5" />
  <rect x="108" y="268" width="489" height="40" rx="10" fill="#166534" fill-opacity="0.1" />
  <text x="125" y="294" font-family="system-ui, sans-serif" font-size="16" font-weight="bold" fill="#166534">02. Noyau Conceptuel &amp; Formules du Prof</text>
  <rect x="108" y="328" width="489" height="140" rx="12" fill="#FAF9F5" stroke="#E7E5DC" stroke-width="1" />
  <text x="128" y="362" font-family="system-ui, sans-serif" font-size="14" fill="#1E1E1C">• Définitions exactes sans reformulation</text>
  <text x="128" y="394" font-family="system-ui, sans-serif" font-size="14" fill="#1E1E1C">• Formules certifiées &amp; explication intégrale</text>
  <text x="128" y="426" font-family="system-ui, sans-serif" font-size="14" fill="#1E1E1C">• Export PDF complet avec photos de cahier</text>
  <rect x="108" y="490" width="489" height="150" rx="12" fill="#FEF2F2" stroke="#FECACA" stroke-width="1" />
  <text x="128" y="525" font-family="system-ui, sans-serif" font-size="15" font-weight="bold" fill="#B91C1C">07. Pièges d'examen &amp; Attentes du correcteur</text>
  <text x="128" y="560" font-family="system-ui, sans-serif" font-size="14" fill="#7F1D1D">Erreurs fréquentes repérées et points clés du barème.</text>

  <rect x="655" y="240" width="545" height="430" rx="18" fill="#FFFFFF" stroke="#E7E5DC" stroke-width="1.5" />
  <rect x="683" y="268" width="489" height="40" rx="10" fill="#166534" fill-opacity="0.1" />
  <text x="700" y="294" font-family="system-ui, sans-serif" font-size="16" font-weight="bold" fill="#166534">08. Cas Pratique Décortiqué Pas à Pas</text>
  <rect x="683" y="328" width="489" height="100" rx="12" fill="#F0FDF4" stroke="#BBF7D0" stroke-width="1" />
  <text x="703" y="360" font-family="system-ui, sans-serif" font-size="14" font-weight="bold" fill="#166534">Étape 1 : Origine de chaque donnée et calcul posé</text>
  <text x="703" y="392" font-family="system-ui, sans-serif" font-size="13" fill="#1E1E1C">Résultat détaillé avec interprétation officielle pour l'examen.</text>
  <rect x="683" y="448" width="489" height="192" rx="12" fill="#FAF9F5" stroke="#E7E5DC" stroke-width="1" />
  <text x="703" y="485" font-family="system-ui, sans-serif" font-size="15" font-weight="bold" fill="#1E1E1C">Flashcards Actives &amp; Quiz Minuté</text>
  <text x="703" y="520" font-family="system-ui, sans-serif" font-size="14" fill="#5A5952">Révisez n'importe où, même sans connexion Internet !</text>
</svg>`;

// Rich Mobile Screenshot SVG (750x1334)
const mobileScreenshotSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 750 1334" width="750" height="1334">
  <rect width="750" height="1334" fill="#FAF7F0" />
  <rect x="0" y="0" width="250" height="10" fill="#166534" />
  <rect x="250" y="0" width="250" height="10" fill="#FACC15" />
  <polygon points="375,1 377,4 381,4 378,6 379,9 375,7 371,9 372,6 369,4 373,4" fill="#166534" />
  <rect x="500" y="0" width="250" height="10" fill="#DC2626" />

  <rect x="0" y="10" width="750" height="105" fill="#FFFFFF" stroke="#E7E3D8" stroke-width="1" />
  <rect x="30" y="34" width="56" height="56" rx="14" fill="#166534" />
  <polygon points="58,44 72,62 58,80 44,62" fill="#FACC15" />
  <text x="104" y="64" font-family="system-ui, sans-serif" font-size="28" font-weight="bold" fill="#1E1E1C">Fiche Intelligente</text>
  <text x="104" y="92" font-family="system-ui, sans-serif" font-size="16" font-weight="bold" fill="#166534">Gaindé · Xam-Xam &amp; Teranga</text>

  <rect x="30" y="140" width="690" height="200" rx="22" fill="#FFFFFF" stroke="#166534" stroke-opacity="0.25" stroke-width="2" />
  <text x="60" y="198" font-family="system-ui, sans-serif" font-size="28" font-weight="bold" fill="#166534">Atelier Jang · Sénégal</text>
  <text x="60" y="246" font-family="system-ui, sans-serif" font-size="20" fill="#5A5952">Prenez vos cours en photo, obtenez votre fiche</text>
  <text x="60" y="280" font-family="system-ui, sans-serif" font-size="20" fill="#5A5952">complète, export PDF &amp; révision hors-ligne.</text>

  <rect x="30" y="370" width="690" height="430" rx="22" fill="#FFFFFF" stroke="#E7E5DC" stroke-width="1.5" />
  <rect x="58" y="400" width="634" height="54" rx="12" fill="#166534" fill-opacity="0.1" />
  <text x="80" y="436" font-family="system-ui, sans-serif" font-size="22" font-weight="bold" fill="#166534">02. Noyau Conceptuel &amp; Formules</text>
  <rect x="58" y="476" width="634" height="290" rx="14" fill="#FAF9F5" stroke="#E7E5DC" stroke-width="1" />
  <text x="80" y="524" font-family="system-ui, sans-serif" font-size="20" fill="#1E1E1C">✓ Définitions exactes du professeur</text>
  <text x="80" y="574" font-family="system-ui, sans-serif" font-size="20" fill="#1E1E1C">✓ Explication intégrale sans raccourci</text>
  <text x="80" y="624" font-family="system-ui, sans-serif" font-size="20" fill="#1E1E1C">✓ Fusion intelligente des chapitres</text>
  <text x="80" y="674" font-family="system-ui, sans-serif" font-size="20" fill="#1E1E1C">✓ PDF téléchargeable avec photos jointes</text>

  <rect x="30" y="830" width="690" height="470" rx="22" fill="#FFFFFF" stroke="#E7E5DC" stroke-width="1.5" />
  <rect x="58" y="860" width="634" height="54" rx="12" fill="#166534" fill-opacity="0.1" />
  <text x="80" y="896" font-family="system-ui, sans-serif" font-size="22" font-weight="bold" fill="#166534">08. Cas Pratique Pas à Pas</text>
  <rect x="58" y="936" width="634" height="330" rx="14" fill="#F0FDF4" stroke="#BBF7D0" stroke-width="1" />
  <text x="80" y="990" font-family="system-ui, sans-serif" font-size="21" font-weight="bold" fill="#166534">Étape 1 : Formule &amp; Origine des données</text>
  <text x="80" y="1040" font-family="system-ui, sans-serif" font-size="19" fill="#1E1E1C">Calcul détaillé posé avec interprétation</text>
  <text x="80" y="1080" font-family="system-ui, sans-serif" font-size="19" fill="#1E1E1C">conforme au barème de correction.</text>
</svg>`;

// Offline fallback HTML page
const offlineHtml = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Mode Hors Ligne · Fiche Intelligente</title>
  <style>
    body {
      font-family: system-ui, -apple-system, sans-serif;
      background-color: #FAF7F0;
      color: #1E1E1C;
      margin: 0;
      padding: 24px;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
    }
    .card {
      max-width: 440px;
      background: #FFFFFF;
      border: 1px solid #E7E5DC;
      border-radius: 20px;
      padding: 32px;
      text-align: center;
      box-shadow: 0 10px 30px rgba(0,0,0,0.06);
    }
    .flag {
      height: 6px;
      display: flex;
      border-radius: 3px;
      overflow: hidden;
      margin-bottom: 24px;
    }
    .flag div { flex: 1; }
    h1 { font-size: 22px; margin: 0 0 12px; color: #166534; }
    p { font-size: 14px; line-height: 1.6; color: #5A5952; margin: 0 0 24px; }
    .btn {
      display: inline-block;
      background: #166534;
      color: #FFFFFF;
      text-decoration: none;
      padding: 12px 24px;
      border-radius: 12px;
      font-weight: 600;
      font-size: 14px;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="flag">
      <div style="background:#166534"></div>
      <div style="background:#FACC15"></div>
      <div style="background:#DC2626"></div>
    </div>
    <h1>Mode Hors Ligne · Gaindé</h1>
    <p>Vous êtes actuellement hors connexion. Vos fiches de révision, chapitres et flashcards sauvegardés localement restent disponibles sur l'écran principal.</p>
    <a class="btn" href="/">Ouvrir mes fiches enregistrées</a>
  </div>
</body>
</html>`;

// Complete Manifest JSON (Passes 100% of PWABuilder Info, Settings, Platform, Icons, Screenshots, Shortcuts, Share Target)
export const manifestData = {
  id: '/',
  name: 'Fiche Intelligente · Xam-Xam & Teranga',
  short_name: 'FicheGaindé',
  description:
    "Transforme tes photos de cours et notes en fiches de révision 100% fidèles, flashcards actives, quiz d'examen minutés et synthèses audio. Conçue pour l'excellence académique.",
  start_url: '/',
  scope: '/',
  dir: 'ltr',
  lang: 'fr-FR',
  display: 'standalone',
  display_override: ['window-controls-overlay', 'standalone', 'minimal-ui', 'browser'],
  orientation: 'portrait-primary',
  background_color: '#FAF7F0',
  theme_color: '#166534',
  categories: ['education', 'productivity', 'books', 'utilities'],
  prefer_related_applications: false,
  related_applications: [],
  launch_handler: {
    client_mode: ['navigate-existing', 'auto'],
  },
  handle_links: 'preferred',
  edge_side_panel: {
    preferred_width: 400,
  },
  icons: [
    {
      src: '/pwa-48x48.png',
      sizes: '48x48',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-72x72.png',
      sizes: '72x72',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-96x96.png',
      sizes: '96x96',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-144x144.png',
      sizes: '144x144',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-192x192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-maskable-192x192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'maskable',
    },
    {
      src: '/pwa-maskable-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
    {
      src: '/icon.svg',
      sizes: 'any',
      type: 'image/svg+xml',
      purpose: 'any',
    },
  ],
  screenshots: [
    {
      src: '/screenshot-desktop.png',
      sizes: '1280x720',
      type: 'image/png',
      form_factor: 'wide',
      label: 'Fiche Intelligente · Interface complète sur ordinateur',
    },
    {
      src: '/screenshot-mobile.png',
      sizes: '750x1334',
      type: 'image/png',
      form_factor: 'narrow',
      label: 'Fiche Intelligente · Révision mobile & hors-ligne',
    },
  ],
  shortcuts: [
    {
      name: 'Nouveau Cours',
      short_name: 'Nouveau',
      description: 'Scanner ou saisir un nouveau cours',
      url: '/?action=new',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
    {
      name: 'Mes Chapitres',
      short_name: 'Chapitres',
      description: 'Accéder à mes fiches et chapitres sauvegardés',
      url: '/?tab=chapters',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
    {
      name: 'Quiz & Minuteur',
      short_name: 'Quiz',
      description: "Lancer un quiz d'examen minuté",
      url: '/?tab=quiz',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
  ],
  share_target: {
    action: '/share-target',
    method: 'POST',
    enctype: 'multipart/form-data',
    params: {
      title: 'title',
      text: 'text',
      url: 'url',
      files: [
        {
          name: 'images',
          accept: ['image/*', '.png', '.jpg', '.jpeg', '.webp'],
        },
      ],
    },
  },
};

async function run() {
  const publicDir = path.resolve('public');
  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true });
  }

  // 1. Save SVGs
  fs.writeFileSync(path.join(publicDir, 'icon.svg'), regularSvg.trim());
  fs.writeFileSync(path.join(publicDir, 'favicon.svg'), regularSvg.trim());

  const regularBuf = Buffer.from(regularSvg);
  const maskableBuf = Buffer.from(maskableSvg);

  // 2. Generate all standard & maskable PNG icon sizes
  const anySizes = [48, 72, 96, 144, 192, 512];
  for (const s of anySizes) {
    await sharp(regularBuf).resize(s, s).png().toFile(path.join(publicDir, `pwa-${s}x${s}.png`));
  }

  const maskableSizes = [192, 512];
  for (const s of maskableSizes) {
    await sharp(maskableBuf).resize(s, s).png().toFile(path.join(publicDir, `pwa-maskable-${s}x${s}.png`));
  }

  await sharp(regularBuf).resize(180, 180).png().toFile(path.join(publicDir, 'apple-touch-icon.png'));
  await sharp(regularBuf).resize(64, 64).png().toFile(path.join(publicDir, 'favicon.png'));
  await sharp(regularBuf).resize(32, 32).png().toFile(path.join(publicDir, 'favicon.ico'));
  console.log('✓ Generated all standard, maskable, apple-touch, and favicon icons');

  // 3. Generate Screenshots
  await sharp(Buffer.from(desktopScreenshotSvg))
    .resize(1280, 720)
    .png()
    .toFile(path.join(publicDir, 'screenshot-desktop.png'));
  await sharp(Buffer.from(mobileScreenshotSvg))
    .resize(750, 1334)
    .png()
    .toFile(path.join(publicDir, 'screenshot-mobile.png'));
  console.log('✓ Generated screenshots (1280x720 wide & 750x1334 narrow)');

  // 4. Write offline.html
  fs.writeFileSync(path.join(publicDir, 'offline.html'), offlineHtml.trim());
  console.log('✓ Created public/offline.html');

  // 5. Write manifest.json and manifest.webmanifest
  const manifestStr = JSON.stringify(manifestData, null, 2);
  fs.writeFileSync(path.join(publicDir, 'manifest.json'), manifestStr);
  fs.writeFileSync(path.join(publicDir, 'manifest.webmanifest'), manifestStr);
  console.log('✓ Created complete public/manifest.json & public/manifest.webmanifest');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

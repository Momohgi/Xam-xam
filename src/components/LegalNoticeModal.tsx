import React, { useEffect, useState } from 'react';
import { Scale, ShieldCheck, FileCheck2, X } from 'lucide-react';

export type LegalTab = 'mentions' | 'privacy' | 'terms';

interface LegalNoticeModalProps {
  isOpen: boolean;
  initialTab?: LegalTab;
  onClose: () => void;
  language: 'fr' | 'en';
}

export const LegalNoticeModal: React.FC<LegalNoticeModalProps> = ({
  isOpen,
  initialTab = 'mentions',
  onClose,
  language,
}) => {
  const [activeTab, setActiveTab] = useState<LegalTab>(initialTab);
  const isFr = language === 'fr';

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const tabs: Array<{ id: LegalTab; label: string; icon: React.ReactNode }> = [
    {
      id: 'mentions',
      label: isFr ? 'Mentions légales' : 'Legal Notice',
      icon: <Scale className="w-3.5 h-3.5" />,
    },
    {
      id: 'privacy',
      label: isFr ? 'Confidentialité & Données' : 'Privacy & Local Data',
      icon: <ShieldCheck className="w-3.5 h-3.5" />,
    },
    {
      id: 'terms',
      label: isFr ? "Conditions d'utilisation" : 'Terms of Use',
      icon: <FileCheck2 className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-md flex items-center justify-center p-4 no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div
        className="liquid-glass-card w-full max-w-2xl rounded-[28px] overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-white/40 dark:border-white/10 flex items-center justify-between gap-3 bg-white/45 dark:bg-white/[0.04]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-[#166534]/12 text-[#166534] dark:bg-[#86EFAC]/15 dark:text-[#86EFAC] shrink-0">
              <Scale className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="legal-modal-title"
                className="font-serif text-lg font-bold text-[#1E1E1C] dark:text-[#ECEBE6] truncate"
              >
                {isFr ? "Mentions légales & Confidentialité" : "Legal Notice & Privacy"}
              </h2>
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] truncate">
                {isFr
                  ? "Fiche Intelligente · M'Sy · Enregistrement 100 % local"
                  : "Fiche Intelligente · M'Sy · 100% Local Storage"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isFr ? 'Fermer' : 'Close'}
            className="p-2 rounded-xl text-[#6B7280] hover:text-[#181A1F] dark:text-[#9CA3AF] dark:hover:text-white liquid-glass-btn cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 py-3 border-b border-white/35 dark:border-white/10 bg-white/25 dark:bg-white/[0.02] flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                  active
                    ? 'bg-[#166534] text-white shadow-sm'
                    : 'liquid-glass-btn text-[#4B5563] dark:text-[#D1D5DB] hover:text-[#181A1F] dark:hover:text-white'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs sm:text-[13px] leading-relaxed text-[#374151] dark:text-[#D1D5DB]">
          {activeTab === 'mentions' && (
            <>
              <section className="liquid-glass-surface rounded-2xl p-4 space-y-1.5">
                <h3 className="font-serif text-sm font-bold text-[#181A1F] dark:text-white">
                  {isFr ? "1. Présentation du service" : "1. Service Overview"}
                </h3>
                <p>
                  {isFr
                    ? "L'application « Fiche Intelligente · M'Sy » est une application web progressive (PWA) d'aide à l'étude et à la révision académique (transcription OCR de cours manuscrits ou imprimés, structuration de fiches, flashcards, quiz et tutorat vocal interactif)."
                    : "The application 'Fiche Intelligente · M'Sy' is a Progressive Web App (PWA) designed for academic study and exam preparation (OCR transcription of handwritten or printed notes, structured study sheets, flashcards, quizzes, and interactive voice tutoring)."}
                </p>
              </section>

              <section className="liquid-glass-surface rounded-2xl p-4 space-y-1.5">
                <h3 className="font-serif text-sm font-bold text-[#181A1F] dark:text-white">
                  {isFr ? "2. Hébergement & Traitement technique" : "2. Hosting & Technical Processing"}
                </h3>
                <p>
                  {isFr
                    ? "L'application fonctionne dans votre navigateur avec un serveur applicatif sécurisé chargé uniquement d'exécuter les requêtes ponctuelles de reconnaissance visuelle (OCR), de structuration pédagogique et de dialogue vocal en direct, sans stockage permanent côté serveur."
                    : "The application runs in your browser alongside a secure application backend strictly responsible for handling on-demand OCR vision recognition, educational structuring, and live voice tutoring requests without permanent server-side storage."}
                </p>
              </section>

              <section className="liquid-glass-surface rounded-2xl p-4 space-y-1.5">
                <h3 className="font-serif text-sm font-bold text-[#181A1F] dark:text-white">
                  {isFr ? "3. Propriété intellectuelle" : "3. Intellectual Property"}
                </h3>
                <p>
                  {isFr
                    ? "L'interface graphique, le code source, les éléments visuels et l'architecture de l'application sont protégés au titre de la propriété intellectuelle. Les notes de cours, photographies et documents importés demeurent sous l'entière responsabilité de l'utilisateur pour un usage strictement personnel et éducatif."
                    : "The user interface, source code, visual assets, and application architecture are protected by intellectual property rights. Uploaded course notes, photographs, and documents remain the sole responsibility of the user for strictly personal, educational use."}
                </p>
              </section>
            </>
          )}

          {activeTab === 'privacy' && (
            <>
              <section className="liquid-glass-surface rounded-2xl p-4 space-y-1.5">
                <h3 className="font-serif text-sm font-bold text-[#181A1F] dark:text-white">
                  {isFr ? "1. Stockage 100 % local sur votre appareil" : "1. 100% Local Storage on Your Device"}
                </h3>
                <p>
                  {isFr
                    ? "Vos fiches de révision, chapitres, textes OCR, images enregistrées, flashcards, scores de quiz et historiques de conversation sont conservés exclusivement dans le stockage local de votre navigateur (localStorage). Aucun compte utilisateur n'est requis et aucune base de données distante ne conserve vos cours."
                    : "Your study sheets, chapters, OCR transcripts, saved images, flashcards, quiz scores, and tutor conversations are stored exclusively in your browser's local storage. No user account is required and no remote database stores your lessons."}
                </p>
              </section>

              <section className="liquid-glass-surface rounded-2xl p-4 space-y-1.5">
                <h3 className="font-serif text-sm font-bold text-[#181A1F] dark:text-white">
                  {isFr ? "2. Traitement des photos, textes et audio (Microphone)" : "2. Processing of Photos, Text & Audio (Microphone)"}
                </h3>
                <p>
                  {isFr
                    ? "Lorsque vous lancez un scan OCR, générez une fiche ou activez volontairement le microphone pour une session vocale MaXi-Ai / Gemini Live, seules les données nécessaires à cette requête sont transmises de manière chiffrée le temps de générer la réponse. Le microphone n'est jamais activé sans votre action explicite."
                    : "When you run an OCR scan, generate a sheet, or explicitly activate the microphone for a MaXi-Ai / Gemini Live voice session, only the data required for that request is transmitted over an encrypted connection for the duration of processing. The microphone is never activated without your explicit action."}
                </p>
              </section>

              <section className="liquid-glass-surface rounded-2xl p-4 space-y-1.5">
                <h3 className="font-serif text-sm font-bold text-[#181A1F] dark:text-white">
                  {isFr ? "3. Contrôle et suppression de vos données" : "3. Control & Deletion of Your Data"}
                </h3>
                <p>
                  {isFr
                    ? "Vous gardez le contrôle total sur vos contenus : vous pouvez modifier, exporter en PDF ou supprimer individuellement vos fiches ainsi que l'ensemble des chapitres enregistrés à tout moment depuis l'onglet Chapitres ou les paramètres de votre navigateur."
                    : "You retain complete control over your content: you can edit, export to PDF, or delete individual sheets and all saved chapters at any time from the Chapters view or your browser settings."}
                </p>
              </section>
            </>
          )}

          {activeTab === 'terms' && (
            <>
              <section className="liquid-glass-surface rounded-2xl p-4 space-y-1.5">
                <h3 className="font-serif text-sm font-bold text-[#181A1F] dark:text-white">
                  {isFr ? "1. Usage éducatif et personnel" : "1. Personal & Educational Use"}
                </h3>
                <p>
                  {isFr
                    ? "L'outil est conçu pour accompagner les élèves et étudiants dans la compréhension et la mémorisation de leurs propres supports de cours. L'utilisateur s'engage à ne pas importer de contenus illicites ou portant atteinte aux droits de tiers."
                    : "This tool is designed to help students understand and memorize their own study materials. Users agree not to upload unlawful content or material that infringes third-party rights."}
                </p>
              </section>

              <section className="liquid-glass-surface rounded-2xl p-4 space-y-1.5">
                <h3 className="font-serif text-sm font-bold text-[#181A1F] dark:text-white">
                  {isFr ? "2. Limites d'assistance & Vérification" : "2. Assistance Limits & Verification"}
                </h3>
                <p>
                  {isFr
                    ? "Les transcriptions OCR, synthèses, flashcards, quiz et explications générés automatiquement constituent un support d'aide à la révision. Ils ne remplacent pas le cours officiel de l'enseignant : pensez toujours à vérifier les formules, dates, citations et définitions clés sur votre cahier original avant un examen."
                    : "Automatically generated OCR transcripts, summaries, flashcards, quizzes, and explanations are study aids and do not replace official classroom instruction. Always verify key formulas, dates, quotes, and definitions against your original notebook before exams."}
                </p>
              </section>

              <section className="liquid-glass-surface rounded-2xl p-4 space-y-1.5">
                <h3 className="font-serif text-sm font-bold text-[#181A1F] dark:text-white">
                  {isFr ? "3. Disponibilité du service" : "3. Service Availability"}
                </h3>
                <p>
                  {isFr
                    ? "La consultation de vos fiches déjà enregistrées reste disponible localement hors ligne. Les fonctionnalités reposant sur l'analyse OCR et la voix en direct nécessitent une connexion Internet active et peuvent dépendre de la disponibilité des services d'intelligence artificielle."
                    : "Previously saved study sheets remain accessible locally offline. Features relying on OCR analysis and live voice require an active internet connection and depend on AI service availability."}
                </p>
              </section>
            </>
          )}
        </div>

        {/* Footer Action */}
        <div className="px-5 py-3.5 border-t border-white/35 dark:border-white/10 bg-white/35 dark:bg-white/[0.03] flex items-center justify-between gap-3">
          <span className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
            {isFr ? "Mise à jour : Novembre 2026" : "Updated: November 2026"}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            {isFr ? "Fermer" : "Close"}
          </button>
        </div>
      </div>
    </div>
  );
};

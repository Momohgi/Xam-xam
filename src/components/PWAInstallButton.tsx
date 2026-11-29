import React, { useState, useEffect } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  getPWACapabilitiesStatus,
  enableStudyNotifications,
  PWACapabilitiesStatus,
} from '../pwaRegister';
import {
  Download,
  Smartphone,
  Share,
  PlusSquare,
  X,
  CheckCircle,
  ExternalLink,
  Package,
  Sparkles,
  Bell,
  Copy,
  Check,
  AlertTriangle,
  WifiOff,
} from 'lucide-react';
import { SenegalFlagBadge } from './SenegalFlagBadge';

interface PWAInstallButtonProps {
  language?: 'fr' | 'en';
  variant?: 'header' | 'banner' | 'menu';
  onInstalled?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  language = 'fr',
  variant = 'header',
  onInstalled,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showModal, setShowModal] = useState(false);
  const [activeTab, setActiveTab] = useState<'phone' | 'apk'>('phone');
  const [justInstalled, setJustInstalled] = useState(false);
  const [pwaStatus, setPwaStatus] = useState<PWACapabilitiesStatus | null>(null);
  const [copiedManifest, setCopiedManifest] = useState(false);
  const [notifEnabledMsg, setNotifEnabledMsg] = useState<string | null>(null);

  const isFr = language === 'fr';

  useEffect(() => {
    if (showModal) {
      getPWACapabilitiesStatus().then(setPwaStatus);
    }
  }, [showModal]);

  const handleQuickInstall = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome) {
        setJustInstalled(true);
        setShowModal(false);
        onInstalled?.();
        setTimeout(() => setJustInstalled(false), 4000);
      }
    } else {
      setShowModal(true);
    }
  };

  const handleCopyManifest = async () => {
    try {
      const res = await fetch('/manifest.json');
      const text = await res.text();
      await navigator.clipboard.writeText(text);
      setCopiedManifest(true);
      setTimeout(() => setCopiedManifest(false), 2500);
    } catch {
      // Fallback
    }
  };

  const handleEnableNotifications = async () => {
    const ok = await enableStudyNotifications(language);
    setNotifEnabledMsg(
      ok
        ? isFr
          ? 'Notifications activées !'
          : 'Notifications enabled!'
        : isFr
        ? 'Autorisation requise dans les paramètres du navigateur.'
        : 'Permission required in browser settings.'
    );
    getPWACapabilitiesStatus().then(setPwaStatus);
    setTimeout(() => setNotifEnabledMsg(null), 3500);
  };

  const currentUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const pwaBuilderUrl = `https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(currentUrl)}`;

  // When already running in standalone mode, only hide banner, keep subtle header APK/status access if needed
  if (isInstalled && variant === 'banner') {
    return null;
  }

  if (justInstalled) {
    return (
      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-xs font-semibold">
        <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
        <span>{isFr ? 'Application installée !' : 'App installed!'}</span>
      </div>
    );
  }

  return (
    <>
      {variant === 'header' && !isInstalled && (
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-semibold shadow-xs transition-all active:scale-95 cursor-pointer ring-1 ring-[#166534]/20"
          title={
            isFr
              ? "Installer l'application ou télécharger le package APK / PWABuilder"
              : 'Install app or download APK / PWABuilder package'
          }
        >
          <Download className="w-3.5 h-3.5 text-[#FACC15]" />
          <span className="hidden xs:inline sm:inline">
            {isFr ? 'Installer App / APK' : 'Install App / APK'}
          </span>
          <span className="xs:hidden sm:hidden inline">
            {isFr ? 'App / APK' : 'App / APK'}
          </span>
        </button>
      )}

      {variant === 'banner' && (
        <div className="p-4 sm:p-5 rounded-2xl border border-[#166534]/25 bg-gradient-to-r from-[#166534]/10 via-[#FACC15]/10 to-[#DC2626]/10 dark:from-[#166534]/20 dark:via-[#FACC15]/15 dark:to-[#DC2626]/15 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-left">
            <div className="w-10 h-10 rounded-xl overflow-hidden border border-[#166534]/20 shadow-sm shrink-0 bg-[#AFD0C5]">
              <img src="/gainde-icon-192x192.png" alt="Fiche Intelligente" className="w-full h-full object-cover" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                  {isFr
                    ? "Installez l'application Fiche Intelligente (Hors-ligne & APK)"
                    : 'Install Fiche Intelligente App (Offline & APK)'}
                </h4>
                <SenegalFlagBadge className="w-4 h-3" />
              </div>
              <p className="text-xs text-[#5A5952] dark:text-[#A3A29B]">
                {isFr
                  ? 'Installez directement sur téléphone (Android / iPhone), activez la révision hors-ligne ou exportez le manifeste PWABuilder complet.'
                  : 'Install directly on your phone (Android / iOS), enable offline study mode, or export the full PWABuilder manifest.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-bold shadow-md transition-all active:scale-95 cursor-pointer ring-1 ring-white/20"
            >
              <Smartphone className="w-4 h-4 text-[#FACC15]" />
              <span>{isFr ? "Installer / Fichiers APK" : 'Install / APK Files'}</span>
            </button>
          </div>
        </div>
      )}

      {variant === 'menu' && (
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#FAF7F0] dark:hover:bg-[#2A2825] flex items-center gap-2.5 text-[#1E1E1C] dark:text-[#ECEBE6] text-xs cursor-pointer"
        >
          <Package className="w-4 h-4 text-[#166534] dark:text-[#86EFAC] shrink-0" />
          <div>
            <span className="font-semibold block">
              {isFr ? "Installer l'application / APK" : 'Install App / APK'}
            </span>
            <span className="text-[10px] text-[#8C8B82] block">
              {isFr ? 'Hors-ligne & PWABuilder prêts' : 'Offline & PWABuilder ready'}
            </span>
          </div>
        </button>
      )}

      {/* Comprehensive Install, Offline & PWABuilder Modal */}
      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={() => setShowModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#1E1E1C] p-5 sm:p-6 shadow-2xl border border-[#E7E5DC] dark:border-[#2D2D29] space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-[#E7E5DC] dark:border-[#2D2D29]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl overflow-hidden border border-[#166534]/20 shadow-xs shrink-0 bg-[#AFD0C5]">
                  <img src="/gainde-icon-192x192.png" alt="Fiche Intelligente" className="w-full h-full object-cover" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-serif text-base font-bold text-[#1E1E1C] dark:text-[#ECEBE6]">
                      {isFr ? 'Application PWA, Hors-ligne & APK' : 'PWA App, Offline & APK'}
                    </h3>
                    <SenegalFlagBadge className="w-4 h-3" />
                  </div>
                  <p className="text-[11px] text-[#8C8B82]">
                    {isFr ? 'Fiche Intelligente · Xam-Xam & Teranga' : 'Study Sheet · Standalone App'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Selector Tabs */}
            <div className="flex rounded-xl bg-[#FAF9F5] dark:bg-[#2A2825] p-1 border border-[#E7E5DC] dark:border-[#383733]">
              <button
                type="button"
                onClick={() => setActiveTab('phone')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'phone'
                    ? 'bg-white dark:bg-[#1E1E1C] text-[#166534] dark:text-[#86EFAC] shadow-xs'
                    : 'text-[#706F67] dark:text-[#9F9E96]'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>{isFr ? '1. Téléphone & Hors-ligne' : '1. Phone & Offline'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('apk')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'apk'
                    ? 'bg-white dark:bg-[#1E1E1C] text-[#166534] dark:text-[#86EFAC] shadow-xs'
                    : 'text-[#706F67] dark:text-[#9F9E96]'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                <span>{isFr ? '2. PWABuilder & .APK' : '2. PWABuilder & .APK'}</span>
              </button>
            </div>

            {/* Tab 1: Phone Install & Offline Capabilities */}
            {activeTab === 'phone' && (
              <div className="space-y-3.5 text-xs">
                <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <WifiOff className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>{isFr ? 'Mode Hors-ligne & WebAPK activé' : 'Offline Mode & WebAPK Ready'}</span>
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    {isFr
                      ? "Une fois installée, l'application garde vos fiches, chapitres, flashcards et quiz accessibles même sans connexion Internet (dans le bus, en salle de révision, etc.)."
                      : 'Once installed, your sheets, chapters, flashcards, and quizzes stay available even without Internet.'}
                  </p>
                </div>

                {isInstallable ? (
                  <button
                    type="button"
                    onClick={handleQuickInstall}
                    className="w-full py-3 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md transition-all active:scale-95 cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-[#FACC15]" />
                    <span>{isFr ? 'Installer maintenant en 1 clic' : 'Install now with 1 click'}</span>
                  </button>
                ) : isIOS ? (
                  <div className="space-y-2 py-1">
                    <div className="flex items-start gap-3 p-3 rounded-xl bg-[#FAF9F5] dark:bg-[#2A2825] border border-[#E7E5DC] dark:border-[#383733]">
                      <div className="w-6 h-6 rounded-md bg-[#166534]/10 dark:bg-[#86EFAC]/15 text-[#166534] dark:text-[#86EFAC] flex items-center justify-center shrink-0 mt-0.5">
                        <Share className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="font-bold text-[#1E1E1C] dark:text-[#ECEBE6] block">
                          {isFr ? '1. Appuyez sur Partager dans Safari' : '1. Tap Share in Safari'}
                        </span>
                        <span className="text-[11px] text-[#706F67] dark:text-[#9F9E96]">
                          {isFr ? 'Le bouton carré avec une flèche vers le haut.' : 'The square icon with an upward arrow.'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 p-3 rounded-xl bg-[#FAF9F5] dark:bg-[#2A2825] border border-[#E7E5DC] dark:border-[#383733]">
                      <div className="w-6 h-6 rounded-md bg-[#166534]/10 dark:bg-[#86EFAC]/15 text-[#166534] dark:text-[#86EFAC] flex items-center justify-center shrink-0 mt-0.5">
                        <PlusSquare className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="font-bold text-[#1E1E1C] dark:text-[#ECEBE6] block">
                          {isFr ? "2. « Sur l'écran d'accueil »" : "2. 'Add to Home Screen'"}
                        </span>
                        <span className="text-[11px] text-[#706F67] dark:text-[#9F9E96]">
                          {isFr ? 'Appuyez sur « Ajouter » en haut à droite.' : "Tap 'Add' at the top right."}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-[#FAF9F5] dark:bg-[#2A2825] border border-[#E7E5DC] dark:border-[#383733]">
                    <span className="font-bold text-[#1E1E1C] dark:text-[#ECEBE6] block mb-1">
                      {isFr ? 'Installation via Chrome / Samsung Internet :' : 'Install via Chrome / Samsung Internet:'}
                    </span>
                    <ol className="list-decimal list-inside text-[11px] text-[#706F67] dark:text-[#9F9E96] space-y-1">
                      <li>{isFr ? 'Appuyez sur le menu ⋮ (en haut à droite)' : 'Tap the 3 dots menu ⋮ (top right)'}</li>
                      <li>
                        {isFr
                          ? 'Sélectionnez « Installer l’application » ou « Ajouter à l’écran d’accueil »'
                          : "Select 'Install app' or 'Add to Home screen'"}
                      </li>
                    </ol>
                  </div>
                )}

                {/* Notification Activation */}
                <div className="p-3 rounded-xl bg-[#FAF9F5] dark:bg-[#2A2825] border border-[#E7E5DC] dark:border-[#383733] flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-[#1E1E1C] dark:text-[#ECEBE6] flex items-center gap-1.5">
                      <Bell className="w-3.5 h-3.5 text-[#166534] dark:text-[#86EFAC]" />
                      <span>{isFr ? 'Rappels & Notifications Push' : 'Push Notifications'}</span>
                    </div>
                    <p className="text-[11px] text-[#706F67] dark:text-[#9F9E96]">
                      {notifEnabledMsg ||
                        (pwaStatus?.notificationPermission === 'granted'
                          ? isFr
                            ? 'Activées sur cet appareil'
                            : 'Enabled on this device'
                          : isFr
                          ? 'Recevoir des alertes de révision'
                          : 'Enable study reminder alerts')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleEnableNotifications}
                    className="px-3 py-1.5 rounded-lg bg-[#166534]/10 hover:bg-[#166534]/20 text-[#166534] dark:text-[#86EFAC] font-semibold text-[11px] cursor-pointer shrink-0"
                  >
                    {pwaStatus?.notificationPermission === 'granted'
                      ? isFr
                        ? 'Tester'
                        : 'Test'
                      : isFr
                      ? 'Activer'
                      : 'Enable'}
                  </button>
                </div>
              </div>
            )}

            {/* Tab 2: PWABuilder & APK Diagnostics */}
            {activeTab === 'apk' && (
              <div className="space-y-3 text-xs">
                {/* Live Status Grid */}
                {pwaStatus && (
                  <div className="p-3 rounded-xl bg-[#FAF9F5] dark:bg-[#2A2825] border border-[#E7E5DC] dark:border-[#383733] space-y-2">
                    <div className="font-bold text-[#1E1E1C] dark:text-[#ECEBE6] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#166534]" />
                      <span>{isFr ? 'État PWA en direct dans votre navigateur :' : 'Live Browser PWA Status:'}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <span className={pwaStatus.hasManifest ? 'text-emerald-600' : 'text-red-500'}>●</span>
                        <span>Manifest JSON : {pwaStatus.hasManifest ? 'OK' : '—'}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={pwaStatus.serviceWorkerActive ? 'text-emerald-600' : 'text-amber-500'}>●</span>
                        <span>Service Worker : {pwaStatus.serviceWorkerActive ? 'Actif' : 'Chargement'}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={pwaStatus.offlineCacheReady ? 'text-emerald-600' : 'text-amber-500'}>●</span>
                        <span>Offline Cache : {pwaStatus.offlineCacheReady ? 'Prêt' : 'En cours'}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={pwaStatus.backgroundSyncSupported ? 'text-emerald-600' : 'text-stone-400'}>●</span>
                        <span>Background Sync : {pwaStatus.backgroundSyncSupported ? 'Prêt' : 'N/A'}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={pwaStatus.periodicSyncSupported ? 'text-emerald-600' : 'text-stone-400'}>●</span>
                        <span>Periodic Sync : {pwaStatus.periodicSyncSupported ? 'Prêt' : 'N/A'}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={pwaStatus.notificationsSupported ? 'text-emerald-600' : 'text-stone-400'}>●</span>
                        <span>Push API : {pwaStatus.notificationsSupported ? 'Prêt' : 'N/A'}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Why PWABuilder URL scan might show 0 on ais-dev */}
                <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900 text-amber-950 dark:text-amber-200 space-y-1.5">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>{isFr ? 'Important pour PWABuilder :' : 'Important for PWABuilder:'}</span>
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    {isFr
                      ? "L'URL de développement (ais-dev) est protégée par une connexion Google : les serveurs externes de PWABuilder ne peuvent pas s'y connecter et affichent donc « 0 ». Pour scanner en ligne, publiez d'abord l'app via le bouton « Share / Deploy » d'AI Studio, OU utilisez nos fichiers complets ci-dessous directement dans PWABuilder !"
                      : "The private dev URL (ais-dev) requires Google Sign-In, which blocks PWABuilder's cloud crawler (showing 0). Publish/Share the app first OR copy/download the full manifest.json & sw.js below!"}
                  </p>
                </div>

                {/* Copy / Download Complete Manifest & SW */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyManifest}
                    className="py-2.5 px-3 rounded-xl border border-[#166534]/30 bg-emerald-50/60 dark:bg-emerald-950/25 text-[#166534] dark:text-[#86EFAC] font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-emerald-100/60 transition-colors cursor-pointer"
                  >
                    {copiedManifest ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedManifest ? (isFr ? 'Copié !' : 'Copied!') : isFr ? 'Copier JSON' : 'Copy JSON'}</span>
                  </button>

                  <a
                    href="/manifest.json"
                    download="manifest.json"
                    className="py-2.5 px-3 rounded-xl border border-[#D5D3CA] dark:border-[#3E3E38] text-[#1E1E1C] dark:text-[#ECEBE6] font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-[#FAF9F5] dark:hover:bg-[#2A2825] transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>manifest.json</span>
                  </a>

                  <a
                    href="/sw.js"
                    download="sw.js"
                    className="py-2.5 px-3 rounded-xl border border-[#D5D3CA] dark:border-[#3E3E38] text-[#1E1E1C] dark:text-[#ECEBE6] font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-[#FAF9F5] dark:hover:bg-[#2A2825] transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>sw.js</span>
                  </a>
                </div>

                <a
                  href={pwaBuilderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md transition-all active:scale-95"
                >
                  <ExternalLink className="w-4 h-4 text-[#FACC15]" />
                  <span>{isFr ? "Ouvrir PWABuilder pour générer l'APK" : 'Open PWABuilder to build APK'}</span>
                </a>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="w-full py-2.5 rounded-xl border border-[#D5D3CA] dark:border-[#3E3E38] text-[#44443F] dark:text-[#D5D3CA] font-semibold text-xs hover:bg-[#FAF7F0] dark:hover:bg-[#2A2825] transition-colors cursor-pointer"
            >
              {isFr ? 'Fermer' : 'Close'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};

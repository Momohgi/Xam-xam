import { SubjectTheme } from '../types/sheet';

export const SUBJECTS: SubjectTheme[] = [
  // --- COMPTABILITÉ (4 BRANCHES) ---
  {
    id: 0,
    nameFr: "Comptabilité Analytique",
    nameEn: "Cost & Analytical Accounting",
    group: "Comptabilité",
    badgeBg: "bg-amber-100 dark:bg-amber-950/60",
    badgeText: "text-amber-800 dark:text-amber-200",
    accentColor: "#B45309",
    accentBg: "bg-amber-700 hover:bg-amber-800 text-white",
    borderColor: "border-amber-200 dark:border-amber-900/50",
    lightCardBg: "bg-amber-50/60 dark:bg-amber-950/20",
    icon: "Receipt"
  },
  {
    id: 1,
    nameFr: "Analyse Financière",
    nameEn: "Financial Analysis",
    group: "Comptabilité",
    badgeBg: "bg-orange-100 dark:bg-orange-950/60",
    badgeText: "text-orange-800 dark:text-orange-200",
    accentColor: "#C2410C",
    accentBg: "bg-orange-700 hover:bg-orange-800 text-white",
    borderColor: "border-orange-200 dark:border-orange-900/50",
    lightCardBg: "bg-orange-50/60 dark:bg-orange-950/20",
    icon: "PieChart"
  },
  {
    id: 2,
    nameFr: "Comptabilité Générale (Opérations Usuelles)",
    nameEn: "General Accounting (Routine Operations)",
    group: "Comptabilité",
    badgeBg: "bg-yellow-100 dark:bg-yellow-950/60",
    badgeText: "text-yellow-800 dark:text-yellow-200",
    accentColor: "#A16207",
    accentBg: "bg-yellow-700 hover:bg-yellow-800 text-white",
    borderColor: "border-yellow-200 dark:border-yellow-900/50",
    lightCardBg: "bg-yellow-50/60 dark:bg-yellow-950/20",
    icon: "BookOpen"
  },
  {
    id: 3,
    nameFr: "Comptabilité Générale (TFE - Travaux de Fin d'Exercice)",
    nameEn: "General Accounting (Year-End Adjustments)",
    group: "Comptabilité",
    badgeBg: "bg-amber-100 dark:bg-amber-950/60",
    badgeText: "text-amber-900 dark:text-amber-100",
    accentColor: "#92400E",
    accentBg: "bg-amber-800 hover:bg-amber-900 text-white",
    borderColor: "border-amber-300 dark:border-amber-800",
    lightCardBg: "bg-amber-50/70 dark:bg-amber-950/30",
    icon: "CheckSquare"
  },

  // --- MATHÉMATIQUES (2 BRANCHES) ---
  {
    id: 4,
    nameFr: "Mathématiques Générales",
    nameEn: "General Mathematics",
    group: "Mathématiques",
    badgeBg: "bg-sky-100 dark:bg-sky-950/60",
    badgeText: "text-sky-800 dark:text-sky-200",
    accentColor: "#0369A1",
    accentBg: "bg-sky-700 hover:bg-sky-800 text-white",
    borderColor: "border-sky-200 dark:border-sky-900/50",
    lightCardBg: "bg-sky-50/60 dark:bg-sky-950/20",
    icon: "Divide"
  },
  {
    id: 5,
    nameFr: "Mathématiques Financières",
    nameEn: "Financial Mathematics",
    group: "Mathématiques",
    badgeBg: "bg-blue-100 dark:bg-blue-950/60",
    badgeText: "text-blue-800 dark:text-blue-200",
    accentColor: "#1D4ED8",
    accentBg: "bg-blue-700 hover:bg-blue-800 text-white",
    borderColor: "border-blue-200 dark:border-blue-900/50",
    lightCardBg: "bg-blue-50/60 dark:bg-blue-950/20",
    icon: "Calculator"
  },

  // --- LANGUES & LETTRES ---
  {
    id: 6,
    nameFr: "Français",
    nameEn: "French (Literature, Synthesis & Contraction)",
    group: "Langues & Lettres",
    badgeBg: "bg-indigo-100 dark:bg-indigo-950/60",
    badgeText: "text-indigo-800 dark:text-indigo-200",
    accentColor: "#4338CA",
    accentBg: "bg-indigo-700 hover:bg-indigo-800 text-white",
    borderColor: "border-indigo-200 dark:border-indigo-900/50",
    lightCardBg: "bg-indigo-50/60 dark:bg-indigo-950/20",
    icon: "Feather"
  },
  {
    id: 7,
    nameFr: "Anglais",
    nameEn: "English (Business & General)",
    group: "Langues & Lettres",
    badgeBg: "bg-cyan-100 dark:bg-cyan-950/60",
    badgeText: "text-cyan-800 dark:text-cyan-200",
    accentColor: "#0E7490",
    accentBg: "bg-cyan-700 hover:bg-cyan-800 text-white",
    borderColor: "border-cyan-200 dark:border-cyan-900/50",
    lightCardBg: "bg-cyan-50/60 dark:bg-cyan-950/20",
    icon: "Languages"
  },
  {
    id: 8,
    nameFr: "Espagnol",
    nameEn: "Spanish (Business & General)",
    group: "Langues & Lettres",
    badgeBg: "bg-red-100 dark:bg-red-950/60",
    badgeText: "text-red-800 dark:text-red-200",
    accentColor: "#B91C1C",
    accentBg: "bg-red-700 hover:bg-red-800 text-white",
    borderColor: "border-red-200 dark:border-red-900/50",
    lightCardBg: "bg-red-50/60 dark:bg-red-950/20",
    icon: "Globe"
  },

  // --- CMC (CONNAISSANCES DU MONDE CONTEMPORAIN - HISTOIRE & GÉO) ---
  {
    id: 9,
    nameFr: "CMC (Connaissances du Monde Contemporain - Histoire & Géo)",
    nameEn: "CMC (Contemporary World - History & Geography)",
    group: "Sciences Humaines & Société",
    badgeBg: "bg-amber-100 dark:bg-amber-950/60",
    badgeText: "text-amber-800 dark:text-amber-200",
    accentColor: "#B45309",
    accentBg: "bg-amber-700 hover:bg-amber-800 text-white",
    borderColor: "border-amber-200 dark:border-amber-900/50",
    lightCardBg: "bg-amber-50/60 dark:bg-amber-950/20",
    icon: "Landmark"
  },

  // --- EPS (ÉDUCATION PHYSIQUE ET SPORTIVE) ---
  {
    id: 10,
    nameFr: "EPS (Éducation Physique & Sportive)",
    nameEn: "Physical Education & Sports (EPS)",
    group: "Sport & Santé",
    badgeBg: "bg-emerald-100 dark:bg-emerald-950/60",
    badgeText: "text-emerald-800 dark:text-emerald-200",
    accentColor: "#059669",
    accentBg: "bg-emerald-700 hover:bg-emerald-800 text-white",
    borderColor: "border-emerald-200 dark:border-emerald-900/50",
    lightCardBg: "bg-emerald-50/60 dark:bg-emerald-950/20",
    icon: "Activity"
  },

  // --- PHILOSOPHIE ---
  {
    id: 11,
    nameFr: "Philosophie",
    nameEn: "Philosophy",
    group: "Sciences Humaines & Société",
    badgeBg: "bg-violet-100 dark:bg-violet-950/60",
    badgeText: "text-violet-800 dark:text-violet-200",
    accentColor: "#6D28D9",
    accentBg: "bg-violet-700 hover:bg-violet-800 text-white",
    borderColor: "border-violet-200 dark:border-violet-900/50",
    lightCardBg: "bg-violet-50/60 dark:bg-violet-950/20",
    icon: "Compass"
  },

  // --- ÉCONOMIE, DROIT & MANAGEMENT ---
  {
    id: 12,
    nameFr: "Économie & Marchés",
    nameEn: "Economics & Markets",
    group: "Sciences Humaines & Société",
    badgeBg: "bg-teal-100 dark:bg-teal-950/60",
    badgeText: "text-teal-800 dark:text-teal-200",
    accentColor: "#0D9488",
    accentBg: "bg-teal-700 hover:bg-teal-800 text-white",
    borderColor: "border-teal-200 dark:border-teal-900/50",
    lightCardBg: "bg-teal-50/60 dark:bg-teal-950/20",
    icon: "TrendingUp"
  },
  {
    id: 13,
    nameFr: "Droit & Qualification juridique",
    nameEn: "Law & Legal Studies",
    group: "Sciences Humaines & Société",
    badgeBg: "bg-rose-100 dark:bg-rose-950/60",
    badgeText: "text-rose-800 dark:text-rose-200",
    accentColor: "#9F1239",
    accentBg: "bg-rose-800 hover:bg-rose-900 text-white",
    borderColor: "border-rose-200 dark:border-rose-900/50",
    lightCardBg: "bg-rose-50/60 dark:bg-rose-950/20",
    icon: "Scale"
  },
  {
    id: 14,
    nameFr: "Management & Stratégie",
    nameEn: "Management & Strategy",
    group: "Commerce & Gestion",
    badgeBg: "bg-emerald-100 dark:bg-emerald-950/60",
    badgeText: "text-emerald-800 dark:text-emerald-200",
    accentColor: "#2F5D50",
    accentBg: "bg-[#2F5D50] hover:bg-[#254B40] text-white",
    borderColor: "border-emerald-200 dark:border-emerald-900/50",
    lightCardBg: "bg-emerald-50/60 dark:bg-emerald-950/20",
    icon: "Briefcase"
  },
  {
    id: 15,
    nameFr: "Autre discipline",
    nameEn: "Other Subject",
    group: "Général",
    badgeBg: "bg-stone-100 dark:bg-stone-800",
    badgeText: "text-stone-800 dark:text-stone-200",
    accentColor: "#44403C",
    accentBg: "bg-stone-800 hover:bg-stone-900 text-white",
    borderColor: "border-stone-300 dark:border-stone-700",
    lightCardBg: "bg-stone-100/50 dark:bg-stone-900/20",
    icon: "GraduationCap"
  }
];

export function getSubjectTheme(subjectId: number): SubjectTheme {
  return SUBJECTS.find((s) => s.id === subjectId) || SUBJECTS[0];
}

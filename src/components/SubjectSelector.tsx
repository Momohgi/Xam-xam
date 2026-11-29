import React, { useState } from 'react';
import { SUBJECTS } from '../data/subjectThemes';
import { SubjectTheme } from '../types/sheet';
import {
  Receipt,
  PieChart,
  BookOpen,
  CheckSquare,
  Divide,
  Calculator,
  Feather,
  Languages,
  Globe,
  Landmark,
  Activity,
  Compass,
  TrendingUp,
  Scale,
  Briefcase,
  GraduationCap
} from 'lucide-react';

interface SubjectSelectorProps {
  selectedId: number;
  onSelect: (id: number) => void;
  language: 'fr' | 'en';
}

const ICONS_MAP: Record<string, React.ElementType> = {
  Receipt,
  PieChart,
  BookOpen,
  CheckSquare,
  Divide,
  Calculator,
  Feather,
  Languages,
  Globe,
  Landmark,
  Activity,
  Compass,
  TrendingUp,
  Scale,
  Briefcase,
  GraduationCap
};

export const SubjectSelector: React.FC<SubjectSelectorProps> = ({
  selectedId,
  onSelect,
  language
}) => {
  const [selectedGroup, setSelectedGroup] = useState<string>('all');
  const isFr = language === 'fr';

  const groups = [
    { id: 'all', label: isFr ? 'Toutes les matières' : 'All subjects' },
    { id: 'Comptabilité', label: isFr ? 'Comptabilité (4 branches)' : 'Accounting (4 tracks)' },
    { id: 'Mathématiques', label: isFr ? 'Mathématiques (2 branches)' : 'Mathematics (2 tracks)' },
    { id: 'Langues & Lettres', label: isFr ? 'Langues & Lettres' : 'Languages & Letters' },
    { id: 'Sciences Humaines & Société', label: isFr ? 'CMC, Philo, Droit & Éco' : 'Humanities & Social Sciences' },
    { id: 'Sport & Santé', label: isFr ? 'EPS' : 'Physical Education' },
    { id: 'Commerce & Gestion', label: isFr ? 'Management' : 'Management' },
  ];

  const filteredSubjects = selectedGroup === 'all'
    ? SUBJECTS
    : SUBJECTS.filter((s) => s.group === selectedGroup);

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-semibold text-[#66665F] dark:text-[#A3A29B]">
        <span>{isFr ? "1. Choisis ta discipline d'étude :" : "1. Select your academic subject:"}</span>
        <span className="font-mono text-[11px] text-[#8C8B82]">
          {SUBJECTS.length} {isFr ? "matières & filières disponibles" : "available tracks"}
        </span>
      </div>

      {/* Quick Group Filters */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
        {groups.map((grp) => (
          <button
            key={grp.id}
            type="button"
            onClick={() => setSelectedGroup(grp.id)}
            className={`px-2.5 py-1 rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer ${
              selectedGroup === grp.id
                ? 'bg-[#1E1E1C] text-white dark:bg-white dark:text-black font-semibold shadow-xs'
                : 'bg-[#FAF9F5] dark:bg-[#1A1A18] text-[#66665F] hover:text-[#1E1E1C] border border-[#D5D3CA] dark:border-[#3E3E38]'
            }`}
          >
            {grp.label}
          </button>
        ))}
      </div>

      {/* Subjects Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
        {filteredSubjects.map((sub: SubjectTheme) => {
          const isSelected = selectedId === sub.id;
          const IconComponent = ICONS_MAP[sub.icon] || GraduationCap;

          return (
            <button
              key={sub.id}
              type="button"
              onClick={() => onSelect(sub.id)}
              className={`p-3 rounded-xl border text-left transition-all duration-200 relative overflow-hidden flex flex-col justify-between min-h-[108px] group cursor-pointer ${
                isSelected
                  ? `${sub.borderColor} ${sub.lightCardBg} shadow-sm ring-2 ring-offset-1`
                  : 'border-[#E7E5DC] dark:border-[#2D2D29] bg-white dark:bg-[#22221F] hover:border-[#D5D3CA] dark:hover:border-[#3E3E38]'
              }`}
              style={{
                outlineColor: isSelected ? sub.accentColor : 'transparent'
              }}
            >
              <div className="flex items-center justify-between w-full">
                <span
                  className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors"
                  style={{
                    backgroundColor: isSelected ? sub.accentColor : '#F1EFEA',
                    color: isSelected ? '#FFFFFF' : sub.accentColor
                  }}
                >
                  <IconComponent className="w-4 h-4" />
                </span>
                <span className="text-[10px] font-mono text-[#8C8B82] dark:text-[#908F87] truncate max-w-[90px]">
                  {sub.group}
                </span>
              </div>

              <div>
                <p className={`text-xs font-semibold leading-snug line-clamp-2 ${
                  isSelected ? 'text-[#1E1E1C] dark:text-white font-bold' : 'text-[#3E3E38] dark:text-[#D5D3CA]'
                }`}>
                  {isFr ? sub.nameFr : sub.nameEn}
                </p>
              </div>

              {isSelected && (
                <div
                  className="absolute bottom-0 left-0 right-0 h-1"
                  style={{ backgroundColor: sub.accentColor }}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

import React from 'react';

interface LiquidWaveCardProps {
  title: string;
  subtitle?: string;
  transcript?: string;
  isActive?: boolean;
  compact?: boolean;
  children?: React.ReactNode;
}

const WAVE_BAR_HEIGHTS = [
  16, 26, 40, 24, 14, 30, 48, 34, 18, 28, 44, 32, 16, 28, 46, 34, 20, 32, 42, 26, 16, 28, 38, 22,
  14,
];

export const LiquidWaveCard: React.FC<LiquidWaveCardProps> = ({
  title,
  subtitle,
  transcript,
  isActive = false,
  compact = false,
  children,
}) => {
  return (
    <div
      className={`liquid-glass-wave-card rounded-[26px] ${
        compact ? 'p-3.5 space-y-2.5' : 'p-4 sm:p-5 space-y-3.5'
      } transition-all`}
    >
      {/* Clean Unboxed Header Metadata */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0 font-semibold text-[#181A1F] dark:text-white">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              isActive
                ? 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.75)]'
                : 'bg-[#166534]/55 dark:bg-emerald-400/60'
            }`}
          />
          <span className="truncate">{title}</span>
        </div>
        {subtitle && (
          <span className="text-[11px] font-medium text-[#2F333A] dark:text-white/80 tabular-nums shrink-0 truncate max-w-[160px]">
            {subtitle}
          </span>
        )}
      </div>

      {/* Luminous Frosted White Waveform Bars (inspired by Apple Liquid Glass card) */}
      <div
        className={`flex items-center justify-center gap-[3px] sm:gap-1 ${
          compact ? 'h-9' : 'h-14'
        } px-1 select-none`}
        aria-hidden="true"
      >
        {WAVE_BAR_HEIGHTS.map((height, idx) => {
          const scaledHeight = compact ? Math.max(8, Math.round(height * 0.66)) : height;
          return (
            <span
              key={idx}
              className={`w-[3px] sm:w-[3.5px] rounded-full bg-white/95 dark:bg-white/90 shadow-[0_2px_10px_rgba(255,255,255,0.45)] transition-transform duration-300 ${
                isActive ? 'liquid-wave-bar-active' : 'opacity-80'
              }`}
              style={{
                height: `${scaledHeight}px`,
                animationDelay: isActive ? `${(idx % 7) * 0.11}s` : undefined,
              }}
            />
          );
        })}
      </div>

      {/* Quote / Spoken Transcript */}
      {transcript && (
        <p
          className={`text-xs sm:text-[13px] font-medium text-[#181A1F] dark:text-white/95 leading-relaxed ${
            compact ? 'line-clamp-3' : ''
          }`}
        >
          « {transcript} »
        </p>
      )}

      {children && <div className="pt-0.5">{children}</div>}
    </div>
  );
};

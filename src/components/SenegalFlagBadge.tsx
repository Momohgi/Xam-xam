import React from 'react';

interface SenegalFlagProps {
  className?: string;
  width?: number;
  height?: number;
}

/**
 * Authentic Flag of Senegal.
 * Three equal vertical bands: Green (#166534), Yellow (#EAB308), Red (#DC2626)
 * with a green five-pointed star in the center of the yellow band.
 */
export const SenegalFlagBadge: React.FC<SenegalFlagProps> = ({
  className = 'w-6 h-4',
  width,
  height,
}) => {
  return (
    <svg
      viewBox="0 0 36 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`rounded-[2px] shadow-xs border border-black/10 shrink-0 ${className}`}
      width={width}
      height={height}
      role="img"
      aria-label="Drapeau du Sénégal"
    >
      {/* Green Band (Left) */}
      <rect x="0" y="0" width="12" height="24" fill="#166534" />

      {/* Yellow Band (Center) */}
      <rect x="12" y="0" width="12" height="24" fill="#FACC15" />

      {/* Red Band (Right) */}
      <rect x="24" y="0" width="12" height="24" fill="#DC2626" />

      {/* Green Five-Pointed Star in the center of the Yellow Band */}
      <polygon
        points="18,7 19.35,10.6 23.2,10.75 20.15,13.1 21.25,16.8 18,14.6 14.75,16.8 15.85,13.1 12.8,10.75 16.65,10.6"
        fill="#166534"
      />
    </svg>
  );
};

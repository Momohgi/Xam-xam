import React from 'react';

interface LionHeadIconProps {
  className?: string;
  size?: number;
  strokeColor?: string;
  fillColor?: string;
}

/**
 * Stylized Lion of Teranga (Gaindé) emblem.
 * Refined, geometric heraldic vector — not hyper-realistic, elegant and academic.
 */
export const LionHeadIcon: React.FC<LionHeadIconProps> = ({
  className = 'w-5 h-5',
  size,
  strokeColor = 'currentColor',
}) => {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      width={size}
      height={size}
      stroke={strokeColor}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-label="Lion de la Teranga (Gaindé)"
    >
      {/* Crown / Top Mane Crest */}
      <path d="M24 4L28 10L35 8L34 15L41 17L37 23L42 28L35 30L36 37L29 35L26 41L24 38L22 41L19 35L12 37L13 30L6 28L11 23L7 17L14 15L13 8L20 10L24 4Z" fill="currentColor" fillOpacity="0.12" />
      
      {/* Ears */}
      <path d="M16 14C14 10 17 8 20 10" />
      <path d="M32 14C34 10 31 8 28 10" />

      {/* Outer Head Contour */}
      <path d="M18 17C18 17 21 16 24 16C27 16 30 17 30 17C32 20 32 25 32 28C32 33 28 37 24 37C20 37 16 33 16 28C16 25 16 20 18 17Z" />

      {/* Eyes (Stylized noble slant) */}
      <path d="M20 22L22 23" strokeWidth="2.5" />
      <path d="M28 22L26 23" strokeWidth="2.5" />

      {/* Forehead Bridge & Eyebrows */}
      <path d="M22 20L24 18L26 20" />
      <path d="M24 18V26" />

      {/* Muzzle / Nose */}
      <path d="M22 26H26L24 28.5L22 26Z" fill="currentColor" fillOpacity="0.4" />

      {/* Whiskers / Mouth */}
      <path d="M24 28.5V31" />
      <path d="M21 31C22.5 32.5 24 31 24 31C24 31 25.5 32.5 27 31" />
      
      {/* Chin Tuft */}
      <path d="M23 34H25" />

      {/* Cheek Accent Flares */}
      <path d="M14 26L10 27" strokeWidth="1.5" />
      <path d="M14 29L11 31" strokeWidth="1.5" />
      <path d="M34 26L38 27" strokeWidth="1.5" />
      <path d="M34 29L37 31" strokeWidth="1.5" />
    </svg>
  );
};

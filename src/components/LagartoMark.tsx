import React from 'react';

interface LagartoMarkProps {
  className?: string;
}

export const LagartoMark: React.FC<LagartoMarkProps> = ({ className = 'w-7 h-7' }) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="60" height="60" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <g fill="currentColor" stroke="currentColor" strokeLinecap="square" strokeLinejoin="miter">
        <path
          d="M32 11 L37 18 L35 24 L35.5 36 L33.5 43 C33 47 35.5 50 40 51.5 C35 54 29.5 52 28.8 45.5 L28.5 36 L29 24 L27 18 Z"
          stroke="none"
        />
        <path d="M29 25 L21 22 L18 17.5 M21 22 L16.5 23" fill="none" strokeWidth="2.4" />
        <path d="M35 25 L43 22 L46 17.5 M43 22 L47.5 23" fill="none" strokeWidth="2.4" />
        <path d="M29 36 L21 39 L18 44 M21 39 L16.5 38.5" fill="none" strokeWidth="2.4" />
        <path d="M35 36 L43 39 L46 44 M43 39 L47.5 38.5" fill="none" strokeWidth="2.4" />
      </g>
    </svg>
  );
};

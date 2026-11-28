import React from 'react';

/** Flag of Türkiye as SVG (Windows Chrome renders no flag emoji). Standard construction on a 1200×800 grid. */
export const TurkishFlag: React.FC<{ height: number }> = ({ height }) => (
  <svg width={(height * 3) / 2} height={height} viewBox="0 0 1200 800" style={{ borderRadius: height * 0.12, display: 'block' }}>
    <rect width="1200" height="800" fill="#E30A17" />
    <circle cx="425" cy="400" r="200" fill="#FFFFFF" />
    <circle cx="475" cy="400" r="160" fill="#E30A17" />
    <polygon fill="#FFFFFF" points="583.334,400 764.235,458.779 652.431,304.894 652.431,495.106 764.235,341.221" />
  </svg>
);

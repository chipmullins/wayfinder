import { memo } from "react";

export const Wash = memo(() => (
  <svg className="wash" aria-hidden="true" viewBox="0 0 1440 460" preserveAspectRatio="xMidYMin slice">
    <defs>
      <filter id="wash-edge" x="-30%" y="-30%" width="160%" height="160%">
        <feTurbulence type="fractalNoise" baseFrequency="0.011" numOctaves="4" seed="7" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="70" xChannelSelector="R" yChannelSelector="G" result="d" />
        <feGaussianBlur in="d" stdDeviation="1.6" />
      </filter>
      <filter id="wash-soft" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="22" />
      </filter>
      <filter id="wash-drop" x="-50%" y="-50%" width="200%" height="200%">
        <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="3" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="8" />
      </filter>
      <linearGradient id="wash-fade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0.5" stopColor="#F6F0E4" stopOpacity="0" />
        <stop offset="1" stopColor="#F6F0E4" />
      </linearGradient>
    </defs>
    <g filter="url(#wash-soft)" opacity="0.5">
      <ellipse cx="1230" cy="70" rx="300" ry="140" fill="#D9846B" />
      <ellipse cx="1390" cy="230" rx="180" ry="120" fill="#8DB7C6" />
      <ellipse cx="120" cy="40" rx="240" ry="90" fill="#E8C07D" />
    </g>
    <g filter="url(#wash-edge)">
      <ellipse cx="1250" cy="60" rx="260" ry="118" fill="#C8553D" opacity="0.26" />
      <ellipse cx="1250" cy="60" rx="260" ry="118" fill="none" stroke="#A8402B" strokeWidth="3" opacity="0.22" />
      <ellipse cx="1060" cy="150" rx="220" ry="86" fill="#E0A458" opacity="0.3" />
      <ellipse cx="1385" cy="215" rx="160" ry="110" fill="#6A9FB5" opacity="0.3" />
      <ellipse cx="1385" cy="215" rx="160" ry="110" fill="none" stroke="#4E8299" strokeWidth="3" opacity="0.25" />
      <ellipse cx="870" cy="34" rx="130" ry="50" fill="#8E6C8A" opacity="0.18" />
      <ellipse cx="90" cy="36" rx="210" ry="78" fill="#E0A458" opacity="0.24" />
      <ellipse cx="250" cy="120" rx="120" ry="56" fill="#6A9FB5" opacity="0.15" />
    </g>
    <g filter="url(#wash-drop)" opacity="0.4">
      <g fill="#A8402B">
        <circle cx="960" cy="230" r="5" />
        <circle cx="985" cy="252" r="2.5" />
        <circle cx="1010" cy="214" r="3.5" />
      </g>
      <g fill="#4E8299">
        <circle cx="1270" cy="300" r="4" />
        <circle cx="1300" cy="322" r="2" />
        <circle cx="1238" cy="330" r="2.5" />
      </g>
    </g>
    <rect width="1440" height="460" fill="url(#wash-fade)" />
  </svg>
));

export const Landscape = memo(() => (
  <svg className="landscape" aria-hidden="true" viewBox="0 0 820 900" preserveAspectRatio="xMidYMax slice">
    <defs>
      <filter id="land-edge" x="-30%" y="-30%" width="160%" height="160%">
        <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="4" seed="11" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="60" xChannelSelector="R" yChannelSelector="G" result="d" />
        <feGaussianBlur in="d" stdDeviation="1.4" />
      </filter>
      <filter id="land-soft" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="24" />
      </filter>
    </defs>
    <g filter="url(#land-soft)" opacity="0.45">
      <ellipse cx="660" cy="120" rx="260" ry="170" fill="#E8C07D" />
      <ellipse cx="400" cy="860" rx="520" ry="140" fill="#8DB7C6" />
    </g>
    <g filter="url(#land-edge)">
      <ellipse cx="650" cy="130" rx="210" ry="140" fill="#E0A458" opacity="0.3" />
      <ellipse cx="770" cy="40" rx="200" ry="90" fill="#C8553D" opacity="0.24" />
      <ellipse cx="770" cy="40" rx="200" ry="90" fill="none" stroke="#A8402B" strokeWidth="3" opacity="0.2" />
      <path
        d="M-60 760 L110 700 L200 735 L320 690 L440 740 L560 698 L690 745 L880 705 V960 H-60Z"
        fill="#8E6C8A"
        opacity="0.22"
      />
      <path d="M-60 800 C150 750 300 790 420 770 S700 750 880 800 V960 H-60Z" fill="#6A9FB5" opacity="0.34" />
      <path d="M-60 855 C200 815 400 862 560 836 S760 845 880 835 V960 H-60Z" fill="#4E7F68" opacity="0.3" />
    </g>
  </svg>
));

export const Brushstroke = memo(() => (
  <svg className="brushstroke" aria-hidden="true" width="300" height="16" viewBox="0 0 300 16">
    <defs>
      <filter id="brush" x="-10%" y="-80%" width="120%" height="260%">
        <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="3" seed="5" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="7" />
      </filter>
    </defs>
    <path d="M4 9C60 3 140 4 296 7L292 11C180 10 90 12 6 13Z" fill="#C8553D" opacity="0.55" filter="url(#brush)" />
  </svg>
));

/** An M made of compass needles, with north picked out in gold. */
export const Logo = () => (
  <span className="logo">
    <svg width="38" height="38" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M14 10 22 36 6 62 5 36Z" fill="#8e2a1e" />
      <path d="M14 10 22 36 6 62Z" fill="#c8553d" />
      <path d="M14 10 32 40 32 62 22 36Z" fill="#8e2a1e" />
      <path d="M50 10 42 36 58 62 59 36Z" fill="#8e2a1e" />
      <path d="M50 10 42 36 58 62Z" fill="#c8553d" />
      <path d="M50 10 32 40 32 62 42 36Z" fill="#8e2a1e" />
      <path d="M32 2 39 20 32 36 25 20Z" fill="#e0a458" />
      <path d="M32 2 39 20 32 36Z" fill="#a8690f" />
    </svg>
    <span>
      Mistlog <small>for Guild Wars 2</small>
    </span>
  </span>
);

/** A compass being painted while its needle looks for north. */
export const Loading = () => (
  <div className="loading" role="status">
    <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true">
      <circle className="loading-track" cx="36" cy="36" r="29" />
      <circle className="loading-paint" cx="36" cy="36" r="29" pathLength="100" />
      <g className="loading-needle">
        <path d="M36 13 43 36H29Z" fill="#e0a458" />
        <path d="M36 13 43 36H36Z" fill="#a8690f" />
        <path d="M36 59 43 36H29Z" fill="#c8553d" />
        <path d="M36 59 43 36H36Z" fill="#8e2a1e" />
      </g>
    </svg>
    <span>Loading</span>
  </div>
);

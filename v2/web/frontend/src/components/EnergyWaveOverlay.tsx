/**
 * Subtle flowing turquoise-to-gold energy wave along the hero horizon.
 * Pure CSS stroke animation, automatically paused under prefers-reduced-motion.
 */
export function EnergyWaveOverlay() {
  return (
    <svg
      className="hl-energy-wave-svg"
      viewBox="0 0 1440 120"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="hlEnergyWaveGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#22B8CF" stopOpacity="0" />
          <stop offset="32%" stopColor="#22B8CF" stopOpacity="0.6" />
          <stop offset="68%" stopColor="#67E8F9" stopOpacity="0.68" />
          <stop offset="86%" stopColor="#FFD45A" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#FFD45A" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        d="M0 92 C 220 96, 360 52, 540 64 C 720 76, 840 108, 1020 62 C 1160 28, 1300 72, 1440 54"
        fill="none"
        stroke="url(#hlEnergyWaveGrad)"
        strokeWidth="2.2"
        className="hl-energy-wave-path"
      />
      <path
        d="M0 102 C 260 88, 420 72, 620 82 C 800 92, 960 44, 1180 68 C 1290 80, 1370 68, 1440 62"
        fill="none"
        stroke="url(#hlEnergyWaveGrad)"
        strokeWidth="1.2"
        opacity="0.55"
        className="hl-energy-wave-path hl-energy-wave-path-secondary"
      />
    </svg>
  );
}

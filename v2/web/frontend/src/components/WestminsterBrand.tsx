import React from "react";

interface RoyalSpireLogoProps {
  size?: number;
  className?: string;
}

/**
 * Approved Mark A — Royal Spire Monogram
 * Minimal architectural Elizabeth Tower emblem with midnight (12:00) dial and Thames meridian line.
 */
export function RoyalSpireLogo({ size = 32, className }: RoyalSpireLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Spire Apex */}
      <path d="M20 2.5L22.2 10H17.8L20 2.5Z" fill="#EDBE70" />
      <line x1="20" y1="1.2" x2="20" y2="3.5" stroke="#EDBE70" strokeWidth="1.2" strokeLinecap="round" />
      {/* Crown Belfry */}
      <path d="M16.2 10H23.8L25.4 14H14.6L16.2 10Z" stroke="#EDBE70" strokeWidth="1.2" fill="#101D33" />
      {/* Clock Stage */}
      <rect x="13.5" y="14" width="13" height="11.5" rx="1" stroke="#EDBE70" strokeWidth="1.3" fill="#101D33" />
      {/* Illuminated Midnight Dial (12:00) */}
      <circle cx="20" cy="19.75" r="3.9" fill="#070E1A" stroke="#EDBE70" strokeWidth="1.15" />
      <line x1="20" y1="19.75" x2="20" y2="16.9" stroke="#F5F0E7" strokeWidth="1.15" strokeLinecap="round" />
      <circle cx="20" cy="19.75" r="0.85" fill="#EDBE70" />
      {/* Vertical Fluted Shaft */}
      <rect x="15" y="25.5" width="10" height="10.5" stroke="#EDBE70" strokeWidth="1.2" fill="#101D33" />
      <line x1="18.2" y1="27.2" x2="18.2" y2="34.5" stroke="#79C9F2" strokeOpacity="0.72" strokeWidth="0.9" />
      <line x1="21.8" y1="27.2" x2="21.8" y2="34.5" stroke="#79C9F2" strokeOpacity="0.72" strokeWidth="0.9" />
      {/* Horizon Meridian Rule */}
      <line x1="6" y1="36.5" x2="34" y2="36.5" stroke="#EDBE70" strokeOpacity="0.58" strokeWidth="1.15" strokeLinecap="round" />
    </svg>
  );
}

interface EditorialPageHeaderProps {
  eyebrow: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  rightSlot?: React.ReactNode;
  metaPills?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

/**
 * Approved Refinement C — Restrained Editorial Narrative Header
 * Consistent eyebrow + Cormorant Garamond heading + concise scientific introduction across all workspaces.
 */
export function EditorialPageHeader({
  eyebrow,
  title,
  subtitle,
  rightSlot,
  metaPills,
  compact = false,
  className = ""
}: EditorialPageHeaderProps) {
  return (
    <header className={`editorial-header${compact ? " editorial-header-compact" : ""}${className ? ` ${className}` : ""}`}>
      <div className="editorial-header-main">
        <div className="editorial-eyebrow-row">
          <span className="editorial-eyebrow-rule" aria-hidden="true" />
          <span className="editorial-eyebrow">{eyebrow}</span>
        </div>
        <h1 className="editorial-title">{title}</h1>
        {subtitle && <p className="editorial-subtitle">{subtitle}</p>}
      </div>
      {rightSlot && <div className="editorial-header-right">{rightSlot}</div>}
      {metaPills && <div className="editorial-header-meta">{metaPills}</div>}
    </header>
  );
}

import React, { useState } from "react";
import { BRAND_ASSETS, HERO_BACKGROUNDS, HeroVariant } from "../utils/uiAssets";
import { EnergyWaveOverlay } from "./EnergyWaveOverlay";

interface RoyalSpireLogoProps {
  size?: number;
  className?: string;
}

/**
 * Hindcast London brand symbol powered by the official SVG asset.
 */
export function RoyalSpireLogo({ size = 32, className }: RoyalSpireLogoProps) {
  return (
    <img
      src={BRAND_ASSETS.symbol}
      alt=""
      width={size}
      height={size}
      aria-hidden="true"
      className={className}
      style={{ width: size, height: size, objectFit: "contain" }}
    />
  );
}

interface EditorialPageHeaderProps {
  eyebrow: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  rightSlot?: React.ReactNode;
  actions?: React.ReactNode;
  metaPills?: React.ReactNode;
  compact?: boolean;
  heroVariant?: HeroVariant;
  className?: string;
}

/**
 * Full-width Cinematic London Hero Banner — ZERO Cropping Architecture.
 * Uses object-fit: contain anchored right on a complementary deep midnight navy (#031725) canvas
 * with seamless left-edge alpha blending, so every landmark (Big Ben spire, streetlamp, London Eye,
 * terraced houses, meridian plate) remains 100% uncropped across desktop, tablet, and mobile.
 */
export function EditorialPageHeader({
  eyebrow,
  title,
  subtitle,
  rightSlot,
  actions,
  metaPills,
  compact = false,
  heroVariant = "overview",
  className = ""
}: EditorialPageHeaderProps) {
  const bgUrl = HERO_BACKGROUNDS[heroVariant];
  const [imgError, setImgError] = useState(false);

  return (
    <header
      className={`editorial-header editorial-header-cinematic editorial-hero-${heroVariant}${
        compact ? " editorial-header-compact" : ""
      }${className ? ` ${className}` : ""}`}
    >
      {!imgError && (
        <div className="editorial-hero-media" aria-hidden="true">
          <img
            src={bgUrl}
            alt=""
            loading="eager"
            decoding="async"
            className="editorial-hero-img"
            onError={() => setImgError(true)}
          />
        </div>
      )}
      <div className="editorial-hero-overlay" aria-hidden="true" />
      <EnergyWaveOverlay />
      <div className="editorial-hero-accent-line" aria-hidden="true" />

      <div className="editorial-header-top">
        <div className="editorial-header-main">
          <div className="editorial-eyebrow-row hl-stagger-1">
            <span className="editorial-eyebrow-rule" aria-hidden="true" />
            <span className="editorial-eyebrow">{eyebrow}</span>
          </div>
          <h1 className="editorial-title hl-stagger-2">{title}</h1>
          {subtitle && <p className="editorial-subtitle hl-stagger-3">{subtitle}</p>}
          {actions && <div className="editorial-header-actions hl-stagger-4">{actions}</div>}
        </div>
        {rightSlot && <div className="editorial-header-right hl-stagger-3">{rightSlot}</div>}
      </div>

      {metaPills && <div className="editorial-header-meta hl-stagger-4">{metaPills}</div>}
    </header>
  );
}

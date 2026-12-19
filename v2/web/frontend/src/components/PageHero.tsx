import React, { useEffect, useState } from "react";
import { useTheme } from "../context/ThemeContext";
import { getHeroBackground, HeroVariant } from "../utils/uiAssets";

export interface PageHeroProps {
  eyebrow: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  rightSlot?: React.ReactNode;
  actions?: React.ReactNode;
  metaPills?: React.ReactNode;
  extraContent?: React.ReactNode;
  heroVariant?: HeroVariant;
  titleId?: string;
  className?: string;
}

/**
 * Global unified PageHero component shared across every route in Hindcast London.
 * Guarantees identical hero dimensions, full-bleed integrated London artwork
 * (Light & Dark variants), editorial Instrument Serif typography, and smooth entrance motion.
 */
export function PageHero({
  eyebrow,
  title,
  subtitle,
  rightSlot,
  actions,
  metaPills,
  extraContent,
  heroVariant = "overview",
  titleId,
  className = ""
}: PageHeroProps) {
  const { theme } = useTheme();
  const bgUrl = getHeroBackground(heroVariant, theme);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [bgUrl]);

  return (
    <header
      className={`hl-page-hero hl-page-hero--${heroVariant}${className ? ` ${className}` : ""}`}
      aria-labelledby={titleId}
    >
      {!imgError && (
        <img
          key={`hero-bg-${heroVariant}-${theme}`}
          src={bgUrl}
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="async"
          className="hl-page-hero__bg"
          onError={() => setImgError(true)}
        />
      )}
      <div className="hl-page-hero__scrim" aria-hidden="true" />
      <div className="hl-page-hero__accent" aria-hidden="true" />

      <div className="hl-page-hero__inner">
        <div className="hl-page-hero__top">
          <div className="hl-page-hero__main">
            <div className="hl-page-hero__eyebrow-row hl-stagger-1">
              <span className="hl-page-hero__eyebrow-rule" aria-hidden="true" />
              <span className="hl-page-hero__eyebrow">{eyebrow}</span>
            </div>
            <h1 id={titleId} className="hl-page-hero__title hl-stagger-2">
              {title}
            </h1>
            {subtitle && <p className="hl-page-hero__subtitle hl-stagger-3">{subtitle}</p>}
            {extraContent && <div className="hl-page-hero__extra hl-stagger-3">{extraContent}</div>}
            {actions && <div className="hl-page-hero__actions hl-stagger-4">{actions}</div>}
          </div>

          {rightSlot && <div className="hl-page-hero__right hl-stagger-3">{rightSlot}</div>}
        </div>

        {metaPills && <div className="hl-page-hero__meta hl-stagger-4">{metaPills}</div>}
      </div>
    </header>
  );
}

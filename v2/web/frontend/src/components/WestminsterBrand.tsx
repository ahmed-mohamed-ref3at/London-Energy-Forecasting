import React from "react";
import { useTheme } from "../context/ThemeContext";
import { BRAND_ASSETS, getBrandLogo, HeroVariant, ThemeAssetMode } from "../utils/uiAssets";
import { PageHero } from "./PageHero";

interface RoyalSpireLogoProps {
  size?: number;
  className?: string;
}

/**
 * Hindcast London standalone London symbol powered by the official favicon SVG asset.
 */
export function RoyalSpireLogo({ size = 32, className }: RoyalSpireLogoProps) {
  return (
    <img
      src={BRAND_ASSETS.symbol}
      alt=""
      width={size}
      height={size}
      aria-hidden="true"
      className={`brand-symbol-img${className ? ` ${className}` : ""}`}
      style={{ width: size, height: size, objectFit: "contain" }}
    />
  );
}

interface BrandLogoProps {
  height?: number;
  compact?: boolean;
  themeOverride?: ThemeAssetMode;
  className?: string;
}

/**
 * Official Hindcast London theme-aware full logo (or compact symbol),
 * automatically switching between Light and Dark variants via ThemeContext.
 */
export function BrandLogo({ height = 46, compact = false, themeOverride, className }: BrandLogoProps) {
  const { theme } = useTheme();
  const activeTheme = themeOverride ?? theme;

  if (compact) {
    return <RoyalSpireLogo size={height} className={className} />;
  }
  return (
    <img
      key={activeTheme}
      src={getBrandLogo(activeTheme)}
      alt="Hindcast London — Historical Energy Forecasting"
      height={height}
      draggable={false}
      className={`brand-logo-img${className ? ` ${className}` : ""}`}
      style={{ height, width: "auto", objectFit: "contain" }}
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
 * Canonical wrapper around PageHero so every analytical workspace shares
 * identical hero dimensions, full-bleed London imagery, and editorial hierarchy.
 */
export function EditorialPageHeader({
  eyebrow,
  title,
  subtitle,
  rightSlot,
  actions,
  metaPills,
  heroVariant = "overview",
  className = ""
}: EditorialPageHeaderProps) {
  return (
    <PageHero
      eyebrow={eyebrow}
      title={title}
      subtitle={subtitle}
      rightSlot={rightSlot}
      actions={actions}
      metaPills={metaPills}
      heroVariant={heroVariant}
      className={className}
    />
  );
}

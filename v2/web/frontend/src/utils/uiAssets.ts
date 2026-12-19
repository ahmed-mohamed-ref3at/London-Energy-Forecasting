import hindcastLogoLightUrl from "@ui-assets/branding/hindcast-london-logo-light.svg";
import hindcastLogoDarkUrl from "@ui-assets/branding/hindcast-london-logo-dark.svg";

import londonMidnightGlowDarkUrl from "@ui-assets/backgrounds/london-midnight-glow.webp";
import londonMidnightGlowLightUrl from "@ui-assets/backgrounds/london-midnight-glow-light.webp";
import londonEnergySkylineDarkUrl from "@ui-assets/backgrounds/london-energy-skyline.webp";
import londonEnergySkylineLightUrl from "@ui-assets/backgrounds/london-energy-skyline-light.webp";
import londonEnergyWavesDarkUrl from "@ui-assets/backgrounds/london-energy-waves.webp";
import londonEnergyWavesLightUrl from "@ui-assets/backgrounds/london-energy-waves-light.webp";

export type ThemeAssetMode = "light" | "dark";

export const BRAND_ASSETS = {
  logoLight: hindcastLogoLightUrl,
  logoDark: hindcastLogoDarkUrl,
  logo: hindcastLogoDarkUrl,
  symbol: "/favicon.svg"
} as const;

export function getBrandLogo(theme: ThemeAssetMode): string {
  return theme === "light" ? BRAND_ASSETS.logoLight : BRAND_ASSETS.logoDark;
}

export interface ThemeBackgroundPair {
  dark: string;
  light: string;
}

export const BACKGROUND_PAIRS = {
  midnightGlow: {
    dark: londonMidnightGlowDarkUrl,
    light: londonMidnightGlowLightUrl
  },
  energySkyline: {
    dark: londonEnergySkylineDarkUrl,
    light: londonEnergySkylineLightUrl
  },
  skylineBanner: {
    dark: londonEnergySkylineDarkUrl,
    light: londonEnergySkylineLightUrl
  },
  energyWaves: {
    dark: londonEnergyWavesDarkUrl,
    light: londonEnergyWavesLightUrl
  }
} as const satisfies Record<string, ThemeBackgroundPair>;

/**
 * Official Hindcast London Theme-Aware Hero & Section Backgrounds:
 * - landing (/advanced): London terraced houses + Big Ben + London Eye (london-midnight-glow)
 * - planner (/): Atmospheric energy waves (london-energy-waves)
 * - plannerBanner (AI-suggested hours): Moonlit London Eye & Big Ben (london-energy-skyline)
 * - performance (/performance): Panoramic Westminster skyline (london-skyline-banner)
 * - overview, methodology, contributors: Panoramic Westminster skyline (london-skyline-banner)
 * - analytics, forecast, models, xai, engineering: Westminster energy waves (london-energy-waves)
 */
export const HERO_BACKGROUND_PAIRS = {
  landing: BACKGROUND_PAIRS.midnightGlow,
  internal: BACKGROUND_PAIRS.energyWaves,
  overview: BACKGROUND_PAIRS.skylineBanner,
  analytics: BACKGROUND_PAIRS.energyWaves,
  forecast: BACKGROUND_PAIRS.energyWaves,
  models: BACKGROUND_PAIRS.energyWaves,
  xai: BACKGROUND_PAIRS.energyWaves,
  engineering: BACKGROUND_PAIRS.energyWaves,
  methodology: BACKGROUND_PAIRS.skylineBanner,
  contributors: BACKGROUND_PAIRS.skylineBanner,
  planner: BACKGROUND_PAIRS.energyWaves,
  plannerBanner: BACKGROUND_PAIRS.energySkyline,
  performance: BACKGROUND_PAIRS.skylineBanner
} as const satisfies Record<string, ThemeBackgroundPair>;

export type HeroVariant = keyof typeof HERO_BACKGROUND_PAIRS;

export function getHeroBackground(variant: HeroVariant, theme: ThemeAssetMode): string {
  return HERO_BACKGROUND_PAIRS[variant][theme];
}

// Backward-compatible dark-default lookup map
export const HERO_BACKGROUNDS: Record<HeroVariant, string> = {
  landing: HERO_BACKGROUND_PAIRS.landing.dark,
  internal: HERO_BACKGROUND_PAIRS.internal.dark,
  overview: HERO_BACKGROUND_PAIRS.overview.dark,
  analytics: HERO_BACKGROUND_PAIRS.analytics.dark,
  forecast: HERO_BACKGROUND_PAIRS.forecast.dark,
  models: HERO_BACKGROUND_PAIRS.models.dark,
  xai: HERO_BACKGROUND_PAIRS.xai.dark,
  engineering: HERO_BACKGROUND_PAIRS.engineering.dark,
  methodology: HERO_BACKGROUND_PAIRS.methodology.dark,
  contributors: HERO_BACKGROUND_PAIRS.contributors.dark,
  planner: HERO_BACKGROUND_PAIRS.planner.dark,
  plannerBanner: HERO_BACKGROUND_PAIRS.plannerBanner.dark,
  performance: HERO_BACKGROUND_PAIRS.performance.dark
};

export type UiIconName =
  | "analytics"
  | "analytics_nav"
  | "arrow_right"
  | "big_ben"
  | "bolt"
  | "book"
  | "brain"
  | "bridge"
  | "bronze"
  | "building"
  | "calendar"
  | "calendar_clock"
  | "campaign"
  | "chart_area"
  | "chart_bar"
  | "chart_bars"
  | "chart_line"
  | "check_circle"
  | "chevron_down"
  | "clock"
  | "clock_history"
  | "close"
  | "cloud"
  | "cloud_rain"
  | "code"
  | "compare"
  | "database"
  | "data_nav"
  | "document"
  | "electricity_house"
  | "energy_wave"
  | "export"
  | "external_link"
  | "eye"
  | "filter"
  | "flask"
  | "flower"
  | "forecast_nav"
  | "gauge"
  | "gear"
  | "gold_stage"
  | "help"
  | "home_energy"
  | "home_nav"
  | "home_smart"
  | "hourglass"
  | "house"
  | "households"
  | "info"
  | "insight"
  | "layers"
  | "leaf"
  | "lightbulb"
  | "lightning"
  | "link"
  | "london_eye"
  | "london_skyline"
  | "medal"
  | "methodology"
  | "model_nav"
  | "moon"
  | "network"
  | "person"
  | "pin"
  | "pipeline"
  | "play"
  | "power_grid"
  | "power_line"
  | "rain"
  | "raw_data"
  | "replay"
  | "repository"
  | "search"
  | "seasonal"
  | "settings"
  | "shield_check"
  | "silver"
  | "sliders"
  | "smart_meter"
  | "snowflake"
  | "stack"
  | "star"
  | "sun"
  | "sunrise"
  | "sun_cloud"
  | "target"
  | "terraced_houses"
  | "thermometer"
  | "thermostat"
  | "tower_bridge"
  | "trend_up"
  | "trophy"
  | "users"
  | "workflow";

const rawSvgModules = import.meta.glob("@ui-assets/icons/SVG/*.svg", {
  eager: true,
  import: "default"
}) as Record<string, string>;

const iconUrlMap: Partial<Record<UiIconName, string>> = {};
for (const [filePath, url] of Object.entries(rawSvgModules)) {
  const match = filePath.match(/([^/\\]+)\.svg$/);
  if (match) {
    iconUrlMap[match[1] as UiIconName] = url;
  }
}

export function getUiIconUrl(name: UiIconName): string {
  return iconUrlMap[name] ?? iconUrlMap.insight ?? "";
}

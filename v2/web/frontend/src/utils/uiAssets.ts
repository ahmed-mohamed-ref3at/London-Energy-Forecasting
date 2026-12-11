import hindcastLogoUrl from "@ui-assets/branding/hindcast-london-logo.svg";
import hindcastSymbolUrl from "@ui-assets/branding/hindcast-london-symbol.svg";
import sharedInternalHeroUrl from "@ui-assets/backgrounds/hero.png";
import landingHeroDarkUrl from "@ui-assets/backgrounds/overview_london_hero_dark.png";

export const BRAND_ASSETS = {
  logo: hindcastLogoUrl,
  symbol: hindcastSymbolUrl
} as const;

/**
 * Official Hindcast London V2.0 Hero Artwork:
 * - Main Landing Page (/): Unique London terraced houses + skyline artwork (overview_london_hero_dark.png)
 * - All 8 Internal Pages: Official shared panoramic London hero (hero.png)
 */
export const HERO_BACKGROUNDS = {
  landing: landingHeroDarkUrl,
  internal: sharedInternalHeroUrl,
  // Semantic aliases all pointing to the official shared internal hero
  overview: sharedInternalHeroUrl,
  analytics: sharedInternalHeroUrl,
  forecast: sharedInternalHeroUrl,
  models: sharedInternalHeroUrl,
  xai: sharedInternalHeroUrl,
  engineering: sharedInternalHeroUrl,
  methodology: sharedInternalHeroUrl,
  contributors: sharedInternalHeroUrl
} as const;

export type HeroVariant = keyof typeof HERO_BACKGROUNDS;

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
  | "chart_area"
  | "chart_bar"
  | "chart_bars"
  | "chart_line"
  | "check_circle"
  | "chevron_down"
  | "clock"
  | "clock_history"
  | "cloud"
  | "cloud_rain"
  | "code"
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

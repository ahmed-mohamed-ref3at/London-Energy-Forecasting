export interface SeasonTheme {
  id: string;
  shortLabel: string;
  name: string;
  accent: string;
  ink: string;
  soft: string;
  border: string;
  iqrFill: string;
  line: string;
}

/**
 * Westminster Royal Midnight — Dark-mode high-contrast seasonal tokens
 */
export const SEASON_THEMES: Record<string, SeasonTheme> = {
  all: {
    id: "all",
    shortLabel: "All",
    name: "All Seasons",
    accent: "#22B8CF",
    ink: "#E8F0F8",
    soft: "rgba(34, 184, 207, 0.14)",
    border: "rgba(34, 184, 207, 0.45)",
    iqrFill: "rgba(34, 184, 207, 0.22)",
    line: "#22B8CF"
  },
  DJF: {
    id: "DJF",
    shortLabel: "DJF",
    name: "Winter",
    accent: "#67E8F9",
    ink: "#E0FAFE",
    soft: "rgba(103, 232, 249, 0.14)",
    border: "rgba(103, 232, 249, 0.48)",
    iqrFill: "rgba(103, 232, 249, 0.22)",
    line: "#67E8F9"
  },
  MAM: {
    id: "MAM",
    shortLabel: "MAM",
    name: "Spring",
    accent: "#38CFA5",
    ink: "#D7F9EE",
    soft: "rgba(56, 207, 165, 0.14)",
    border: "rgba(56, 207, 165, 0.48)",
    iqrFill: "rgba(56, 207, 165, 0.22)",
    line: "#38CFA5"
  },
  JJA: {
    id: "JJA",
    shortLabel: "JJA",
    name: "Summer",
    accent: "#FFD45A",
    ink: "#FFF4D1",
    soft: "rgba(255, 212, 90, 0.15)",
    border: "rgba(255, 212, 90, 0.5)",
    iqrFill: "rgba(255, 212, 90, 0.22)",
    line: "#FFD45A"
  },
  SON: {
    id: "SON",
    shortLabel: "SON",
    name: "Autumn",
    accent: "#A78BFA",
    ink: "#EFE8FF",
    soft: "rgba(167, 139, 250, 0.15)",
    border: "rgba(167, 139, 250, 0.5)",
    iqrFill: "rgba(167, 139, 250, 0.22)",
    line: "#A78BFA"
  }
};

export function getSeasonTheme(season: string): SeasonTheme {
  return SEASON_THEMES[season] ?? SEASON_THEMES.all;
}

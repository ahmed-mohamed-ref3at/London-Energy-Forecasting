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
    accent: "#79C9F2",
    ink: "#E6F4FC",
    soft: "rgba(121, 201, 242, 0.14)",
    border: "rgba(121, 201, 242, 0.45)",
    iqrFill: "rgba(121, 201, 242, 0.24)",
    line: "#79C9F2"
  },
  DJF: {
    id: "DJF",
    shortLabel: "DJF",
    name: "Winter",
    accent: "#79C9F2",
    ink: "#D6F0FD",
    soft: "rgba(121, 201, 242, 0.14)",
    border: "rgba(121, 201, 242, 0.48)",
    iqrFill: "rgba(121, 201, 242, 0.24)",
    line: "#79C9F2"
  },
  MAM: {
    id: "MAM",
    shortLabel: "MAM",
    name: "Spring",
    accent: "#64D8AD",
    ink: "#D5F7EA",
    soft: "rgba(100, 216, 173, 0.14)",
    border: "rgba(100, 216, 173, 0.48)",
    iqrFill: "rgba(100, 216, 173, 0.24)",
    line: "#64D8AD"
  },
  JJA: {
    id: "JJA",
    shortLabel: "JJA",
    name: "Summer",
    accent: "#EDBE70",
    ink: "#FAF0DC",
    soft: "rgba(237, 190, 112, 0.15)",
    border: "rgba(237, 190, 112, 0.5)",
    iqrFill: "rgba(237, 190, 112, 0.24)",
    line: "#EDBE70"
  },
  SON: {
    id: "SON",
    shortLabel: "SON",
    name: "Autumn",
    accent: "#B6A0E1",
    ink: "#ECE4FA",
    soft: "rgba(182, 160, 225, 0.15)",
    border: "rgba(182, 160, 225, 0.5)",
    iqrFill: "rgba(182, 160, 225, 0.24)",
    line: "#B6A0E1"
  }
};

export function getSeasonTheme(season: string): SeasonTheme {
  return SEASON_THEMES[season] ?? SEASON_THEMES.all;
}

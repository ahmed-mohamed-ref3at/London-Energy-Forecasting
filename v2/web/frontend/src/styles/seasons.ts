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

export const SEASON_THEMES: Record<string, SeasonTheme> = {
  all: {
    id: "all",
    shortLabel: "All",
    name: "All Seasons",
    accent: "#1e40af",
    ink: "#1e3a8a",
    soft: "#eff6ff",
    border: "#bfdbfe",
    iqrFill: "#bfdbfe",
    line: "#0f172a"
  },
  DJF: {
    id: "DJF",
    shortLabel: "DJF",
    name: "Winter",
    accent: "#0369a1",
    ink: "#0c4a6e",
    soft: "#f0f9ff",
    border: "#7dd3fc",
    iqrFill: "#bae6fd",
    line: "#075985"
  },
  MAM: {
    id: "MAM",
    shortLabel: "MAM",
    name: "Spring",
    accent: "#0f766e",
    ink: "#115e59",
    soft: "#f0fdfa",
    border: "#5eead4",
    iqrFill: "#99f6e4",
    line: "#115e59"
  },
  JJA: {
    id: "JJA",
    shortLabel: "JJA",
    name: "Summer",
    accent: "#c2410c",
    ink: "#7c2d12",
    soft: "#fff7ed",
    border: "#fdba74",
    iqrFill: "#fed7aa",
    line: "#9a3412"
  },
  SON: {
    id: "SON",
    shortLabel: "SON",
    name: "Autumn",
    accent: "#9d174d",
    ink: "#831843",
    soft: "#fdf2f8",
    border: "#f9a8d4",
    iqrFill: "#fbcfe8",
    line: "#831843"
  }
};

export function getSeasonTheme(season: string): SeasonTheme {
  return SEASON_THEMES[season] ?? SEASON_THEMES.all;
}

import React from "react";
import {
  Activity,
  ArrowRight,
  Award,
  BarChart2,
  BarChart3,
  BookOpen,
  Brain,
  Building2,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cloud,
  CloudRain,
  CloudSun,
  Code2,
  Compass,
  Cpu,
  Database,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Filter,
  FlaskConical,
  Flower2,
  Gauge,
  GitBranch,
  History,
  Home,
  Hourglass,
  Info,
  Landmark,
  Layers,
  Leaf,
  Lightbulb,
  LineChart,
  Link2,
  MapPin,
  Moon,
  Network,
  Play,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Star,
  Sun,
  Sunrise,
  Target,
  Thermometer,
  TrendingUp,
  Trophy,
  User,
  Users,
  Workflow,
  Zap,
  type LucideIcon
} from "lucide-react";
import { UiIconName } from "../utils/uiAssets";

export type UiIconTone = "cyan" | "gold" | "emerald" | "turquoise" | "muted" | "inherit";

const TONE_COLORS: Record<UiIconTone, string | undefined> = {
  cyan: "#22B8CF",
  gold: "#FFD45A",
  emerald: "#38CFA5",
  turquoise: "#67E8F9",
  muted: "#91A9BD",
  inherit: "currentColor"
};

const LUCIDE_ICON_MAP: Record<UiIconName, LucideIcon> = {
  analytics: BarChart3,
  analytics_nav: BarChart3,
  arrow_right: ArrowRight,
  big_ben: Landmark,
  bolt: Zap,
  book: BookOpen,
  brain: Brain,
  bridge: Landmark,
  bronze: Layers,
  building: Building2,
  calendar: Calendar,
  calendar_clock: CalendarClock,
  chart_area: LineChart,
  chart_bar: BarChart2,
  chart_bars: BarChart3,
  chart_line: LineChart,
  check_circle: CheckCircle2,
  chevron_down: ChevronDown,
  clock: Clock,
  clock_history: History,
  cloud: Cloud,
  cloud_rain: CloudRain,
  code: Code2,
  database: Database,
  data_nav: Database,
  document: FileText,
  electricity_house: Home,
  energy_wave: Activity,
  export: Download,
  external_link: ExternalLink,
  eye: Eye,
  filter: Filter,
  flask: FlaskConical,
  flower: Flower2,
  forecast_nav: TrendingUp,
  gauge: Gauge,
  gear: Settings,
  gold_stage: Award,
  home_energy: Home,
  home_nav: Home,
  home_smart: Home,
  hourglass: Hourglass,
  house: Home,
  households: Users,
  info: Info,
  insight: Sparkles,
  layers: Layers,
  leaf: Leaf,
  lightbulb: Lightbulb,
  lightning: Zap,
  link: Link2,
  london_eye: Compass,
  london_skyline: Landmark,
  medal: Award,
  methodology: BookOpen,
  model_nav: Cpu,
  moon: Moon,
  network: Network,
  person: User,
  pin: MapPin,
  pipeline: GitBranch,
  play: Play,
  power_grid: Zap,
  power_line: Zap,
  rain: CloudRain,
  raw_data: Database,
  repository: Code2,
  search: Search,
  seasonal: Sun,
  settings: Settings,
  shield_check: ShieldCheck,
  silver: Layers,
  sliders: SlidersHorizontal,
  smart_meter: Gauge,
  snowflake: Snowflake,
  stack: Layers,
  star: Star,
  sun: Sun,
  sunrise: Sunrise,
  sun_cloud: CloudSun,
  target: Target,
  terraced_houses: Home,
  thermometer: Thermometer,
  thermostat: Thermometer,
  tower_bridge: Landmark,
  trend_up: TrendingUp,
  trophy: Trophy,
  users: Users,
  workflow: Workflow
};

export interface UiIconProps {
  name: UiIconName;
  size?: number;
  tone?: UiIconTone;
  strokeWidth?: number;
  className?: string;
  alt?: string;
  style?: React.CSSProperties;
}

/**
 * Consistent Lucide vector icon component using Hindcast London's cyan (#36DDE0),
 * warm London gold (#FFD45A), and emerald (#A8DF73) palette.
 */
export function UiIcon({
  name,
  size = 18,
  tone = "cyan",
  strokeWidth = 1.8,
  className = "",
  alt = "",
  style
}: UiIconProps) {
  const IconComp = LUCIDE_ICON_MAP[name] ?? Sparkles;
  const color = TONE_COLORS[tone];

  return (
    <IconComp
      size={size}
      strokeWidth={strokeWidth}
      color={color}
      aria-hidden={alt === "" ? true : undefined}
      aria-label={alt || undefined}
      className={`ui-icon${className ? ` ${className}` : ""}`}
      style={style}
    />
  );
}

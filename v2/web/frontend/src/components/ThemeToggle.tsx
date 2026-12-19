import { useTheme } from "../context/ThemeContext";
import { UiIcon } from "./UiIcon";

export function ThemeToggle() {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      className="themeToggle"
      aria-label="Dark mode"
      aria-pressed={isDark}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={toggleTheme}
    >
      <UiIcon name={isDark ? "sun" : "moon"} size={20} tone={isDark ? "gold" : "cyan"} />
    </button>
  );
}

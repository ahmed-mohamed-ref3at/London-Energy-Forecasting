import { memo } from "react";
import { useTheme } from "./context/ThemeContext";
import { getHeroBackground } from "./utils/uiAssets";

/**
 * Official theme-aware London Energy Skyline artwork for the Campaign Planner recommendation banner.
 */
export const River = memo(function River() {
  const { theme } = useTheme();
  const src = getHeroBackground("plannerBanner", theme);

  return (
    <img
      key={`river-skyline-${theme}`}
      src={src}
      alt=""
      aria-hidden="true"
      loading="eager"
      decoding="async"
      className="river river-artwork"
    />
  );
});

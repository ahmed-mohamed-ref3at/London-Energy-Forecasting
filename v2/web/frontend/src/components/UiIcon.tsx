import React from "react";
import { getUiIconUrl, UiIconName } from "../utils/uiAssets";

export type UiIconTone = "cyan" | "gold" | "emerald" | "turquoise" | "muted" | "inherit";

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
 * Official Hindcast London SVG icon component powered by UI_Assets/icons/SVG/*.svg
 * and styled via UI_Assets/icons/hindcast-icon-tokens.css.
 */
export function UiIcon({
  name,
  size = 20,
  tone = "cyan",
  className = "",
  alt = "",
  style
}: UiIconProps) {
  const src = getUiIconUrl(name);

  return (
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      aria-hidden={alt === "" ? true : undefined}
      draggable={false}
      className={`ui-icon hl-icon ui-icon--${tone}${className ? ` ${className}` : ""}`}
      style={{
        width: size,
        height: size,
        flex: "0 0 auto",
        objectFit: "contain",
        display: "inline-block",
        verticalAlign: "middle",
        ...style
      }}
    />
  );
}

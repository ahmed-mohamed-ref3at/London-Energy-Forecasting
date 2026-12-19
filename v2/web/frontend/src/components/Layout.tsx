import React, { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useRelease } from "../context/ReleaseContext";
import { useTheme } from "../context/ThemeContext";
import { getHeroBackground, HeroVariant, UiIconName } from "../utils/uiAssets";
import { ThemeToggle } from "./ThemeToggle";
import { SiteFooter } from "./SiteFooter";
import { UiIcon } from "./UiIcon";
import { BrandLogo } from "./WestminsterBrand";

function resolveBackdropVariant(pathname: string): HeroVariant {
  if (pathname === "/advanced") return "landing";
  if (pathname === "/overview") return "overview";
  if (pathname === "/methods") return "methodology";
  if (pathname === "/contributors") return "contributors";
  return "internal";
}

interface LayoutProps {
  children: React.ReactNode;
}

export const WORKSPACE_NAV_ITEMS: ReadonlyArray<{
  to: string;
  label: string;
  short: string;
  icon: UiIconName;
}> = [
  { to: "/overview", label: "Overview", short: "Overview", icon: "home_nav" },
  { to: "/analytics", label: "Energy Analytics", short: "Analytics", icon: "analytics_nav" },
  { to: "/forecast", label: "Forecast Lab", short: "Forecast Lab", icon: "forecast_nav" },
  { to: "/models", label: "Model Performance", short: "Performance", icon: "model_nav" },
  { to: "/xai", label: "Explainable AI", short: "XAI", icon: "brain" },
  { to: "/engineering", label: "Data Engineering", short: "Engineering", icon: "data_nav" },
  { to: "/methods", label: "Methodology", short: "Methodology", icon: "methodology" },
  { to: "/contributors", label: "Contributors", short: "Contributors", icon: "users" }
];

export function Layout({ children }: LayoutProps) {
  const { synthetic, release, error, retry } = useRelease();
  const { theme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMenuOpen(false);
    if (!location.hash) {
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const isLanding = location.pathname === "/advanced";
  const backdropVariant = resolveBackdropVariant(location.pathname);
  const backdropUrl = getHeroBackground(backdropVariant, theme);
  const headerClass = [
    "app-header",
    isLanding ? "app-header-midnight" : "",
    scrolled ? "app-header-scrolled" : ""
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      {/* Full-viewport atmospheric London backdrop matching active Light/Dark theme */}
      <div className={`hl-page-backdrop hl-backdrop-${backdropVariant}`} aria-hidden="true">
        <img
          key={`${backdropVariant}-${theme}`}
          src={backdropUrl}
          alt=""
          loading="eager"
          decoding="async"
          className="hl-backdrop-img"
        />
        <div className="hl-backdrop-scrim" />
      </div>

      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {synthetic && (
        <div className="synthetic-banner" role="alert">
          SYNTHETIC FIXTURE MODE ({release ?? "fixture"}) — Development testing only; never publish as authentic results.
        </div>
      )}

      {!synthetic && error && (
        <div className="synthetic-banner release-error-banner" role="alert">
          <span>
            RELEASE UNAVAILABLE ({error.code}): {error.message}
          </span>
          <button type="button" className="btn btn-sm" onClick={retry}>
            Retry connection
          </button>
        </div>
      )}

      <header className={headerClass}>
        <div className="header-accent-bar" aria-hidden="true" />
        <div className="header-inner">
          <div className="header-bar">
            <div className="brand-group">
              <NavLink to="/" className="brand-title" aria-label="Hindcast London — Home">
                <BrandLogo height={46} />
              </NavLink>
            </div>

            <span className="header-divider" aria-hidden="true" />

            <nav
              id="primary-workspace-nav"
              className={menuOpen ? "nav-bar nav-bar-open" : "nav-bar"}
              aria-label="Primary workspace navigation"
            >
              {WORKSPACE_NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
                >
                  {({ isActive }) => (
                    <>
                      <UiIcon
                        name={item.icon}
                        size={18}
                        tone={isActive ? "gold" : "cyan"}
                        className="nav-link-icon"
                      />
                      <span className="nav-label-full">{item.label}</span>
                      <span className="nav-label-short">{item.short}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </nav>

            <div className="header-actions-right">
              <ThemeToggle />
              <NavLink to="/" className="header-exit-btn" aria-label="Exit Advanced Mode">
                <UiIcon name="replay" size={16} tone="cyan" />
                <span>Exit Advanced</span>
              </NavLink>
              <button
                type="button"
                className="btn btn-sm mobile-menu-btn"
                aria-expanded={menuOpen}
                aria-controls="primary-workspace-nav"
                onClick={() => setMenuOpen((o) => !o)}
              >
                {menuOpen ? "Close" : "Menu"}
              </button>
            </div>
          </div>
        </div>
      </header>

      <main id="main-content" className={isLanding ? "page-main page-main-landing" : "page-main"}>
        <div key={location.pathname} className="hl-page-transition">
          {children}
        </div>
      </main>

      <SiteFooter />
    </>
  );
}

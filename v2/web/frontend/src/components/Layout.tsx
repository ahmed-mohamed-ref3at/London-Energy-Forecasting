import React, { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useRelease } from "../context/ReleaseContext";
import { BRAND_ASSETS, HERO_BACKGROUNDS, HeroVariant, UiIconName } from "../utils/uiAssets";
import { UiIcon } from "./UiIcon";

function resolveBackdropVariant(pathname: string): HeroVariant {
  if (pathname === "/") return "landing";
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
  { to: "/models", label: "Model Performance", short: "Performance", icon: "trophy" },
  { to: "/xai", label: "Explainable AI", short: "XAI", icon: "brain" },
  { to: "/engineering", label: "Data Engineering", short: "Engineering", icon: "data_nav" },
  { to: "/methods", label: "Methodology", short: "Methodology", icon: "methodology" },
  { to: "/contributors", label: "Contributors", short: "Contributors", icon: "users" }
];

export function Layout({ children }: LayoutProps) {
  const { synthetic, release, health, error, retry } = useRelease();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMenuOpen(false);
    // Reset scroll to top on route change unless navigating to a hash anchor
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

  const isLanding = location.pathname === "/";
  const backdropVariant = resolveBackdropVariant(location.pathname);
  const backdropUrl = HERO_BACKGROUNDS[backdropVariant];
  const headerClass = [
    "app-header",
    isLanding ? "app-header-midnight" : "",
    scrolled ? "app-header-scrolled" : ""
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      {/* Full-viewport atmospheric London backdrop so glassmorphism depth shines behind all content */}
      <div className={`hl-page-backdrop hl-backdrop-${backdropVariant}`} aria-hidden="true">
        <img
          key={backdropVariant}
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
                <img
                  src={BRAND_ASSETS.logo}
                  alt="Hindcast London — London Energy Forecasting"
                  className="brand-logo-img"
                  height={38}
                />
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
                        size={15}
                        tone={isActive ? "gold" : "cyan"}
                        className="nav-link-icon"
                      />
                      <span>{item.label}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </nav>

            <div className="header-actions-right">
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

      <footer className="meta-footer">
        <div className="meta-footer-inner">
          <NavLink to="/" className="footer-brand" aria-label="Hindcast London — Home">
            <img
              src={BRAND_ASSETS.logo}
              alt="Hindcast London — London Energy Forecasting"
              className="footer-logo-img"
              height={32}
            />
          </NavLink>

          <div className="footer-center">
            <div className="footer-scope">
              Participating London trial households only (not London-wide city grid demand) · London Datastore &amp;
              Open-Meteo ERA5 (CC-BY-4.0)
            </div>
            <div className="footer-links">
              <span>
                Release: <strong className="mono">{release ?? "connecting…"}</strong>
                {health?.mode ? ` (${health.mode})` : ""}
              </span>
              <span className="footer-sep" aria-hidden="true">·</span>
              <NavLink to="/methods">Methodology &amp; Governance</NavLink>
              <span className="footer-sep" aria-hidden="true">·</span>
              <NavLink to="/contributors">Contributors</NavLink>
              <span className="footer-sep" aria-hidden="true">·</span>
              <a
                href="https://github.com/ahmed-mohamed-ref3at/London-Energy-Forecasting"
                target="_blank"
                rel="noopener noreferrer"
                className="footer-ext-link"
              >
                <span>GitHub</span>
                <UiIcon name="external_link" size={12} />
              </a>
            </div>
          </div>

          <div className="footer-version">
            <span className="version-pill mono">v2.0</span>
          </div>
        </div>
      </footer>
    </>
  );
}

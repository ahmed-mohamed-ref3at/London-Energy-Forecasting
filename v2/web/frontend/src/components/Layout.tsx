import React, { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useRelease } from "../context/ReleaseContext";
import { RoyalSpireLogo } from "./WestminsterBrand";

interface LayoutProps {
  children: React.ReactNode;
}

export const WORKSPACE_NAV_ITEMS = [
  { to: "/overview", label: "Overview", short: "Overview" },
  { to: "/analytics", label: "Energy Analytics", short: "Analytics" },
  { to: "/forecast", label: "Forecast Lab", short: "Forecast Lab" },
  { to: "/models", label: "Model Performance", short: "Performance" },
  { to: "/xai", label: "Explainable AI", short: "XAI" },
  { to: "/engineering", label: "Data Engineering", short: "Engineering" },
  { to: "/methods", label: "Methodology", short: "Methodology" },
  { to: "/contributors", label: "Contributors", short: "Contributors" }
] as const;

export function Layout({ children }: LayoutProps) {
  const { synthetic, release, health, error, retry } = useRelease();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const isLanding = location.pathname === "/";
  const headerClass = [
    "app-header",
    isLanding ? "app-header-midnight" : "",
    scrolled ? "app-header-scrolled" : ""
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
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
          <div className="header-top">
            <div className="header-meta-left">
              <span className="trial-badge">London Trial · Nov 2011–Feb 2014</span>
            </div>

            <div className="brand-group">
              <NavLink to="/" className="brand-title" aria-label="Hindcast London — Home">
                <RoyalSpireLogo size={scrolled ? 26 : 30} />
                <span className="brand-wordmark">
                  Hindcast <span className="brand-wordmark-accent">London</span>
                </span>
              </NavLink>
            </div>

            <div className="header-actions-right">
              <span className="unit-pill">kWh / home-hour · assumed_gmt</span>
              <button
                type="button"
                className="btn btn-sm mobile-menu-btn"
                aria-expanded={menuOpen}
                aria-controls="primary-workspace-nav"
                onClick={() => setMenuOpen((o) => !o)}
              >
                {menuOpen ? "Close menu" : "Explore workspaces"}
              </button>
            </div>
          </div>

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
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main id="main-content" className={isLanding ? "page-main page-main-landing" : "page-main"}>
        {children}
      </main>

      <footer className="meta-footer">
        <span>
          Participating London trial households only (not London-wide city grid demand) · London Datastore &amp;
          Open-Meteo ERA5 (CC-BY-4.0)
        </span>
        <span className="footer-right">
          <span>
            Release: <strong className="mono">{release ?? "connecting…"}</strong>
            {health?.mode ? ` (${health.mode})` : ""}
          </span>
          {" · "}
          <NavLink to="/methods">Methodology &amp; Governance</NavLink>
          {" · "}
          <NavLink to="/contributors">Contributors</NavLink>
          {" · "}
          <a
            href="https://github.com/ahmed-mohamed-ref3at/London-Energy-Forecasting"
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub
          </a>
        </span>
      </footer>
    </>
  );
}

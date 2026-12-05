import React from "react";
import { NavLink } from "react-router-dom";

interface LayoutProps {
  synthetic: boolean;
  release: string | null;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { to: "/", label: "Overview", end: true },
  { to: "/analytics", label: "Energy Analytics", end: false },
  { to: "/forecast", label: "Energy Forecasting", end: false },
  { to: "/models", label: "Model Intelligence", end: false },
  { to: "/methods", label: "Data & Methodology", end: false }
];

export function Layout({ synthetic, release, children }: LayoutProps) {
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

      <header className="app-header">
        <div className="header-accent-bar" aria-hidden="true" />
        <div className="header-inner">
          <div className="header-top">
            <div className="brand-group">
              <NavLink to="/" className="brand-title">
                Hindcast London
              </NavLink>
              <span className="trial-badge">Historical London trial · Nov 2011–Feb 2014</span>
            </div>
            <span className="unit-pill">Unit: kWh per complete home-hour · Recorded clock (assumed_gmt)</span>
          </div>

          <nav className="nav-bar" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main id="main-content" className="page-main">
        {children}
      </main>

      <footer className="meta-footer">
        <span>
          Trial panel analytics only (not London-wide grid demand) · Source: London Datastore &amp; Open-Meteo ERA5 (CC-BY-4.0)
        </span>
        <span>Release: {release ?? "connecting…"}</span>
      </footer>
    </>
  );
}

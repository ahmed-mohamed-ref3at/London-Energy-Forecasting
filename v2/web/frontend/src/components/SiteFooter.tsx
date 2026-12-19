import { Link } from "react-router-dom";
import { UiIcon } from "./UiIcon";
import { BrandLogo } from "./WestminsterBrand";

interface SiteFooterProps {
  homeTo?: string;
}

/**
 * Shared Compact Two-Row Horizontal Footer used across all Hindcast London V2 layouts.
 * Row 1: Theme-aware official Hindcast London logo + vertical divider + project scope & attribution.
 * Row 2: Centered navigation links (Methodology & Governance, Contributors, GitHub).
 */
export function SiteFooter({ homeTo = "/" }: SiteFooterProps) {
  return (
    <footer className="meta-footer">
      <div className="meta-footer-inner">
        <div className="footer-top-row">
          <Link to={homeTo} className="footer-brand" aria-label="Hindcast London — Home">
            <BrandLogo height={62} />
          </Link>

          <span className="footer-row1-divider" aria-hidden="true" />

          <div className="footer-info">
            <p className="footer-scope-primary">
              Participating London trial households only (not London-wide city grid demand).
            </p>
            <p className="footer-scope-secondary">
              London Datastore &amp; Open-Meteo ERA5 (CC-BY-4.0)
            </p>
          </div>
        </div>

        <hr className="footer-row-divider" aria-hidden="true" />

        <nav className="footer-links" aria-label="Footer navigation">
          <Link to="/methods" className="footer-nav-item">
            <UiIcon name="methodology" size={15} tone="cyan" />
            <span>Methodology &amp; Governance</span>
          </Link>

          <span className="footer-nav-sep" aria-hidden="true" />

          <Link to="/contributors" className="footer-nav-item">
            <UiIcon name="users" size={15} tone="cyan" />
            <span>Contributors</span>
          </Link>

          <span className="footer-nav-sep" aria-hidden="true" />

          <a
            href="https://github.com/ahmed-mohamed-ref3at/London-Energy-Forecasting"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-nav-item footer-ext-link"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
              className="footer-github-icon"
            >
              <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11.03 11.03 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.39-5.26 5.67.42.36.79 1.07.79 2.16 0 1.56-.01 2.82-.01 3.2 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
            </svg>
            <span>GitHub</span>
            <UiIcon name="external_link" size={13} tone="cyan" />
          </a>
        </nav>
      </div>
    </footer>
  );
}

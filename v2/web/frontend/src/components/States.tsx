import React from "react";
import { ApiClientError } from "../api/client";

export function LoadingPanel({ label = "Loading verified release data…" }: { label?: string }) {
  return (
    <div className="card" role="status" aria-live="polite" aria-label={label}>
      <p className="field-hint" style={{ marginTop: 0 }}>
        {label}
      </p>
      <div className="skeleton-chart" aria-hidden="true" />
    </div>
  );
}

export function ErrorBanner({
  error,
  onRetry,
  context
}: {
  error: ApiClientError | Error | string;
  onRetry?: () => void;
  context?: string;
}) {
  const code = error instanceof ApiClientError ? error.code : "ERROR";
  const message = typeof error === "string" ? error : error.message;
  const field = error instanceof ApiClientError ? error.field : undefined;

  return (
    <div className="notice notice-error" role="alert">
      <div className="error-banner-row">
        <div>
          <strong>
            {context ? `${context} · ` : ""}
            {code}
            {field ? ` (${field})` : ""}:
          </strong>{" "}
          {message}
        </div>
        {onRetry && (
          <button type="button" className="btn btn-sm" onClick={onRetry}>
            Retry
          </button>
        )}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  reason,
  onReset,
  resetLabel = "Reset filters"
}: {
  title: string;
  reason?: string;
  onReset?: () => void;
  resetLabel?: string;
}) {
  return (
    <div className="notice" role="status">
      <div className="error-banner-row">
        <div>
          <strong>{title}</strong>
          {reason && <p style={{ margin: "0.3rem 0 0" }}>{reason}</p>}
        </div>
        {onReset && (
          <button type="button" className="btn btn-sm" onClick={onReset}>
            {resetLabel}
          </button>
        )}
      </div>
    </div>
  );
}

export function UnavailableNotice({
  title,
  reason,
  detail,
  action
}: {
  title: string;
  reason: string;
  detail?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="notice notice-warn" role="status">
      <div className="error-banner-row">
        <div>
          <strong>{title}:</strong> {reason}
          {detail && <p className="field-hint" style={{ margin: "0.35rem 0 0" }}>{detail}</p>}
        </div>
        {action && <div>{action}</div>}
      </div>
    </div>
  );
}

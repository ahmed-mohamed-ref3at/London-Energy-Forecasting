import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { ApiClientError, fetchHealth, fetchMeta } from "../api/client";
import { HealthData, MetaData } from "../types/api";

export interface ReleaseContextValue {
  release: string | null;
  synthetic: boolean;
  health: HealthData | null;
  meta: MetaData | null;
  loading: boolean;
  error: ApiClientError | null;
  retry: () => void;
}

const ReleaseContext = createContext<ReleaseContextValue>({
  release: null,
  synthetic: false,
  health: null,
  meta: null,
  loading: true,
  error: null,
  retry: () => {}
});

export function ReleaseProvider({ children }: { children: React.ReactNode }) {
  const [release, setRelease] = useState<string | null>(null);
  const [synthetic, setSynthetic] = useState(false);
  const [health, setHealth] = useState<HealthData | null>(null);
  const [meta, setMeta] = useState<MetaData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([fetchHealth(controller.signal), fetchMeta(controller.signal)])
      .then(([healthEnv, metaEnv]) => {
        if (cancelled) return;
        setRelease(healthEnv.release);
        setSynthetic(healthEnv.synthetic || metaEnv.synthetic);
        setHealth(healthEnv.data);
        setMeta(metaEnv.data);
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        setRelease("unavailable");
        setHealth(null);
        setMeta(null);
        setError(err instanceof ApiClientError ? err : new ApiClientError(0, "UNKNOWN", String(err)));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [attempt]);

  return (
    <ReleaseContext.Provider value={{ release, synthetic, health, meta, loading, error, retry }}>
      {children}
    </ReleaseContext.Provider>
  );
}

export function useRelease(): ReleaseContextValue {
  return useContext(ReleaseContext);
}

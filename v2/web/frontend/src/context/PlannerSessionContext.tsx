import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  CampaignChoice,
  DecisionEntry,
  parseStoredDecisions
} from "../plan";
import type { CampaignDuration, RevealedForecastData } from "../types/api";
import { useRelease } from "./ReleaseContext";

export interface PlannerDraftState {
  origin: string;
  campaignType: CampaignChoice | null;
  duration: CampaignDuration;
  manualStart: number | null;
  note: string;
  weekExpanded: boolean;
  xaiExpanded: boolean;
  percentileExpanded: boolean;
}

export interface RevealedSessionSnapshot {
  origin: string;
  revealedData: RevealedForecastData;
  entry: DecisionEntry;
}

interface PlannerSessionContextValue {
  activeOrigin: string;
  draft: PlannerDraftState;
  revealedSnapshot: RevealedSessionSnapshot | null;
  entries: DecisionEntry[];
  temporaryStorage: boolean;
  syncOrigin: (origin: string, options?: { forceFreshReplay?: boolean; openWeek?: boolean }) => void;
  setCampaignType: (campaignType: CampaignChoice) => void;
  setDuration: (duration: CampaignDuration) => void;
  setManualStart: (start: number | null) => void;
  restoreSuggestedTiming: () => void;
  setNote: (note: string) => void;
  setWeekExpanded: (open: boolean) => void;
  setXaiExpanded: (open: boolean) => void;
  setPercentileExpanded: (open: boolean) => void;
  recordReveal: (origin: string, revealedData: RevealedForecastData, entry: DecisionEntry) => void;
  startFreshReplay: (origin: string) => void;
}

const DEFAULT_DRAFT: PlannerDraftState = {
  origin: "",
  campaignType: null,
  duration: 2,
  manualStart: null,
  note: "",
  weekExpanded: false,
  xaiExpanded: false,
  percentileExpanded: false
};

const PlannerSessionContext = createContext<PlannerSessionContextValue | null>(null);

export function PlannerSessionProvider({ children }: { children: React.ReactNode }) {
  const { release, meta } = useRelease();
  const availableOrigins = meta?.available_origins ?? [];

  const [draft, setDraft] = useState<PlannerDraftState>(DEFAULT_DRAFT);
  const [revealedSnapshot, setRevealedSnapshot] = useState<RevealedSessionSnapshot | null>(null);
  const [entries, setEntries] = useState<DecisionEntry[]>([]);
  const [temporaryStorage, setTemporaryStorage] = useState(false);
  const [loadedStorageKey, setLoadedStorageKey] = useState<string | null>(null);

  const storageKey = release ? `hindcast-decisions-v1-${release}` : null;

  useEffect(() => {
    if (!storageKey || availableOrigins.length === 0 || loadedStorageKey === storageKey) {
      return;
    }
    try {
      const raw = localStorage.getItem(storageKey);
      setEntries(parseStoredDecisions(raw, availableOrigins));
      setTemporaryStorage(false);
    } catch {
      setEntries([]);
      setTemporaryStorage(true);
    }
    setLoadedStorageKey(storageKey);
  }, [storageKey, availableOrigins, loadedStorageKey]);

  const saveDecision = useCallback(
    (entry: DecisionEntry) => {
      setEntries((prev) => {
        const next = [entry, ...prev.filter((e) => e.day !== entry.day)];
        if (storageKey) {
          try {
            localStorage.setItem(storageKey, JSON.stringify(next));
            setTemporaryStorage(false);
          } catch {
            setTemporaryStorage(true);
          }
        } else {
          setTemporaryStorage(true);
        }
        return next;
      });
    },
    [storageKey]
  );

  const syncOrigin = useCallback(
    (origin: string, options?: { forceFreshReplay?: boolean; openWeek?: boolean }) => {
      if (!origin) return;
      setDraft((prev) => {
        if (prev.origin !== origin || options?.forceFreshReplay) {
          return {
            origin,
            campaignType: null,
            duration: 2,
            manualStart: null,
            note: "",
            weekExpanded: Boolean(options?.openWeek),
            xaiExpanded: false,
            percentileExpanded: false
          };
        }
        if (options?.openWeek && !prev.weekExpanded) {
          return { ...prev, weekExpanded: true };
        }
        return prev;
      });
      setRevealedSnapshot((prev) => {
        if (!prev) return null;
        if (prev.origin !== origin || options?.forceFreshReplay) {
          return null;
        }
        return prev;
      });
    },
    []
  );

  const setCampaignType = useCallback((campaignType: CampaignChoice) => {
    setDraft((prev) => ({
      ...prev,
      campaignType
    }));
  }, []);

  const setDuration = useCallback((duration: CampaignDuration) => {
    setDraft((prev) => ({
      ...prev,
      duration,
      manualStart: null
    }));
  }, []);

  const setManualStart = useCallback((start: number | null) => {
    setDraft((prev) => ({
      ...prev,
      manualStart: start
    }));
  }, []);

  const restoreSuggestedTiming = useCallback(() => {
    setDraft((prev) => ({
      ...prev,
      manualStart: null
    }));
  }, []);

  const setNote = useCallback((note: string) => {
    setDraft((prev) => ({
      ...prev,
      note: note.slice(0, 360)
    }));
  }, []);

  const setWeekExpanded = useCallback((open: boolean) => {
    setDraft((prev) => ({
      ...prev,
      weekExpanded: open
    }));
  }, []);

  const setXaiExpanded = useCallback((open: boolean) => {
    setDraft((prev) => ({
      ...prev,
      xaiExpanded: open
    }));
  }, []);

  const setPercentileExpanded = useCallback((open: boolean) => {
    setDraft((prev) => ({
      ...prev,
      percentileExpanded: open
    }));
  }, []);

  const recordReveal = useCallback(
    (origin: string, revealedData: RevealedForecastData, entry: DecisionEntry) => {
      saveDecision(entry);
      setRevealedSnapshot({ origin, revealedData, entry });
    },
    [saveDecision]
  );

  const startFreshReplay = useCallback((origin: string) => {
    setRevealedSnapshot(null);
    setDraft({
      origin,
      campaignType: null,
      duration: 2,
      manualStart: null,
      note: "",
      weekExpanded: false,
      xaiExpanded: false,
      percentileExpanded: false
    });
  }, []);

  const value = useMemo<PlannerSessionContextValue>(
    () => ({
      activeOrigin: draft.origin,
      draft,
      revealedSnapshot,
      entries,
      temporaryStorage,
      syncOrigin,
      setCampaignType,
      setDuration,
      setManualStart,
      restoreSuggestedTiming,
      setNote,
      setWeekExpanded,
      setXaiExpanded,
      setPercentileExpanded,
      recordReveal,
      startFreshReplay
    }),
    [
      draft,
      revealedSnapshot,
      entries,
      temporaryStorage,
      syncOrigin,
      setCampaignType,
      setDuration,
      setManualStart,
      restoreSuggestedTiming,
      setNote,
      setWeekExpanded,
      setXaiExpanded,
      setPercentileExpanded,
      recordReveal,
      startFreshReplay
    ]
  );

  return <PlannerSessionContext.Provider value={value}>{children}</PlannerSessionContext.Provider>;
}

export function usePlannerSession(): PlannerSessionContextValue {
  const ctx = useContext(PlannerSessionContext);
  if (!ctx) {
    throw new Error("usePlannerSession must be used inside PlannerSessionProvider.");
  }
  return ctx;
}

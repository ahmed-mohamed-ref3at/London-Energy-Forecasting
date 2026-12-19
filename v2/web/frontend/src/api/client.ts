import {
  AnalyticsResponseData,
  ApiEnvelope,
  ApiErrorBody,
  BenchmarkMethodId,
  CasesData,
  ComparisonData,
  EngineeringData,
  ExperimentsData,
  FeaturesData,
  ForecastCompareData,
  ForecastResponseData,
  GlobalXaiData,
  HealthData,
  LiveData,
  LocalXaiData,
  MetaData,
  MethodId,
  MethodsData,
  Phase,
  PlannerDayData,
  PlannerStrategiesData,
  RuleXaiData,
  TrainedMethodId
} from "../types/api";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly field?: string;
  public readonly subsystems?: Record<string, boolean>;

  constructor(
    status: number,
    code: string,
    message: string,
    field?: string,
    subsystems?: Record<string, boolean>
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.field = field;
    this.subsystems = subsystems;
  }
}

function buildQueryString(params: Record<string, string | number | boolean | undefined | null>): string {
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && val !== "") {
      qs.set(key, String(val));
    }
  }
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : "";
}

async function requestRawJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      headers: { Accept: "application/json" },
      signal
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiClientError(
      0,
      "NETWORK_ERROR",
      "Unable to reach the backend API. Confirm the Node.js release server is running on port 4000."
    );
  }

  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    throw new ApiClientError(
      response.status,
      "INVALID_RESPONSE",
      `Backend returned non-JSON response (HTTP ${response.status}).`
    );
  }

  if (!response.ok) {
    const errBody = parsed as Partial<ApiErrorBody>;
    throw new ApiClientError(
      response.status,
      errBody.code ?? `HTTP_${response.status}`,
      errBody.message ?? `Request failed with HTTP ${response.status}.`,
      errBody.field,
      errBody.subsystems
    );
  }

  return parsed as T;
}

async function requestJson<T>(path: string, signal?: AbortSignal): Promise<ApiEnvelope<T>> {
  const parsed = await requestRawJson<Partial<ApiEnvelope<T>>>(path, signal);
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    typeof parsed.release !== "string" ||
    typeof parsed.synthetic !== "boolean" ||
    !("data" in parsed)
  ) {
    throw new ApiClientError(500, "INVALID_ENVELOPE", "Backend response is missing required release envelope fields.");
  }
  return parsed as ApiEnvelope<T>;
}

export function fetchLive(signal?: AbortSignal): Promise<LiveData> {
  return requestRawJson<LiveData>("/api/live", signal);
}

export function fetchHealth(signal?: AbortSignal): Promise<ApiEnvelope<HealthData>> {
  return requestJson<HealthData>("/api/health", signal);
}

export function fetchMeta(signal?: AbortSignal): Promise<ApiEnvelope<MetaData>> {
  return requestJson<MetaData>("/api/meta", signal);
}

export function fetchMethods(signal?: AbortSignal): Promise<ApiEnvelope<MethodsData>> {
  return requestJson<MethodsData>("/api/methods", signal);
}

export function fetchAnalytics(
  params: Record<string, string | number | undefined>,
  signal?: AbortSignal
): Promise<ApiEnvelope<AnalyticsResponseData>> {
  return requestJson<AnalyticsResponseData>(`/api/analytics${buildQueryString(params)}`, signal);
}

export function fetchForecast(
  params: {
    origin: string;
    method_id: MethodId;
    config_id?: string;
    benchmark_id?: BenchmarkMethodId | "none";
    reveal?: boolean;
  },
  signal?: AbortSignal
): Promise<ApiEnvelope<ForecastResponseData>> {
  return requestJson<ForecastResponseData>(
    `/api/forecast${buildQueryString({
      origin: params.origin,
      method_id: params.method_id,
      config_id: params.config_id,
      benchmark_id: params.benchmark_id,
      reveal: params.reveal ?? false
    })}`,
    signal
  );
}

export function fetchForecastCompare(
  params: {
    origin: string;
    methods: MethodId[];
    reveal?: boolean;
  },
  signal?: AbortSignal
): Promise<ApiEnvelope<ForecastCompareData>> {
  return requestJson<ForecastCompareData>(
    `/api/forecast/compare${buildQueryString({
      origin: params.origin,
      methods: params.methods.join(","),
      reveal: params.reveal ?? false
    })}`,
    signal
  );
}

export function fetchLocalXai(
  params: {
    method_id: TrainedMethodId;
    origin: string;
    h: number;
    phase?: Phase;
    fold_id?: string;
    config_id?: string;
  },
  signal?: AbortSignal
): Promise<ApiEnvelope<LocalXaiData>> {
  return requestJson<LocalXaiData>(
    `/api/xai${buildQueryString({
      scope: "local",
      method_id: params.method_id,
      origin: params.origin,
      h: params.h,
      phase: params.phase,
      fold_id: params.fold_id,
      config_id: params.config_id
    })}`,
    signal
  );
}

export function fetchRuleXai(
  params: {
    method_id: BenchmarkMethodId;
    origin: string;
    h: number;
  },
  signal?: AbortSignal
): Promise<ApiEnvelope<RuleXaiData>> {
  return requestJson<RuleXaiData>(
    `/api/xai${buildQueryString({
      scope: "rule",
      method_id: params.method_id,
      origin: params.origin,
      h: params.h
    })}`,
    signal
  );
}

export function fetchGlobalXai(
  params: {
    method_id?: TrainedMethodId;
    config_id?: string;
    phase?: Phase;
    fold_id?: string;
    fit_id?: string;
    group?: string;
    stat?: string;
    h_or_all?: string;
    day_type?: string;
    cursor?: string;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<ApiEnvelope<GlobalXaiData>> {
  return requestJson<GlobalXaiData>(
    `/api/xai${buildQueryString({ scope: "global", ...params })}`,
    signal
  );
}

export interface ComparisonQueryParams {
  phase?: Phase;
  fold_id?: string;
  methods?: MethodId[];
  config_id?: string;
  role?: string;
  metric?: string;
  slice?: string;
  slice_value?: string;
  ref_id?: string;
  cursor?: string;
  limit?: number;
}

export function fetchComparison(
  params: ComparisonQueryParams,
  signal?: AbortSignal
): Promise<ApiEnvelope<ComparisonData>> {
  return requestJson<ComparisonData>(
    `/api/comparison${buildQueryString({
      ...params,
      methods: params.methods && params.methods.length > 0 ? params.methods.join(",") : undefined
    })}`,
    signal
  );
}

export function buildComparisonExportUrl(params: Omit<ComparisonQueryParams, "cursor" | "limit">): string {
  return `${API_BASE}/api/comparison/export${buildQueryString({
    ...params,
    methods: params.methods && params.methods.length > 0 ? params.methods.join(",") : undefined
  })}`;
}

export function fetchCases(
  params?: {
    phase?: Phase;
    method_id?: MethodId;
    ref_id?: string;
    reason?: string;
  },
  signal?: AbortSignal
): Promise<ApiEnvelope<CasesData>> {
  return requestJson<CasesData>(`/api/cases${buildQueryString(params ?? {})}`, signal);
}

export function fetchEngineering(
  params?: {
    stage?: string;
    target_ts?: string;
  },
  signal?: AbortSignal
): Promise<ApiEnvelope<EngineeringData>> {
  return requestJson<EngineeringData>(`/api/engineering${buildQueryString(params ?? {})}`, signal);
}

export function fetchFeatures(
  params?: {
    group?: string;
    feature?: string;
    stage?: string;
    cursor?: string;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<ApiEnvelope<FeaturesData>> {
  return requestJson<FeaturesData>(`/api/features${buildQueryString(params ?? {})}`, signal);
}

export function fetchExperiments(
  params?: {
    method_id?: MethodId;
    phase?: Phase;
    role?: string;
    config_id?: string;
    eligible?: boolean;
    cursor?: string;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<ApiEnvelope<ExperimentsData>> {
  return requestJson<ExperimentsData>(`/api/experiments${buildQueryString(params ?? {})}`, signal);
}

export function fetchPlannerDay(
  params: { origin: string },
  signal?: AbortSignal
): Promise<ApiEnvelope<PlannerDayData>> {
  return requestJson<PlannerDayData>(
    `/api/planner/day${buildQueryString({ origin: params.origin })}`,
    signal
  );
}

export function fetchPlannerStrategies(
  signal?: AbortSignal
): Promise<ApiEnvelope<PlannerStrategiesData>> {
  return requestJson<PlannerStrategiesData>("/api/planner/strategies", signal);
}

import {
  AnalyticsResponseData,
  ApiEnvelope,
  ApiErrorBody,
  HealthData,
  MetaData,
  MethodsData
} from "../types/api";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly field?: string;

  constructor(status: number, code: string, message: string, field?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.field = field;
  }
}

async function requestJson<T>(path: string, signal?: AbortSignal): Promise<ApiEnvelope<T>> {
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
      "Unable to reach the backend API. Confirm the Node.js server is running on port 4000."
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
      errBody.field
    );
  }

  return parsed as ApiEnvelope<T>;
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
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== "") {
      qs.set(key, String(val));
    }
  }
  return requestJson<AnalyticsResponseData>(`/api/analytics?${qs.toString()}`, signal);
}
